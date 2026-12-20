// /api/suivi : résultats des élèves de la classe (pseudos d'animaux, aucun prénom).
//   GET  ?code=ABCDE                 → animaux de la classe { ok, animaux: [{id, emoji, nom}] }
//   GET  ?code=ABCDE&pseudo=lion     → + vols de cet élève (pour retrouver son carnet sur un autre appareil)
//   GET  ?code=ABCDE&pseudo=lion&quoi=revoir → seulement sa liste « à revoir » { ok, revoir: { jeu: { maj, c } } }
//   POST { code, pseudo, v }         → enregistre un résultat (même règle de remplacement que le carnet local)
//   POST { code, pseudo, revoir: { jeu, maj, c } } → enregistre sa liste « à revoir » d'un jeu (la plus récente gagne)
import { json } from "../../lib/commentaires.js";
import { base, classeDuCode, ANIMAL, nettoieVol, volCarnet, MAX_VOLS, nettoieRevoir, garderRevoir, lireRevoir } from "../../lib/suivi.js";

async function verifier(env, code, pseudo) {
  code = String(code || "").toUpperCase();
  const db = await base(env);
  const classe = await classeDuCode(db, code);
  if (classe == null) return { err: "code" };
  if (pseudo != null) {
    if (!ANIMAL[pseudo]) return { err: "pseudo" };
    const e = await db.prepare("SELECT 1 FROM suivi_membres WHERE classe = ? AND pseudo = ?").bind(classe, pseudo).first();
    if (!e) return { err: "pseudo" };
  }
  return { db, classe };
}

export async function onRequestGet({ request, env }) {
  const u = new URL(request.url);
  const pseudo = u.searchParams.get("pseudo");
  let r;
  try { r = await verifier(env, u.searchParams.get("code"), pseudo || null); } catch { return json({ ok: false, err: "base" }, 503); }
  if (r.err) return json({ ok: false, err: r.err }, 404);
  const k = r.classe;
  if (pseudo && u.searchParams.get("quoi") === "revoir") return json({ ok: true, revoir: await lireRevoir(r.db, k, pseudo) });
  const { results } = await r.db.prepare("SELECT pseudo FROM suivi_membres WHERE classe = ?").bind(k).all();
  const animaux = results.map((x) => ANIMAL[x.pseudo]).filter(Boolean).sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  const rep = { ok: true, animaux };
  if (pseudo) {
    const { results: vols } = await r.db.prepare("SELECT * FROM suivi_vols WHERE classe = ? AND pseudo = ? ORDER BY t DESC LIMIT 400").bind(k, pseudo).all();
    rep.vols = vols.reverse().map(volCarnet);
    rep.revoir = await lireRevoir(r.db, k, pseudo);
  }
  return json(rep);
}

export async function onRequestPost({ request, env }) {
  let d;
  try { d = JSON.parse(await request.text()); } catch { return json({ ok: false }, 400); }
  const rv = d && d.revoir ? nettoieRevoir(d.revoir) : null;
  const v = rv ? null : nettoieVol(d && d.v);
  if (!v && !rv) return json({ ok: false, err: "vol" }, 400);
  let r;
  try { r = await verifier(env, d.code, String(d.pseudo || "")); } catch { return json({ ok: false, err: "base" }, 503); }
  if (r.err) return json({ ok: false, err: r.err }, 404);
  const p = d.pseudo, db = r.db, k = r.classe;
  if (rv) { await garderRevoir(db, k, p, rv); return json({ ok: true }); }
  await db.batch([
    // même partie : la séance sans bilan et un résultat de même clé sont remplacés (comme dans le carnet local)
    db.prepare("DELETE FROM suivi_vols WHERE classe = ? AND pseudo = ? AND ses = ? AND ses != '' AND (type = 'seance' OR (cle != '' AND cle = ?))").bind(k, p, v.ses, v.cle),
    db.prepare("INSERT INTO suivi_vols (classe, pseudo, jeu, t, ses, cle, type, s, n, g, niv, d, dur) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(k, p, v.jeu, v.t, v.ses, v.cle, v.type, v.s, v.n, v.g, v.niv, v.d, v.dur),
    db.prepare("DELETE FROM suivi_vols WHERE classe = ? AND pseudo = ? AND id NOT IN (SELECT id FROM suivi_vols WHERE classe = ? AND pseudo = ? ORDER BY t DESC LIMIT ?)").bind(k, p, k, p, MAX_VOLS),
  ]);
  return json({ ok: true });
}
