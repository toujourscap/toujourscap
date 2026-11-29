// /admin/comptes : demandes écrites pour dépasser la limite de comptes rendus par IA, et limites personnelles.
// (identifiant « admin », mot de passe = variable ADMIN_PASSWORD)
import { esc, autorise, refus, page as gabarit } from "../../lib/admin.js";
import { base, lire, aujourdhui, LIMITE } from "../../lib/comptes.js";

const page = (corps) => gabarit("Comptes et demandes", "comptes", corps);

function demande(d, max) {
  return `<div class="c">
  <div class="m"><strong>${esc(d.pseudo || "(compte supprimé)")}</strong> · ${esc(d.cree_le)} UTC · limite actuelle : ${d.max_jour || max} par jour</div>
  <div class="txt">${esc(d.message)}</div>
  ${d.email ? `<p class="m">Réponse souhaitée par e-mail : <a href="mailto:${esc(d.email)}?subject=${encodeURIComponent("Toujours cap ! : votre demande de comptes rendus")}">${esc(d.email)}</a> — à écrire depuis l'adresse du site (toujourscap.com@gmail.com). L'adresse sera effacée dès que vous aurez accordé ou refusé.</p>` : '<p class="m">Pas d\'e-mail : la réponse s\'affichera à la personne sur le site.</p>'}
  <form method="post"><input type="hidden" name="id" value="${d.id}">
    <label>Nouvelle limite par jour <input type="number" name="max" min="1" max="100" value="${Math.max(10, d.max_jour || 0)}" style="width:5em"></label>
    <button class="ok" name="action" value="accorder">Accorder</button>
    <button class="no" name="action" value="refuser">Refuser</button></form>
</div>`;
}

export async function onRequestGet({ request, env }) {
  if (!autorise(request, env)) return refus(env);
  let db;
  try { db = await base(env); } catch { return page("<h1>Comptes</h1><p>La base D1 n'est pas encore reliée au site (liaison <code>DB</code>).</p>"); }
  const max = Number(env.CR_MAX_COMPTE || LIMITE);
  const { results: attente } = await db.prepare(
    "SELECT d.id, d.message, d.email, d.cree_le, c.pseudo, c.max_jour FROM ia_demandes d LEFT JOIN comptes c ON c.id = d.compte WHERE d.statut = 'attente' ORDER BY d.id",
  ).all();
  const { results: perso } = await db.prepare("SELECT id, pseudo, max_jour FROM comptes WHERE max_jour IS NOT NULL AND admin = 0 ORDER BY pseudo").all();
  const nComptes = (await db.prepare("SELECT COUNT(*) AS n FROM comptes WHERE admin = 0").first()).n;
  const nJour = await lire(db, "crjour:" + aujourdhui());
  return page(`<h1>Comptes et demandes</h1>
<p class="m">Compte rendu rédigé par IA : ${max} par jour et par compte, ${Number(env.CR_MAX_IP || LIMITE)} par jour et par connexion internet, ${Number(env.CR_MAX_INSCRIPTIONS || LIMITE)} comptes créés par jour et par connexion. ${Number(env.CR_MAX_JOUR || 12)} par jour au total pour tous les comptes ordinaires. Une limite accordée ici remplace la limite du compte et lève celle de la connexion et celle du total du site.</p>
<div class="tuiles"><div class="tuile"><b>${nComptes}</b><span>comptes</span></div><div class="tuile"><b>${nJour}</b><span>comptes rendus aujourd'hui sur ${Number(env.CR_MAX_JOUR || 12)} (comptes ordinaires)</span></div><div class="tuile"><b>${attente.length}</b><span>demandes en attente</span></div></div>
<h2>Demandes en attente (${attente.length})</h2>
${attente.map((d) => demande(d, max)).join("") || '<p class="vide">Aucune demande en attente.</p>'}
<h2>Limites personnelles (${perso.length})</h2>
${perso.length ? `<table><tr><th>Pseudo</th><th class="n">Par jour</th><th></th></tr>${perso.map((c) => `<tr><td>${esc(c.pseudo)}</td><td class="n">${c.max_jour}</td><td class="n"><form method="post"><input type="hidden" name="compte" value="${c.id}"><button class="no" name="action" value="retirer">Revenir à ${max}</button></form></td></tr>`).join("")}</table>` : '<p class="vide">Aucune limite personnelle.</p>'}`);
}

export async function onRequestPost({ request, env }) {
  if (!autorise(request, env)) return refus(env);
  const f = await request.formData();
  const db = await base(env);
  const action = f.get("action"), id = Number(f.get("id")), compte = Number(f.get("compte"));
  if (id && action === "accorder") {
    const n = Math.min(100, Math.max(1, Math.round(Number(f.get("max")) || 0)));
    const d = await db.prepare("SELECT compte FROM ia_demandes WHERE id = ?").bind(id).first();
    if (d) await db.batch([
      db.prepare("UPDATE comptes SET max_jour = ? WHERE id = ? AND admin = 0").bind(n, d.compte),
      db.prepare("UPDATE ia_demandes SET statut = 'accordee', email = NULL WHERE id = ?").bind(id),
    ]);
  }
  if (id && action === "refuser") await db.prepare("UPDATE ia_demandes SET statut = 'refusee', email = NULL WHERE id = ?").bind(id).run();
  if (compte && action === "retirer") await db.prepare("UPDATE comptes SET max_jour = NULL WHERE id = ?").bind(compte).run();
  return Response.redirect(new URL(request.url).toString(), 303);
}
