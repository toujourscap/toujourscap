// POST /api/avis : une lettre de la boîte aux lettres (note 1-10, besoins, message, profil). Anonyme.
import { db, BESOINS, PROFILS, MAX_JOUR } from "../../lib/avis.js";
import { json } from "../../lib/commentaires.js";
import { empreinteIp } from "../../lib/comptes.js";

export async function onRequestPost({ request, env }) {
  let d;
  try { d = await request.json(); } catch { return json({ erreur: "Requête invalide" }, 400); }

  // Anti-spam : champ piège invisible rempli, ou lettre écrite en moins de 3 secondes → on fait semblant d'accepter.
  if (d.site || !d.t || Date.now() - Number(d.t) < 3000) return json({ ok: true });

  const note = Math.round(Number(d.note));
  if (!(note >= 1 && note <= 10)) return json({ erreur: "Choisissez une note de 1 à 10." }, 400);
  const besoins = [...new Set((Array.isArray(d.besoins) ? d.besoins : []).filter((b) => b in BESOINS))].join(",");
  const message = String(d.message || "").trim().slice(0, 2000);
  const plu = String(d.plu || "").trim().slice(0, 2000);
  const profil = String(d.profil || "") in PROFILS ? String(d.profil) : "";
  const page = String(d.page || "").replace(/[^a-z0-9/_-]/gi, "").slice(0, 120);

  try {
    const base = await db(env);
    const emp = await empreinteIp(request, env);
    const n = (await base.prepare("SELECT COUNT(*) AS n FROM avis WHERE empreinte = ?").bind(emp).first()).n;
    if (n >= MAX_JOUR) return json({ erreur: "Merci ! La boîte aux lettres a déjà reçu plusieurs lettres de cette connexion aujourd'hui. Revenez demain." }, 429);
    await base.prepare("INSERT INTO avis (note, besoins, message, plu, profil, page, empreinte) VALUES (?, ?, ?, ?, ?, ?, ?)")
      .bind(note, besoins, message, plu, profil, page, emp).run();
  } catch (e) {
    return json({ erreur: "La boîte aux lettres est indisponible pour le moment." }, 503);
  }
  return json({ ok: true });
}
