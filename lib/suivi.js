// Suivi de mes élèves (« Mes élèves » dans l'admin) — base D1 liée sous le nom DB.
// Aucun prénom n'est envoyé ni gardé ici : chaque élève a un pseudo d'animal (Lion, Panda…).
// La correspondance pseudo ↔ vrai prénom reste seulement dans le navigateur de l'enseignant (page /admin/eleves).
// Les élèves rejoignent la classe dans La tour de contrôle avec le code de classe : un mot simple + un chiffre (MOTO7).
// Les anciens codes de 5 lettres (QXWZK) marchent toujours, jusqu'à ce que l'enseignant clique « Changer le code ».
// Plusieurs classes : la classe 0 est celle de l'administrateur (/admin/eleves, code dans suivi_reglages) ;
// chaque compte enseignant (/enseignant, table comptes de lib/comptes.js) a sa classe dans suivi_classes.

export const ANIMAUX = [
  ["lion", "🦁", "Lion"], ["tigre", "🐯", "Tigre"], ["ours", "🐻", "Ours"], ["panda", "🐼", "Panda"],
  ["koala", "🐨", "Koala"], ["lapin", "🐰", "Lapin"], ["renard", "🦊", "Renard"], ["loup", "🐺", "Loup"],
  ["chat", "🐱", "Chat"], ["chien", "🐶", "Chien"], ["souris", "🐭", "Souris"], ["hibou", "🦉", "Hibou"],
  ["poussin", "🐥", "Poussin"], ["pingouin", "🐧", "Pingouin"], ["grenouille", "🐸", "Grenouille"], ["tortue", "🐢", "Tortue"],
  ["dauphin", "🐬", "Dauphin"], ["baleine", "🐳", "Baleine"], ["poulpe", "🐙", "Poulpe"], ["papillon", "🦋", "Papillon"],
  ["abeille", "🐝", "Abeille"], ["coccinelle", "🐞", "Coccinelle"], ["escargot", "🐌", "Escargot"], ["licorne", "🦄", "Licorne"],
  ["cheval", "🐴", "Cheval"], ["vache", "🐮", "Vache"], ["cochon", "🐷", "Cochon"], ["singe", "🐵", "Singe"],
  ["girafe", "🦒", "Girafe"], ["zebre", "🦓", "Zèbre"], ["elephant", "🐘", "Éléphant"], ["crocodile", "🐊", "Crocodile"],
  ["dragon", "🐉", "Dragon"], ["herisson", "🦔", "Hérisson"], ["castor", "🦫", "Castor"], ["paon", "🦚", "Paon"],
  ["perroquet", "🦜", "Perroquet"], ["flamant", "🦩", "Flamant"], ["requin", "🦈", "Requin"], ["crabe", "🦀", "Crabe"],
];
export const ANIMAL = Object.fromEntries(ANIMAUX.map(([id, emoji, nom]) => [id, { id, emoji, nom }]));

export const SCHEMA_SUIVI = [
  "CREATE TABLE IF NOT EXISTS suivi_reglages (cle TEXT PRIMARY KEY, valeur TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS suivi_eleves (pseudo TEXT PRIMARY KEY, cree INTEGER NOT NULL)",
  `CREATE TABLE IF NOT EXISTS suivi_vols (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    pseudo TEXT NOT NULL,
    jeu TEXT NOT NULL,
    t INTEGER NOT NULL,
    ses TEXT NOT NULL DEFAULT '',
    cle TEXT NOT NULL DEFAULT '',
    type TEXT NOT NULL DEFAULT '',
    s REAL, n REAL, g INTEGER,
    niv TEXT NOT NULL DEFAULT '',
    d TEXT NOT NULL DEFAULT '',
    dur INTEGER NOT NULL DEFAULT 0
  )`,
  "CREATE INDEX IF NOT EXISTS idx_suivi_vols ON suivi_vols (pseudo, t)",
  // Anciennes tables d'une seule classe (recopiées dans suivi_membres et suivi_listes, classe 0).
  "CREATE TABLE IF NOT EXISTS suivi_revoir (pseudo TEXT NOT NULL, jeu TEXT NOT NULL, donnees TEXT NOT NULL, maj INTEGER NOT NULL, PRIMARY KEY (pseudo, jeu))",
  // Une classe par compte enseignant : son code et ses prénoms chiffrés dans le navigateur (illisibles ici).
  `CREATE TABLE IF NOT EXISTS suivi_classes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    compte INTEGER NOT NULL UNIQUE,
    code TEXT NOT NULL UNIQUE,
    prenoms TEXT NOT NULL DEFAULT '',
    cree INTEGER NOT NULL
  )`,
  "CREATE TABLE IF NOT EXISTS suivi_membres (classe INTEGER NOT NULL, pseudo TEXT NOT NULL, cree INTEGER NOT NULL, PRIMARY KEY (classe, pseudo))",
  // Liste « à revoir » (révision espacée, TDC.rev) de chaque élève, par jeu : retrouvée sur tous ses appareils.
  "CREATE TABLE IF NOT EXISTS suivi_listes (classe INTEGER NOT NULL, pseudo TEXT NOT NULL, jeu TEXT NOT NULL, donnees TEXT NOT NULL, maj INTEGER NOT NULL, PRIMARY KEY (classe, pseudo, jeu))",
];
// Colonne ajoutée après coup (les résultats déjà là sont ceux de la classe 0), puis recopie des anciennes tables.
const AJOUTS = ["ALTER TABLE suivi_vols ADD COLUMN classe INTEGER NOT NULL DEFAULT 0"];
const APRES = ["CREATE INDEX IF NOT EXISTS idx_suivi_vols_classe ON suivi_vols (classe, pseudo, t)"];
const RECOPIE = [
  "INSERT OR IGNORE INTO suivi_membres (classe, pseudo, cree) SELECT 0, pseudo, cree FROM suivi_eleves",
  "INSERT OR IGNORE INTO suivi_listes (classe, pseudo, jeu, donnees, maj) SELECT 0, pseudo, jeu, donnees, maj FROM suivi_revoir",
  "DELETE FROM suivi_eleves",
  "DELETE FROM suivi_revoir",
  "INSERT OR REPLACE INTO suivi_reglages (cle, valeur) VALUES ('version', '2')",
];

// Mot simple + 1 ou 2 chiffres (nouveau), ou 5 lettres (ancien format, toujours accepté).
export const CODE_RE = /^(?:[A-Z]{5}|[A-Z]{4,7}[1-9]{1,2})$/;
// Mots faciles à lire pour un enfant de GS-CP : syllabes simples, sans accent, sans lettre muette difficile, pas d'animal.
const MOTS = ["MOTO", "SOFA", "JUDO", "TUBA", "KIWI", "LOTO", "RADIO", "DOMINO", "LAVABO", "KIMONO",
  "SALAMI", "TOMATE", "PATATE", "PIRATE", "BANANE", "SALADE", "TULIPE", "PILOTE", "CABANE", "LUNE",
  "ROBE", "MINUTE", "BOLIDE", "NAVIRE", "PIANO", "TIPI"];
export const MAX_VOLS = 3000;               // par élève (les plus anciens sont effacés)
export const GARDE = 400 * 86400000;        // résultats effacés au bout de 400 jours

// deux = true : 2 chiffres (quand les codes à 1 chiffre sont presque tous pris).
export function nouveauCode(deux = false) {
  const [a, b, c] = crypto.getRandomValues(new Uint8Array(3));
  return MOTS[a % MOTS.length] + (1 + (b % 9)) + (deux ? String(1 + (c % 9)) : "");
}

// Ce que l'élève a écrit → code (minuscules, accents, espaces et tirets acceptés).
export function nettoieCode(c) {
  return String(c || "").normalize("NFD").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

let pret = false;
export async function base(env) {
  if (!env.DB) throw new Error("Base D1 non reliée (liaison DB manquante)");
  if (!pret) {
    const db = env.DB;
    for (const q of SCHEMA_SUIVI) await db.prepare(q).run();
    for (const q of AJOUTS) { try { await db.prepare(q).run(); } catch { /* colonne déjà là */ } }
    for (const q of APRES) await db.prepare(q).run();
    const v = await db.prepare("SELECT valeur FROM suivi_reglages WHERE cle = 'version'").first();
    if (!v) await db.batch(RECOPIE.map((q) => db.prepare(q)));
    pret = true;
  }
  return env.DB;
}

// Code de la classe 0 (administrateur).
export async function codeClasse(db, creer = false) {
  const r = await db.prepare("SELECT valeur FROM suivi_reglages WHERE cle = 'code'").first();
  if (r) return r.valeur;
  if (!creer) return "";
  const c = await codeLibre(db);
  await db.prepare("INSERT OR REPLACE INTO suivi_reglages (cle, valeur) VALUES ('code', ?)").bind(c).run();
  return c;
}

// Un code qu'aucune classe n'utilise.
export async function codeLibre(db) {
  const zero = await codeClasse(db);
  for (let i = 0; i < 30; i++) {
    const c = nouveauCode(i >= 15);
    if (c !== zero && !(await db.prepare("SELECT 1 FROM suivi_classes WHERE code = ?").bind(c).first())) return c;
  }
  throw new Error("Aucun code libre");
}

// Code tapé par un élève → numéro de la classe, ou null.
export async function classeDuCode(db, code) {
  if (!CODE_RE.test(code)) return null;
  if ((await codeClasse(db)) === code) return 0;
  const r = await db.prepare("SELECT id FROM suivi_classes WHERE code = ?").bind(code).first();
  return r ? r.id : null;
}

// Classe d'un compte enseignant (créée à la première connexion). L'administrateur a la classe 0.
export async function classeDuCompte(db, compte) {
  if (compte.admin) return 0;
  const r = await db.prepare("SELECT id FROM suivi_classes WHERE compte = ?").bind(compte.id).first();
  if (r) return r.id;
  const n = await db.prepare("INSERT INTO suivi_classes (compte, code, cree) VALUES (?, ?, ?) RETURNING id").bind(compte.id, await codeLibre(db), Date.now()).first();
  return n.id;
}

export async function codeDe(db, classe) {
  if (classe === 0) return codeClasse(db, true);
  const r = await db.prepare("SELECT code FROM suivi_classes WHERE id = ?").bind(classe).first();
  return r ? r.code : "";
}
export async function changerCode(db, classe) {
  const c = await codeLibre(db);
  if (classe === 0) await db.prepare("INSERT OR REPLACE INTO suivi_reglages (cle, valeur) VALUES ('code', ?)").bind(c).run();
  else await db.prepare("UPDATE suivi_classes SET code = ? WHERE id = ?").bind(c, classe).run();
}

// Prénoms chiffrés dans le navigateur de l'enseignant (texte illisible pour le serveur).
export async function prenomsDe(db, classe) {
  const r = classe === 0
    ? await db.prepare("SELECT valeur AS p FROM suivi_reglages WHERE cle = 'prenoms'").first()
    : await db.prepare("SELECT prenoms AS p FROM suivi_classes WHERE id = ?").bind(classe).first();
  return (r && r.p) || "";
}
export async function garderPrenoms(db, classe, blob) {
  if (classe === 0) {
    if (blob) await db.prepare("INSERT OR REPLACE INTO suivi_reglages (cle, valeur) VALUES ('prenoms', ?)").bind(blob).run();
    else await db.prepare("DELETE FROM suivi_reglages WHERE cle = 'prenoms'").run();
  } else await db.prepare("UPDATE suivi_classes SET prenoms = ? WHERE id = ?").bind(blob, classe).run();
}

// Efface les élèves, résultats et listes d'une classe (et sa ligne, si fin = true : compte supprimé).
export async function effacerClasse(db, classe, fin = false) {
  const q = [
    db.prepare("DELETE FROM suivi_vols WHERE classe = ?").bind(classe),
    db.prepare("DELETE FROM suivi_listes WHERE classe = ?").bind(classe),
    db.prepare("DELETE FROM suivi_membres WHERE classe = ?").bind(classe),
  ];
  if (fin && classe !== 0) q.push(db.prepare("DELETE FROM suivi_classes WHERE id = ?").bind(classe));
  await db.batch(q);
  if (!fin) await garderPrenoms(db, classe, "");
}

// Un résultat envoyé par tour-de-controle.js, nettoyé (mêmes champs que le carnet de vol local).
const court = (x, n) => String(x == null ? "" : x).replace(/[<>]/g, "").slice(0, n);
export function nettoieVol(v) {
  if (!v || typeof v !== "object") return null;
  const jeu = court(v.j, 80);
  if (!/^[a-z0-9-]{1,80}$/.test(jeu)) return null;
  const t = Math.trunc(+v.t);
  if (!(t > 1.7e12 && t < Date.now() + 864e5)) return null;
  const nb = (x) => (typeof x === "number" && isFinite(x) ? x : null);
  return {
    jeu, t,
    ses: court(v.ses, 20), cle: court(v.cle, 60), type: v.type === "seance" ? "seance" : "",
    s: nb(v.s), n: nb(v.n) > 0 ? v.n : null, g: typeof v.g === "boolean" ? (v.g ? 1 : 0) : null,
    niv: court(v.niv, 40), d: court(v.d, 160), dur: Math.max(0, Math.min(36000, Math.trunc(+v.dur) || 0)),
  };
}

// Ligne de la base → objet du carnet de vol (format de tour-de-controle.js).
export function volCarnet(r) {
  const v = { j: r.jeu, t: r.t, ses: r.ses, dur: r.dur };
  if (r.cle) v.cle = r.cle;
  if (r.type) v.type = r.type;
  if (r.s != null) v.s = r.s;
  if (r.n != null) v.n = r.n;
  if (r.g != null) v.g = !!r.g;
  if (r.niv) v.niv = r.niv;
  if (r.d) v.d = r.d;
  return v;
}

// Liste « à revoir » d'un jeu envoyée par tour-de-controle.js : { jeu, maj, c: { clé: { b, d, n, l } } }.
// Seuls les nombres et le court libellé sont gardés (au plus 60 éléments, comme dans le navigateur).
export const REVMAX = 60;
export function nettoieRevoir(r) {
  if (!r || typeof r !== "object") return null;
  const jeu = court(r.jeu, 80);
  if (!/^[a-z0-9-]{1,80}$/.test(jeu)) return null;
  const maj = Math.trunc(+r.maj);
  if (!(maj > 1.7e12 && maj < Date.now() + 864e5)) return null;
  const c = {}, src = r.c && typeof r.c === "object" ? r.c : {};
  const ent = (x, max) => Math.max(0, Math.min(max, Math.trunc(+x) || 0));
  for (const k of Object.keys(src).slice(0, REVMAX)) {
    const e = src[k];
    if (!e || typeof e !== "object" || !k || k.length > 80 || k.charAt(0) === " ") continue;
    c[court(k, 80)] = { b: ent(e.b, 9), d: ent(e.d, 1e6), n: ent(e.n, 999) || 1, l: court(e.l, 60) };
  }
  return { jeu, maj, c };
}

// Enregistre la liste d'un jeu, sauf si le serveur a déjà une version plus récente (envoi en retard).
export async function garderRevoir(db, classe, pseudo, r) {
  if (!Object.keys(r.c).length) {
    await db.prepare("DELETE FROM suivi_listes WHERE classe = ? AND pseudo = ? AND jeu = ? AND maj <= ?").bind(classe, pseudo, r.jeu, r.maj).run();
    return;
  }
  await db.prepare(`INSERT INTO suivi_listes (classe, pseudo, jeu, donnees, maj) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT (classe, pseudo, jeu) DO UPDATE SET donnees = excluded.donnees, maj = excluded.maj WHERE excluded.maj > suivi_listes.maj`)
    .bind(classe, pseudo, r.jeu, JSON.stringify(r.c), r.maj).run();
}

// { jeu: { maj, c } } de l'élève.
export async function lireRevoir(db, classe, pseudo) {
  const { results } = await db.prepare("SELECT jeu, donnees, maj FROM suivi_listes WHERE classe = ? AND pseudo = ?").bind(classe, pseudo).all();
  const r = {};
  for (const x of results) { try { r[x.jeu] = { maj: x.maj, c: JSON.parse(x.donnees) }; } catch {} }
  return r;
}
