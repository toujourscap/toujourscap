// /enseignant : espace enseignant. Chaque enseignant a un compte (pseudo + mot de passe, sans e-mail : la table comptes
// de lib/comptes.js, la même que pour les comptes rendus par IA) et sa classe à lui (lib/suivi.js, table suivi_classes) :
// code de classe, animaux, résultats, liste « à revoir », prénoms chiffrés. La page de la classe est dans lib/classe.js.
// Session : cookie HttpOnly « tc_ens » (jeton de session, 90 jours), limité à /enseignant.
// L'administrateur (pseudo « admin » + ADMIN_PASSWORD) retrouve ici sa classe de /admin/eleves.
import { esc, STYLE } from "../lib/admin.js";
import { json } from "../lib/commentaires.js";
import { base as baseComptes, PSEUDO_RE, RESERVES, hacher, aleatoire, egal, memeOrigine, ouvrirSession, compteDuJeton, lire, ajouter, turnstileOk, empreinteIp, limiteInscriptions } from "../lib/comptes.js";
import { base as baseSuivi, classeDuCompte, effacerClasse } from "../lib/suivi.js";
import { detailEleve, pageClasse, prenomsJson, actionClasse } from "../lib/classe.js";

const COOKIE = "tc_ens", MAX_ESSAIS_HEURE = 10;
const jetonDe = (request) => ((request.headers.get("cookie") || "").match(/(?:^|;\s*)tc_ens=([0-9a-f]{64})/) || [])[1] || "";
const cookie = (jeton, age) => `${COOKIE}=${jeton}; Path=/enseignant; Max-Age=${age}; Secure; HttpOnly; SameSite=Lax`;

function html(titre, corps, { statut = 200, entetes = [], connecte = false } = {}) {
  return new Response(`<!doctype html><html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex">
<title>${esc(titre)} · Toujours cap !</title><style>${STYLE}
.connexion{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px}
.connexion label{display:block;font-weight:600;margin:8px 0 2px}
.connexion input{font:inherit;padding:8px 10px;border:1px solid #d9d1c3;border-radius:8px;width:100%;box-sizing:border-box}
.connexion button{margin-top:12px}.err{background:#f3d9cf;color:#7a2e12;border-radius:10px;padding:10px 14px}
</style></head><body><main>
<nav class="adm"><a href="/enseignant" aria-current="page">Ma classe</a><a href="/post/la-tour-de-controle/">La tour de contrôle</a><a href="/">Le site</a>${connecte ? '<form method="post"><button class="sec" name="action" value="deconnexion" style="margin:0">Se déconnecter</button></form>' : ""}</nav>
${corps}</main></body></html>`, { status: statut, headers: [["content-type", "text/html; charset=utf-8"], ["cache-control", "no-store"], ...entetes] });
}

function accueil(env, erreur = "", pseudo = "") {
  const ts = env.TURNSTILE_SITEKEY && env.TURNSTILE_SECRET;
  const robot = ts ? `<div class="cf-turnstile" data-sitekey="${esc(env.TURNSTILE_SITEKEY)}" style="margin-top:10px"></div>` : "";
  return html("Espace enseignant", `<h1>👩‍🏫 Espace enseignant</h1>
<p>Suivez vos élèves dans les jeux du site, sur <b>tous les appareils</b> : la tablette, l'ordinateur de la classe, la maison.
Vous créez un animal par élève, les élèves écrivent le code de votre classe dans <a href="/post/la-tour-de-controle/">La tour de contrôle</a>, et vous voyez leurs résultats et ce qu'ils ont à revoir.</p>
<p class="m">Aucune donnée nominative en ligne : chaque élève n'est qu'un animal, et les prénoms que vous écrivez ne quittent votre navigateur que chiffrés avec votre phrase secrète. Résultats effacés au bout de 400 jours. Vous pouvez supprimer votre compte et votre classe à tout moment.</p>
${erreur ? `<p class="err">${esc(erreur)}</p>` : ""}
<div class="connexion">
  <form method="post" class="c"><h2 style="margin-top:0">Se connecter</h2><input type="hidden" name="action" value="connexion">
    <label for="p1">Pseudo</label><input id="p1" name="pseudo" autocomplete="username" required minlength="3" maxlength="24" value="${esc(pseudo)}">
    <label for="m1">Mot de passe</label><input id="m1" name="mdp" type="password" autocomplete="current-password" required maxlength="128">
    <button class="ok">Entrer</button></form>
  <form method="post" class="c"><h2 style="margin-top:0">Créer mon compte</h2><input type="hidden" name="action" value="inscription">
    <label for="p2">Pseudo (pas votre nom)</label><input id="p2" name="pseudo" autocomplete="username" required minlength="3" maxlength="24">
    <label for="m2">Mot de passe (8 caractères au moins)</label><input id="m2" name="mdp" type="password" autocomplete="new-password" required minlength="8" maxlength="128">
    <label for="m3">Le même mot de passe</label><input id="m3" name="mdp2" type="password" autocomplete="new-password" required minlength="8" maxlength="128">
    ${robot}<button class="ok">Créer mon compte</button>
    <p class="m">Sans e-mail : notez bien votre mot de passe, il ne peut pas être récupéré. Le même compte sert aux comptes rendus de bilan rédigés par IA.</p></form>
</div>${ts ? '<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script>' : ""}`, { statut: erreur ? 400 : 200 });
}

async function connecte(request, db) {
  const c = await compteDuJeton(db, jetonDe(request));
  return c ? { compte: c, classe: await classeDuCompte(db, c) } : null;
}

export async function onRequestGet({ request, env }) {
  let db;
  try { db = await baseComptes(env); await baseSuivi(env); } catch { return html("Espace enseignant", "<h1>Espace enseignant</h1><p>Service indisponible pour l'instant.</p>", { statut: 503 }); }
  const moi = await connecte(request, db);
  if (!moi) return accueil(env);
  const pseudo = new URL(request.url).searchParams.get("pseudo");
  if (pseudo) return detailEleve(db, moi.classe, pseudo);
  const corps = await pageClasse(db, moi.classe, {
    titre: "Ma classe",
    entete: `<p class="m" style="margin:0 0 8px">Connecté : <b>${esc(moi.compte.pseudo)}</b></p>`,
    apres: moi.compte.admin ? "" : `<details style="margin-top:12px"><summary>Supprimer mon compte</summary>
  <p class="m">Efface votre compte, votre classe, tous les animaux et tous les résultats. Les appareils des élèves gardent seulement ce qu'ils avaient déjà.</p>
  <form method="post" onsubmit="return confirm('Supprimer définitivement votre compte et votre classe ?')"><button class="no" name="action" value="supprimer">Supprimer mon compte et ma classe</button></form></details>`,
  });
  return html("Ma classe", corps, { connecte: true });
}

export async function onRequestPost({ request, env }) {
  if (!memeOrigine(request)) return json({ erreur: "Origine refusée" }, 403);
  let db;
  try { db = await baseComptes(env); await baseSuivi(env); } catch { return json({ erreur: "Service indisponible" }, 503); }
  const ici = new URL(new URL(request.url).pathname, request.url).toString();
  if ((request.headers.get("content-type") || "").startsWith("application/json")) {
    const moi = await connecte(request, db);
    return moi ? prenomsJson(db, moi.classe, request) : json({ ok: false }, 401);
  }
  const f = await request.formData();
  const action = String(f.get("action") || "");

  if (action === "connexion" || action === "inscription") {
    const pseudo = String(f.get("pseudo") || "").replace(/\s+/g, " ").trim();
    const mdp = String(f.get("mdp") || "");
    const p = pseudo.toLowerCase();
    if (!PSEUDO_RE.test(pseudo)) return accueil(env, "Pseudo : de 3 à 24 lettres ou chiffres.", pseudo);
    if ((p !== "admin" && mdp.length < 8) || mdp.length > 128) return accueil(env, "Mot de passe : au moins 8 caractères.", pseudo);
    const cleEssai = "essai:" + p + ":" + new Date().toISOString().slice(11, 13);
    if ((await lire(db, cleEssai)) >= MAX_ESSAIS_HEURE) return accueil(env, "Trop d'essais : réessayez dans une heure.", pseudo);
    let id;
    if (action === "inscription") {
      if (mdp !== String(f.get("mdp2") || "")) return accueil(env, "Les deux mots de passe ne sont pas les mêmes.");
      if (!(await turnstileOk(env, f.get("cf-turnstile-response"), request.headers.get("cf-connecting-ip") || ""))) return accueil(env, "Vérification anti-robot échouée. Rechargez la page.");
      if (RESERVES.has(p)) return accueil(env, "Ce pseudo est réservé : choisissez-en un autre.");
      if (await db.prepare("SELECT 1 FROM comptes WHERE pseudo = ?").bind(pseudo).first()) return accueil(env, "Ce pseudo est déjà pris : choisissez-en un autre.");
      const cleIns = "ins:" + (await empreinteIp(request, env));
      if ((await lire(db, cleIns)) >= limiteInscriptions(env)) return accueil(env, "Trop de comptes créés aujourd'hui depuis cette connexion internet : réessayez demain.");
      const sel = "k1:" + aleatoire(16);
      id = (await db.prepare("INSERT INTO comptes (pseudo, sel, hash) VALUES (?, ?, ?) RETURNING id").bind(pseudo, sel, await hacher(mdp, sel)).first()).id;
      await ajouter(db, cleIns);
    } else if (p === "admin") {
      if (!env.ADMIN_PASSWORD || !egal(mdp, env.ADMIN_PASSWORD)) { await ajouter(db, cleEssai); return accueil(env, "Pseudo ou mot de passe incorrect.", pseudo); }
      let row = await db.prepare("SELECT id FROM comptes WHERE pseudo = 'admin'").first();
      if (!row) row = await db.prepare("INSERT INTO comptes (pseudo, sel, hash, admin) VALUES ('admin', '', '', 1) RETURNING id").first();
      id = row.id;
    } else {
      const row = await db.prepare("SELECT id, sel, hash FROM comptes WHERE pseudo = ? AND admin = 0").bind(pseudo).first();
      if (!row || !egal(await hacher(mdp, row.sel), row.hash)) { await ajouter(db, cleEssai); return accueil(env, "Pseudo ou mot de passe incorrect.", pseudo); }
      id = row.id;
    }
    const jeton = await ouvrirSession(db, id);
    return new Response(null, { status: 303, headers: { location: ici, "set-cookie": cookie(jeton, 90 * 86400) } });
  }

  const moi = await connecte(request, db);
  if (!moi) return Response.redirect(ici, 303);
  if (action === "deconnexion") {
    await db.prepare("DELETE FROM sessions WHERE empreinte = ?").bind(moi.compte.empreinte).run();
    return new Response(null, { status: 303, headers: { location: ici, "set-cookie": cookie("", 0) } });
  }
  if (action === "supprimer" && !moi.compte.admin) {
    const c = moi.compte.id;
    await effacerClasse(db, moi.classe, true);
    await db.batch([
      db.prepare("DELETE FROM sessions WHERE compte = ?").bind(c),
      db.prepare("DELETE FROM ia_quota WHERE cle = ? OR cle = ?").bind("cr:" + c, "dem:" + c),
      db.prepare("DELETE FROM ia_demandes WHERE compte = ?").bind(c),
      db.prepare("DELETE FROM comptes WHERE id = ?").bind(c),
    ]);
    return new Response(null, { status: 303, headers: { location: ici, "set-cookie": cookie("", 0) } });
  }
  await actionClasse(db, moi.classe, f);
  return Response.redirect(ici, 303);
}
