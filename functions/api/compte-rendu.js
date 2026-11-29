// Compte rendu rédigé par IA à partir des résultats d'un bilan (lecture, maths, phonologie, numération et calcul).
// GET  /api/compte-rendu → { actif, turnstile, max, outils, pseudo?, admin?, restant? }
// POST /api/compte-rendu { outil, pour: "equipe"|"parents", donnees } → { texte, restant }
//
// Inscription obligatoire (voir functions/api/compte.js) : CR_MAX_COMPTE comptes rendus par jour et par compte (12),
// CR_MAX_JOUR au total sur le site (300). L'administrateur (pseudo « admin ») n'a aucune limite.
// Un passage n'est décompté que si la rédaction réussit. Les résultats envoyés sont anonymes (aucun prénom).
// Réglages : ANTHROPIC_API_KEY (sans elle, la zone reste masquée), facultatifs : CR_MAX_COMPTE, CR_MAX_JOUR, IA_MODELE, IA_URL (tests).
import { json, base, memeOrigine, compteDe, lire, ajouter, aujourdhui } from "../../lib/comptes.js";
import { OUTILS, POUR, MAX_DONNEES, consigne } from "../../lib/compte-rendu.js";

const MODELE = "claude-haiku-5-5";
const actif = (env) => !!(env.ANTHROPIC_API_KEY && env.DB);
const maxCompte = (env) => Number(env.CR_MAX_COMPTE || 12);

export async function onRequestGet({ request, env }) {
  const r = { actif: actif(env), turnstile: (env.TURNSTILE_SECRET && env.TURNSTILE_SITEKEY) || null, max: maxCompte(env), outils: Object.keys(OUTILS) };
  if (!r.actif) return json(r);
  try {
    const db = await base(env);
    const moi = await compteDe(request, db);
    if (moi) Object.assign(r, { pseudo: moi.pseudo, admin: moi.admin, restant: moi.admin ? null : Math.max(0, r.max - (await lire(db, "cr:" + moi.id))) });
  } catch (e) { console.log("Compte rendu GET", e.message); }
  return json(r);
}

export async function onRequestPost({ request, env }) {
  if (!actif(env)) return json({ erreur: "La rédaction par IA n'est pas disponible." }, 503);
  if (!memeOrigine(request)) return json({ erreur: "Origine refusée" }, 403);
  let d;
  try { d = await request.json(); } catch { return json({ erreur: "Requête invalide" }, 400); }
  if (!Object.hasOwn(OUTILS, d.outil)) return json({ erreur: "Bilan inconnu" }, 400);
  if (!Object.hasOwn(POUR, d.pour)) return json({ erreur: "Destinataire inconnu" }, 400);
  const donnees = String(d.donnees || "").replace(/[<>]/g, " ").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  if (donnees.length < 40) return json({ erreur: "Le bilan est vide : faites passer au moins une épreuve." }, 400);
  if (donnees.length > MAX_DONNEES) return json({ erreur: "Le bilan est trop long pour être rédigé en une fois." }, 400);

  let db, moi, n = 0;
  const max = maxCompte(env);
  try {
    db = await base(env);
    moi = await compteDe(request, db);
    if (!moi) return json({ erreur: "Connectez-vous pour utiliser la rédaction par IA." }, 401);
    if (!moi.admin) {
      n = await lire(db, "cr:" + moi.id);
      if (n >= max) return json({ erreur: `Vous avez utilisé vos ${max} comptes rendus d'aujourd'hui : revenez demain !`, restant: 0 }, 429);
      if ((await lire(db, "crjour:" + aujourdhui())) >= Number(env.CR_MAX_JOUR || 300)) return json({ erreur: "Beaucoup de comptes rendus ont été rédigés aujourd'hui sur le site : revenez demain !" }, 429);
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
        max_tokens: 2000,
        system: consigne(d.outil, d.pour),
        messages: [{ role: "user", content: `<resultats>\n${donnees}\n</resultats>` }],
      }),
    });
    if (!r.ok) { console.log("Anthropic", r.status, (await r.text()).slice(0, 300)); throw new Error("API"); }
    const data = await r.json();
    const texte = (data.content || []).filter((c) => c.type === "text").map((c) => c.text).join("").trim();
    if (texte.length < 50) throw new Error("réponse vide");
    if (moi.admin) { await ajouter(db, "cradmin:" + aujourdhui()); return json({ texte, restant: null }); }
    await ajouter(db, "cr:" + moi.id);
    await ajouter(db, "crjour:" + aujourdhui());
    return json({ texte, restant: Math.max(0, max - n - 1) });
  } catch (e) {
    console.log("Erreur IA compte rendu", e.message);
    return json({ erreur: "La rédaction a échoué : réessayez dans un moment (ce passage n'est pas décompté)." }, 502);
  }
}
