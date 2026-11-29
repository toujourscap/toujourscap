// /admin/avis : lettres de la boîte aux lettres (identifiant « admin », mot de passe = variable ADMIN_PASSWORD).
import { db, BESOINS, PROFILS } from "../../lib/avis.js";
import { esc, autorise, refus, page as gabarit } from "../../lib/admin.js";

const page = (corps) => gabarit("Boîte aux lettres", "avis", corps);

function lettre(a) {
  const besoins = a.besoins ? a.besoins.split(",").map((b) => `<span style="display:inline-block;background:#e3f0ec;border-radius:99px;padding:1px 9px;margin:2px 0;font-size:.9em">${esc(BESOINS[b] || b)}</span>`).join(" ") : "";
  return `<div class="c"${a.lu ? "" : ' style="border-left:4px solid #e8835a"'}>
  <div class="m"><strong style="font-size:1.2em">${a.note}/10</strong> · ${esc(PROFILS[a.profil] || "—")} · ${esc(a.cree_le)} UTC${a.page ? ` · depuis ${esc(a.page)}` : ""}</div>
  ${besoins ? `<div>${besoins}</div>` : ""}
  ${a.plu ? `<div class="txt">💚 <strong>A plu :</strong> ${esc(a.plu)}</div>` : ""}
  ${a.message ? `<div class="txt">🧰 <strong>Besoin :</strong> ${esc(a.message)}</div>` : ""}
  ${a.lu ? "" : `<form method="post"><input type="hidden" name="id" value="${a.id}"><button class="ok" name="action" value="lu">Marquer comme lue</button></form>`}
  <form method="post" onsubmit="return confirm('Supprimer cette lettre ?')"><input type="hidden" name="id" value="${a.id}"><button class="no" name="action" value="supprimer">Supprimer</button></form>
</div>`;
}

export async function onRequestGet({ request, env }) {
  if (!autorise(request, env)) return refus(env);
  let base;
  try { base = await db(env); } catch { return page("<h1>Boîte aux lettres</h1><p>La base D1 n'est pas encore reliée au site (liaison <code>DB</code>).</p>"); }
  const { results } = await base.prepare("SELECT * FROM avis ORDER BY id DESC LIMIT 300").all();
  const n = results.length;
  const moy = n ? (results.reduce((s, a) => s + a.note, 0) / n).toFixed(1).replace(".", ",") : "—";
  const notes = Array.from({ length: 10 }, (_, i) => results.filter((a) => a.note === i + 1).length);
  const max = Math.max(1, ...notes);
  const histo = notes.map((v, i) => `<div style="display:flex;align-items:center;gap:8px"><span style="width:2em;text-align:right">${i + 1}</span><span style="display:inline-block;height:14px;width:${Math.round((v / max) * 240)}px;background:#1f6f5c;border-radius:3px"></span><span>${v}</span></div>`).join("");
  const cpt = {};
  for (const a of results) for (const b of a.besoins ? a.besoins.split(",") : []) cpt[b] = (cpt[b] || 0) + 1;
  const besoins = Object.entries(cpt).sort((x, y) => y[1] - x[1]).map(([b, v]) => `<li>${esc(BESOINS[b] || b)} : <strong>${v}</strong></li>`).join("");
  const nonLues = results.filter((a) => !a.lu).length;
  return page(`<h1>📮 Boîte aux lettres</h1>
<p class="m">${n} lettre${n > 1 ? "s" : ""} (dont ${nonLues} non lue${nonLues > 1 ? "s" : ""}) · note moyenne <strong>${moy}/10</strong></p>
${n ? `<h2>Notes</h2>${histo}<h2>Besoins cochés</h2><ul>${besoins || "<li>Aucun</li>"}</ul>` : ""}
<h2>Lettres</h2>
${results.map(lettre).join("") || '<p class="vide">La boîte aux lettres est vide pour l\'instant.</p>'}`);
}

export async function onRequestPost({ request, env }) {
  if (!autorise(request, env)) return refus(env);
  const f = await request.formData();
  const id = Number(f.get("id"));
  const base = await db(env);
  if (id && f.get("action") === "lu") await base.prepare("UPDATE avis SET lu = 1 WHERE id = ?").bind(id).run();
  if (id && f.get("action") === "supprimer") await base.prepare("DELETE FROM avis WHERE id = ?").bind(id).run();
  return Response.redirect(new URL(request.url).toString(), 303);
}
