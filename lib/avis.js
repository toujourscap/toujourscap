// Boîte aux lettres : avis anonymes des visiteurs (note de 1 à 10 + besoins). Base D1 liée sous le nom DB.
// Aucun nom ni e-mail ; seule une empreinte chiffrée du jour (sans adresse IP) limite les envois par connexion.

export const BESOINS = {
  lecture: "Plus de jeux de lecture",
  langue: "Orthographe, grammaire, dictée",
  oral: "Langage oral, contes",
  numeration: "Numération",
  calcul: "Calcul",
  problemes: "Résolution de problèmes",
  evaluations: "Plus d'évaluations",
  imprimer: "Plus de fiches à imprimer",
  cycle3: "Plus pour le cycle 3",
  maternelle: "Plus pour la maternelle",
  ecrans: "Jeux à plusieurs écrans",
  aide: "Des explications pour s'en servir",
};
export const PROFILS = { enseignant: "Enseignant(e)", parent: "Parent", aesh: "AESH, rééducateur, orthophoniste…", eleve: "Élève", autre: "Autre" };
export const MAX_JOUR = 3; // lettres par connexion internet et par jour

let pret = false;
export async function db(env) {
  if (!env.DB) throw new Error("Base D1 non reliée (liaison DB manquante)");
  if (!pret) {
    await env.DB.prepare(`CREATE TABLE IF NOT EXISTS avis (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      note INTEGER NOT NULL,
      besoins TEXT NOT NULL DEFAULT '',
      message TEXT NOT NULL DEFAULT '',
      plu TEXT NOT NULL DEFAULT '',
      profil TEXT NOT NULL DEFAULT '',
      page TEXT NOT NULL DEFAULT '',
      empreinte TEXT NOT NULL DEFAULT '',
      lu INTEGER NOT NULL DEFAULT 0,
      cree_le TEXT NOT NULL DEFAULT (datetime('now'))
    )`).run();
    await env.DB.prepare("CREATE INDEX IF NOT EXISTS idx_avis_emp ON avis (empreinte)").run();
    pret = true;
  }
  return env.DB;
}
