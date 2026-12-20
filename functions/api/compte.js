// Comptes du site (voir lib/comptes.js). Aucune adresse e-mail demandée.
// POST /api/compte { action: "inscription" | "connexion", pseudo, mdp, token? } → { jeton, pseudo, admin }
// POST /api/compte { action: "moi" | "deconnexion" | "supprimer" }  (en-tête Authorization: Bearer <jeton>)
// POST /api/compte { action: "demande", message, email? }  → demande écrite pour dépasser la limite du jour (une à la fois ;
// e-mail facultatif pour recevoir la réponse, effacé dès que la demande est traitée)
// 3 comptes créés par jour et par connexion internet au maximum (empreinte du jour, sans adresse IP).
// Administrateur : pseudo « admin » + mot de passe ADMIN_PASSWORD.
import { json, base, PSEUDO_RE, RESERVES, hacher, aleatoire, egal, memeOrigine, ouvrirSession, compteDe, lire, ajouter, turnstileOk, empreinteIp, limiteInscriptions } from "../../lib/comptes.js";
import { base as baseSuivi, effacerClasse } from "../../lib/suivi.js";

const MAX_ESSAIS_HEURE = 10;

export async function onRequestPost({ request, env }) {
  if (!memeOrigine(request)) return json({ erreur: "Origine refusée" }, 403);
  let d;
  try { d = await request.json(); } catch { return json({ erreur: "Requête invalide" }, 400); }
  let db;
  try { db = await base(env); } catch { return json({ erreur: "Service indisponible" }, 503); }
  const action = String(d.action || "");

  if (action === "inscription" || action === "connexion") {
    const pseudo = String(d.pseudo || "").replace(/\s+/g, " ").trim();
    const mdp = String(d.mdp || "");
    const ip = request.headers.get("cf-connecting-ip") || "";
    if (!PSEUDO_RE.test(pseudo)) return json({ erreur: "Pseudo : de 3 à 24 lettres ou chiffres." }, 400);
    if (mdp.length < 8 || mdp.length > 128) return json({ erreur: "Mot de passe : au moins 8 caractères." }, 400);
    if (!(await turnstileOk(env, d.token, ip))) return json({ erreur: "Vérification anti-robot échouée. Rechargez la page." }, 403);
    const p = pseudo.toLowerCase();

    // Trop d'essais sur un même pseudo dans l'heure : on bloque (protège les mots de passe).
    const cleEssai = "essai:" + p + ":" + new Date().toISOString().slice(11, 13);
    if ((await lire(db, cleEssai)) >= MAX_ESSAIS_HEURE) return json({ erreur: "Trop d'essais : réessayez dans une heure." }, 429);

    if (action === "inscription") {
      if (RESERVES.has(p)) return json({ erreur: "Ce pseudo est réservé : choisissez-en un autre." }, 400);
      if (await db.prepare("SELECT 1 FROM comptes WHERE pseudo = ?").bind(pseudo).first()) return json({ erreur: "Ce pseudo est déjà pris : choisissez-en un autre." }, 409);
      const cleIns = "ins:" + (await empreinteIp(request, env));
      const maxIns = limiteInscriptions(env);
      if ((await lire(db, cleIns)) >= maxIns) return json({ erreur: `${maxIns} comptes ont déjà été créés aujourd'hui depuis cette connexion internet : connectez-vous avec un compte existant, ou réessayez demain.` }, 429);
      const sel = "k1:" + aleatoire(16);
      const r = await db.prepare("INSERT INTO comptes (pseudo, sel, hash) VALUES (?, ?, ?) RETURNING id").bind(pseudo, sel, await hacher(mdp, sel)).first();
      await ajouter(db, cleIns);
      return json({ jeton: await ouvrirSession(db, r.id), pseudo, admin: false });
    }

    // Connexion
    if (p === "admin") {
      if (!env.ADMIN_PASSWORD || !egal(mdp, env.ADMIN_PASSWORD)) { await ajouter(db, cleEssai); return json({ erreur: "Pseudo ou mot de passe incorrect." }, 401); }
      let row = await db.prepare("SELECT id FROM comptes WHERE pseudo = 'admin'").first();
      if (!row) row = await db.prepare("INSERT INTO comptes (pseudo, sel, hash, admin) VALUES ('admin', '', '', 1) RETURNING id").first();
      return json({ jeton: await ouvrirSession(db, row.id), pseudo: "admin", admin: true });
    }
    const row = await db.prepare("SELECT id, pseudo, sel, hash FROM comptes WHERE pseudo = ? AND admin = 0").bind(pseudo).first();
    if (!row || !egal(await hacher(mdp, row.sel), row.hash)) { await ajouter(db, cleEssai); return json({ erreur: "Pseudo ou mot de passe incorrect." }, 401); }
    return json({ jeton: await ouvrirSession(db, row.id), pseudo: row.pseudo, admin: false });
  }

  const moi = await compteDe(request, db);
  if (!moi) return json({ erreur: "Non connecté" }, 401);
  if (action === "moi") return json({ pseudo: moi.pseudo, admin: moi.admin });
  if (action === "deconnexion") {
    await db.prepare("DELETE FROM sessions WHERE empreinte = ?").bind(moi.empreinte).run();
    return json({ ok: true });
  }
  if (action === "demande") {
    if (moi.admin) return json({ erreur: "L'administrateur n'a pas de limite." }, 400);
    const message = String(d.message || "").replace(/[<>]/g, " ").replace(/\s+/g, " ").trim();
    if (message.length < 20) return json({ erreur: "Expliquez votre demande en quelques mots (20 caractères au moins)." }, 400);
    if (message.length > 800) return json({ erreur: "Demande trop longue (800 caractères au maximum)." }, 400);
    const email = String(d.email || "").trim();
    if (email && (email.length > 120 || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email))) return json({ erreur: "Adresse e-mail invalide (ou laissez la case vide)." }, 400);
    if (await db.prepare("SELECT 1 FROM ia_demandes WHERE compte = ? AND statut = 'attente'").bind(moi.id).first()) return json({ erreur: "Vous avez déjà une demande en attente : elle sera lue bientôt." }, 409);
    if ((await lire(db, "dem:" + moi.id)) >= 1) return json({ erreur: "Une demande par jour au maximum : réessayez demain." }, 429);
    await db.prepare("INSERT INTO ia_demandes (compte, message, email) VALUES (?, ?, ?)").bind(moi.id, message, email || null).run();
    await ajouter(db, "dem:" + moi.id);
    return json({ ok: true, demande: "attente" });
  }
  if (action === "supprimer") {
    if (moi.admin) return json({ erreur: "Le compte administrateur ne se supprime pas." }, 400);
    // Sa classe de l'espace enseignant (/enseignant), s'il en a une
    try {
      await baseSuivi(env);
      const k = await db.prepare("SELECT id FROM suivi_classes WHERE compte = ?").bind(moi.id).first();
      if (k) await effacerClasse(db, k.id, true);
    } catch { /* pas de classe */ }
    await db.batch([
      db.prepare("DELETE FROM sessions WHERE compte = ?").bind(moi.id),
      db.prepare("DELETE FROM ia_quota WHERE cle = ? OR cle = ?").bind("cr:" + moi.id, "dem:" + moi.id),
      db.prepare("DELETE FROM ia_demandes WHERE compte = ?").bind(moi.id),
      db.prepare("DELETE FROM comptes WHERE id = ?").bind(moi.id),
    ]);
    return json({ ok: true });
  }
  return json({ erreur: "Action inconnue" }, 400);
}
