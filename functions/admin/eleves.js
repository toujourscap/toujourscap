// /admin/eleves : « Mes élèves » de l'administrateur (classe 0 ; identifiant « admin », mot de passe ADMIN_PASSWORD).
// La page elle-même est dans lib/classe.js (la même pour les comptes enseignants, /enseignant).
import { autorise, refus, page } from "../../lib/admin.js";
import { base } from "../../lib/suivi.js";
import { detailEleve, pageClasse, prenomsJson, actionClasse } from "../../lib/classe.js";

const titre = "Mes élèves";

export async function onRequestGet({ request, env }) {
  if (!autorise(request, env)) return refus(env);
  let db;
  try { db = await base(env); } catch {
    return page(titre, "eleves", `<h1>${titre}</h1><p>La base D1 n'est pas encore reliée au site (liaison <code>DB</code>).</p>`);
  }
  const pseudo = new URL(request.url).searchParams.get("pseudo");
  if (pseudo) return detailEleve(db, 0, pseudo);
  return page(titre, "eleves", await pageClasse(db, 0, {
    apres: `<p class="m" style="margin-top:16px">D'autres enseignants peuvent avoir leur propre classe : <a href="/enseignant">toujourscap.com/enseignant</a> (un compte chacun, sans e-mail).</p>`,
  }));
}

export async function onRequestPost({ request, env }) {
  if (!autorise(request, env)) return refus(env);
  const db = await base(env);
  if ((request.headers.get("content-type") || "").startsWith("application/json")) return prenomsJson(db, 0, request);
  await actionClasse(db, 0, await request.formData());
  return Response.redirect(new URL(new URL(request.url).pathname, request.url).toString(), 303);
}
