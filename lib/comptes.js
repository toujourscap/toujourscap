// Comptes du site (pseudo + mot de passe, sans e-mail) pour les services qui coûtent : compte rendu rédigé par IA.
// Base D1 liée sous le nom DB. Mot de passe : PBKDF2-SHA256 avec un sel : 10 000 itérations pour les sels « k1: »
// (100 000 dépassait les 10 ms de calcul de l'offre gratuite Cloudflare → page d'erreur 1102), 100 000 pour les plus anciens.
// Sessions : seule l'empreinte SHA-256 du jeton est gardée, 90 jours.
// Administrateur : pseudo « admin » + mot de passe ADMIN_PASSWORD (le même que les pages /admin) → aucune limite.
import { json } from "./commentaires.js";

export { json };

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS comptes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    pseudo TEXT NOT NULL UNIQUE COLLATE NOCASE,
    sel TEXT NOT NULL,
    hash TEXT NOT NULL,
    admin INTEGER NOT NULL DEFAULT 0,
    cree_le TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    empreinte TEXT PRIMARY KEY,
    compte INTEGER NOT NULL,
    expire TEXT NOT NULL
  )`,
  "CREATE INDEX IF NOT EXISTS idx_sessions_compte ON sessions (compte)",
  "CREATE TABLE IF NOT EXISTS ia_quota (cle TEXT PRIMARY KEY, jour TEXT NOT NULL, n INTEGER NOT NULL)",
  // Demandes écrites pour dépasser la limite du jour (lues et accordées sur /admin/comptes).
  `CREATE TABLE IF NOT EXISTS ia_demandes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    compte INTEGER NOT NULL,
    message TEXT NOT NULL,
    statut TEXT NOT NULL DEFAULT 'attente',
    cree_le TEXT NOT NULL DEFAULT (datetime('now'))
  )`,
];
// Colonne ajoutée après coup : limite personnelle accordée par l'administrateur (NULL = limite normale).
// E-mail facultatif d'une demande : effacé dès que la demande est accordée ou refusée.
const AJOUTS = ["ALTER TABLE comptes ADD COLUMN max_jour INTEGER", "ALTER TABLE ia_demandes ADD COLUMN email TEXT"];
let pret = false;
export async function base(env) {
  if (!env.DB) throw new Error("Base D1 non reliée");
  if (!pret) {
    for (const s of SCHEMA) await env.DB.prepare(s).run();
    for (const s of AJOUTS) { try { await env.DB.prepare(s).run(); } catch { /* colonne déjà là */ } }
    pret = true;
  }
  return env.DB;
}

export const PSEUDO_RE = /^[\p{L}\p{N}_.\- ]{3,24}$/u;
export const RESERVES = new Set(["admin", "administrateur", "toujourscap", "toujours cap", "moderateur"]);
const SESSION_JOURS = 90;

// Limites : 3 comptes rendus par jour et par compte, 3 par jour et par connexion internet, 3 comptes créés par jour
// et par connexion. Au-delà : demande écrite, l'administrateur fixe alors une limite personnelle (max_jour) au compte,
// qui n'est plus soumis à la limite par connexion.
export const LIMITE = 3;
export const limiteDe = (env, compte) => (compte && compte.max_jour) || Number(env.CR_MAX_COMPTE || LIMITE);
export const limiteIp = (env) => Number(env.CR_MAX_IP || LIMITE);
export const limiteInscriptions = (env) => Number(env.CR_MAX_INSCRIPTIONS || LIMITE);

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
export const sha256 = async (s) => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));

export async function hacher(mdp, sel) {
  const cle = await crypto.subtle.importKey("raw", new TextEncoder().encode(mdp), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(sel), iterations: String(sel).startsWith("k1:") ? 10000 : 100000 }, cle, 256);
  return hex(bits);
}
export const aleatoire = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));

export function egal(a, b) {
  a = String(a); b = String(b);
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

// Connexion internet reconnue le temps d'une journée par une empreinte chiffrée : l'adresse IP n'est jamais enregistrée.
export async function empreinteIp(request, env) {
  const ip = request.headers.get("cf-connecting-ip") || "";
  return (await sha256(`${aujourdhui()}|${ip}|${String(env.ADMIN_PASSWORD || env.ANTHROPIC_API_KEY || "").slice(-12)}`)).slice(0, 32);
}

export function memeOrigine(request) {
  const o = request.headers.get("origin");
  try { return !!o && new URL(o).host === new URL(request.url).host; } catch { return false; }
}

export async function ouvrirSession(db, compte) {
  const jeton = aleatoire(32);
  const expire = new Date(Date.now() + SESSION_JOURS * 864e5).toISOString();
  await db.prepare("INSERT INTO sessions (empreinte, compte, expire) VALUES (?, ?, ?)").bind(await sha256(jeton), compte, expire).run();
  if (Math.random() < 0.05) await db.prepare("DELETE FROM sessions WHERE expire < ?").bind(new Date().toISOString()).run();
  return jeton;
}

// Session de l'administrateur (compte « admin » créé au premier usage). Le mot de passe est vérifié par l'appelant.
export async function sessionAdmin(db) {
  let row = await db.prepare("SELECT id FROM comptes WHERE pseudo = 'admin'").first();
  if (!row) row = await db.prepare("INSERT INTO comptes (pseudo, sel, hash, admin) VALUES ('admin', '', '', 1) RETURNING id").first();
  return ouvrirSession(db, row.id);
}

// Compte connecté (en-tête Authorization: Bearer <jeton>) ou null.
export async function compteDe(request, db) {
  const h = request.headers.get("authorization") || "";
  const jeton = h.startsWith("Bearer ") ? h.slice(7).trim() : "";
  if (!/^[0-9a-f]{64}$/.test(jeton)) return null;
  const empreinte = await sha256(jeton);
  const row = await db.prepare(
    "SELECT c.id, c.pseudo, c.admin, c.max_jour, s.expire FROM sessions s JOIN comptes c ON c.id = s.compte WHERE s.empreinte = ?",
  ).bind(empreinte).first();
  if (!row || row.expire < new Date().toISOString()) return null;
  return { id: row.id, pseudo: row.pseudo, admin: !!row.admin, max_jour: row.max_jour || null, empreinte };
}

// Compteurs journaliers (table ia_quota partagée avec la correction par IA des jeux).
export const aujourdhui = () => new Date().toISOString().slice(0, 10);
export async function lire(db, cle) {
  const row = await db.prepare("SELECT jour, n FROM ia_quota WHERE cle = ?").bind(cle).first();
  return row && row.jour === aujourdhui() ? row.n : 0;
}
export async function ajouter(db, cle) {
  const jour = aujourdhui();
  const row = await db.prepare(
    "INSERT INTO ia_quota (cle, jour, n) VALUES (?, ?, 1) ON CONFLICT(cle) DO UPDATE SET n = CASE WHEN jour = excluded.jour THEN n + 1 ELSE 1 END, jour = excluded.jour RETURNING n",
  ).bind(cle, jour).first();
  if (Math.random() < 0.02) await db.prepare("DELETE FROM ia_quota WHERE jour < ? AND (cle LIKE 'ip:%' OR cle LIKE 'ins:%')").bind(jour).run();
  return row ? row.n : 1;
}

export async function turnstileOk(env, token, ip) {
  if (!(env.TURNSTILE_SECRET && env.TURNSTILE_SITEKEY)) return true;
  if (!token) return false;
  try {
    const f = new FormData();
    f.append("secret", env.TURNSTILE_SECRET); f.append("response", String(token)); if (ip) f.append("remoteip", ip);
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: f });
    return (await r.json()).success === true;
  } catch { return false; }
}
