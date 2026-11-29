// POST /admin/jeton → { jeton } : ouvre une session « admin » pour le compte rendu par IA des bilans.
// Appelé par le script des pages /admin/* : le navigateur y renvoie déjà l'identifiant admin (authentification Basic),
// et l'outil des bilans retrouve le jeton dans localStorage (tc_jeton) : l'administrateur est connecté sans rien taper.
import { autorise, refus } from "../../lib/admin.js";
import { json, base, memeOrigine, sessionAdmin } from "../../lib/comptes.js";

export async function onRequestPost({ request, env }) {
  if (!autorise(request, env)) return refus(env);
  if (!memeOrigine(request)) return json({ erreur: "Origine refusée" }, 403);
  let db;
  try { db = await base(env); } catch { return json({ erreur: "Service indisponible" }, 503); }
  return json({ jeton: await sessionAdmin(db) });
}
