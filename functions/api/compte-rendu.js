// Compte rendu rédigé par IA à partir des résultats d'une évaluation (lecture, maths, phonologie, numération et calcul).
// GET  /api/compte-rendu → { actif, turnstile, max, outils, pseudo?, admin?, restant?, demande? }
// POST /api/compte-rendu { outil, pour: "equipe"|"parents", donnees } → { texte, restant }
//
// Inscription obligatoire (voir functions/api/compte.js) : 3 comptes rendus par jour et par compte (CR_MAX_COMPTE),
// 3 par jour et par connexion internet, tous pseudos confondus (CR_MAX_IP), CR_MAX_JOUR au total sur le site
// pour les comptes ordinaires (12 ; les comptes à qui une limite personnelle a été accordée n'y sont pas soumis).
// Au-delà : demande écrite ; l'administrateur accorde une limite personnelle sur /admin/comptes (le compte n'est alors
// plus limité par connexion). L'administrateur (pseudo « admin ») n'a aucune limite.
// Un passage n'est décompté que si la rédaction réussit. Les résultats envoyés sont anonymes (aucun prénom).
// Réglages : ANTHROPIC_API_KEY (sans elle, la zone reste masquée), facultatifs : CR_MAX_COMPTE, CR_MAX_IP, CR_MAX_INSCRIPTIONS,
// CR_MAX_JOUR, IA_MODELE, IA_URL (tests).
import { json, base, memeOrigine, compteDe, lire, ajouter, aujourdhui, limiteDe, limiteIp, empreinteIp } from "../../lib/comptes.js";
import { OUTILS, POUR, MAX_DONNEES, consigne } from "../../lib/compte-rendu.js";

const MODELE = "claude-haiku-5-5";
const actif = (env) => !!(env.ANTHROPIC_API_KEY && env.DB);

// Reste du jour pour ce compte : sa limite, et pour un compte ordinaire la limite de la connexion internet.
async function reste(db, request, env, moi) {
  const max = limiteDe(env, moi);
  const duCompte = max - (await lire(db, "cr:" + moi.id));
  let cleIp = null, deLaConnexion = Infinity;
  if (!moi.max_jour) {
    cleIp = "ip:cr:" + (await empreinteIp(request, env));
    deLaConnexion = limiteIp(env) - (await lire(db, cleIp));
  }
  return { max, cleIp, restant: Math.max(0, Math.min(duCompte, deLaConnexion)), parIp: duCompte > 0 && deLaConnexion <= 0 };
}

export async function onRequestGet({ request, env }) {
  const r = { actif: actif(env), turnstile: (env.TURNSTILE_SECRET && env.TURNSTILE_SITEKEY) || null, max: limiteDe(env, null), outils: Object.keys(OUTILS) };
  if (!r.actif) return json(r);
  try {
    const db = await base(env);
    const moi = await compteDe(request, db);
    if (moi) {
      Object.assign(r, { pseudo: moi.pseudo, admin: moi.admin, restant: null });
      if (!moi.admin) {
        const q = await reste(db, request, env, moi);
        const dem = await db.prepare("SELECT statut FROM ia_demandes WHERE compte = ? ORDER BY id DESC LIMIT 1").bind(moi.id).first();
        Object.assign(r, { max: q.max, restant: q.restant, demande: dem ? dem.statut : null });
      }
    }
  } catch (e) { console.log("Compte rendu GET", e.message); }
  return json(r);
}

export async function onRequestPost({ request, env }) {
  if (!actif(env)) return json({ erreur: "La rédaction par IA n'est pas disponible." }, 503);
  if (!memeOrigine(request)) return json({ erreur: "Origine refusée" }, 403);
  let d;
  try { d = await request.json(); } catch { return json({ erreur: "Requête invalide" }, 400); }
  if (!Object.hasOwn(OUTILS, d.outil)) return json({ erreur: "Évaluation inconnue" }, 400);
  if (!Object.hasOwn(POUR, d.pour)) return json({ erreur: "Destinataire inconnu" }, 400);
  const donnees = String(d.donnees || "").replace(/[<>]/g, " ").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  if (donnees.length < 40) return json({ erreur: "L'évaluation est vide : faites passer au moins une épreuve." }, 400);
  if (donnees.length > MAX_DONNEES) return json({ erreur: "L'évaluation est trop longue pour être rédigée en une fois." }, 400);

  let db, moi, q = null;
  try {
    db = await base(env);
    moi = await compteDe(request, db);
    if (!moi) return json({ erreur: "Connectez-vous pour utiliser la rédaction par IA." }, 401);
    if (!moi.admin) {
      q = await reste(db, request, env, moi);
      if (q.restant <= 0) return json({ erreur: q.parIp
        ? `${limiteIp(env)} comptes rendus ont déjà été rédigés aujourd'hui depuis cette connexion internet. Pour en avoir davantage, faites une demande écrite ci-dessous.`
        : `Vous avez utilisé vos ${q.max} comptes rendus d'aujourd'hui. Revenez demain, ou faites une demande écrite ci-dessous.`, restant: 0, demander: true }, 429);
      if (!moi.max_jour && (await lire(db, "crjour:" + aujourdhui())) >= Number(env.CR_MAX_JOUR || 12)) return json({ erreur: "Beaucoup de comptes rendus ont été rédigés aujourd'hui sur le site : revenez demain !" }, 429);
    }
  } catch (e) {
    console.log("Compte rendu quota", e.message);
    return json({ erreur: "Service indisponible, réessayez plus tard." }, 503);
  }

  try {
    const r = await fetch(env.IA_URL || "https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({
        model: env.IA_MODELE || MODELE,
        max_tokens: 8000,
        thinking: { type: "disabled" },
        system: consigne(d.outil, d.pour),
        messages: [{ role: "user", content: `<resultats>\n${donnees}\n</resultats>` }],
      }),
    });
    if (!r.ok) { console.log("Anthropic", r.status, (await r.text()).slice(0, 300)); throw new Error("API"); }
    const data = await r.json();
    const texte = (data.content || []).filter((c) => c.type === "text").map((c) => c.text).join("").trim();
    if (texte.length < 50) {
      console.log("Réponse vide", data.stop_reason, JSON.stringify(data.usage), (data.content || []).map((c) => c.type).join(","));
      throw new Error("réponse vide");
    }
    if (moi.admin) { await ajouter(db, "cradmin:" + aujourdhui()); return json({ texte, restant: null }); }
    await ajouter(db, "cr:" + moi.id);
    if (q.cleIp) { await ajouter(db, q.cleIp); await ajouter(db, "crjour:" + aujourdhui()); }
    return json({ texte, restant: Math.max(0, q.restant - 1) });
  } catch (e) {
    console.log("Erreur IA compte rendu", e.message);
    return json({ erreur: "La rédaction a échoué : réessayez dans un moment (ce passage n'est pas décompté)." }, 502);
  }
}
