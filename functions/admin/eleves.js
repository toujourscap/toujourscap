// /admin/eleves : « Mes élèves » — ce que fait chaque élève dans les jeux (identifiant « admin », mot de passe ADMIN_PASSWORD).
// Le serveur ne connaît que des pseudos d'animaux. Les vrais prénoms sont écrits et gardés
// dans le navigateur de l'enseignant (localStorage « suivi-prenoms »). Pour les retrouver sur ses autres appareils,
// l'enseignant choisit une phrase secrète : la liste est chiffrée dans son navigateur (AES-GCM) avant l'envoi,
// et le serveur ne garde que ce texte chiffré (suivi_reglages « prenoms »), illisible sans la phrase.
import { esc, autorise, refus, page } from "../../lib/admin.js";
import { json } from "../../lib/commentaires.js";
import { base, codeClasse, nouveauCode, ANIMAUX, ANIMAL, volCarnet, GARDE, lireRevoir } from "../../lib/suivi.js";

const titre = "Mes élèves";

export async function onRequestGet({ request, env }) {
  if (!autorise(request, env)) return refus(env);
  let db;
  try { db = await base(env); } catch {
    return page(titre, "eleves", `<h1>${titre}</h1><p>La base D1 n'est pas encore reliée au site (liaison <code>DB</code>).</p>`);
  }
  const u = new URL(request.url);

  // Détail d'un élève (appelé par la page en JavaScript)
  const pseudo = u.searchParams.get("pseudo");
  if (pseudo) {
    if (!ANIMAL[pseudo]) return json({ ok: false }, 404);
    const { results } = await db.prepare("SELECT * FROM suivi_vols WHERE pseudo = ? ORDER BY t DESC LIMIT 1000").bind(pseudo).all();
    return json({ ok: true, vols: results.map(volCarnet), revoir: await lireRevoir(db, pseudo) });
  }

  await db.batch([db.prepare("DELETE FROM suivi_vols WHERE t < ?").bind(Date.now() - GARDE), db.prepare("DELETE FROM suivi_revoir WHERE maj < ?").bind(Date.now() - GARDE)]);
  const code = await codeClasse(db, true);
  const chiffre = await db.prepare("SELECT valeur FROM suivi_reglages WHERE cle = 'prenoms'").first();
  const semaine = Date.now() - 7 * 86400000;
  const { results: eleves } = await db.prepare(`SELECT e.pseudo, e.cree, COUNT(v.id) AS vols, MAX(v.t) AS dernier,
      SUM(CASE WHEN v.t >= ? THEN 1 ELSE 0 END) AS semaine, COUNT(DISTINCT v.jeu) AS jeux
    FROM suivi_eleves e LEFT JOIN suivi_vols v ON v.pseudo = e.pseudo GROUP BY e.pseudo`).bind(semaine).all();
  const donnees = {
    code,
    prenoms: chiffre ? chiffre.valeur : "",
    eleves: eleves.filter((e) => ANIMAL[e.pseudo]).map((e) => ({ ...ANIMAL[e.pseudo], vols: e.vols, dernier: e.dernier, semaine: e.semaine || 0, jeux: e.jeux })),
    libres: ANIMAUX.filter(([id]) => !eleves.some((e) => e.pseudo === id)).map(([id, emoji, nom]) => ({ id, emoji, nom })),
  };
  const data = JSON.stringify(donnees).replace(/</g, "\\u003c");

  return page(titre, "eleves", `<style>
.code{font:800 2rem/1 ui-monospace,monospace;letter-spacing:.3em;background:#fff;border:2px dashed #1f6f5c;border-radius:12px;padding:8px 16px;display:inline-block}
input.pr{font:inherit;padding:6px 10px;border:1px solid #d9d1c3;border-radius:8px;width:100%;max-width:220px}
.em{font-size:1.6rem;line-height:1}
.libres{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}
.libres button{background:#fff;border:1px solid #e7e0d4;font-weight:600}
.libres button:hover{background:#d8ebe5}
.fiche{margin-top:20px}
.fiche h2{display:flex;align-items:center;gap:10px}
td.bon{color:#1f6f5c;font-weight:700}td.faible{color:#a23b17;font-weight:700}
details summary{cursor:pointer;font-weight:600}
textarea{width:100%;min-height:120px;font:14px ui-monospace,monospace;border:1px solid #d9d1c3;border-radius:8px;padding:8px}
.sec{background:#fff;border:1px solid #e7e0d4;color:#23302c}
#etiquettes{display:none}
@media print{
  body *{visibility:hidden}
  #etiquettes,#etiquettes *{visibility:visible}
  #etiquettes{display:grid!important;position:absolute;inset:0;grid-template-columns:repeat(3,1fr);gap:8mm;padding:8mm}
  .etq{border:1.5px dashed #555;border-radius:10px;padding:6mm;text-align:center;font:600 14pt system-ui,sans-serif;break-inside:avoid}
  .etq span{display:block;font-size:40pt;line-height:1.1}.etq b{display:block;font-size:18pt}.etq small{font-size:10pt;color:#555}
}
</style>
<h1>👩‍🏫 ${titre}</h1>
<p class="m">Ce que font tes élèves dans les jeux du site. En ligne, chaque élève n'est qu'un <b>animal</b> : les vrais prénoms que tu écris ici restent <b>dans ce navigateur</b>, ou partent <b>chiffrés</b> avec ta phrase secrète pour que tu les retrouves sur tes autres appareils (voir 3). Résultats effacés automatiquement au bout de 400 jours.</p>

<h2>1. Le code de la classe</h2>
<p>Les élèves l'écrivent une fois dans <a href="/post/la-tour-de-controle/" target="_blank">La tour de contrôle</a> (bouton « 🏫 Mon enseignant m'a donné un code »), puis choisissent leur animal.</p>
<p><span class="code">${esc(code)}</span>
<form method="post" onsubmit="return confirm('Changer le code ? Les appareils des élèves devront saisir le nouveau code (les résultats sont gardés).')"><button class="sec" name="action" value="code">Changer le code</button></form></p>

<h2>2. Mes élèves</h2>
<div id="liste"></div>
<details style="margin-top:12px"><summary>➕ Ajouter des animaux</summary>
  <p class="m">Clique sur un animal pour l'ajouter à la classe, ou ajoute-en plusieurs d'un coup.</p>
  <div class="libres" id="libres"></div>
  <form method="post"><input type="hidden" name="action" value="plusieurs"><label>Ajouter <input name="n" type="number" min="1" max="40" value="5" style="width:70px"> animaux</label> <button class="ok">Ajouter</button></form>
</details>
<p style="margin-top:12px"><button class="sec" type="button" id="imprimer">🖨️ Imprimer les étiquettes (animal + prénom)</button></p>

<div id="fiche" class="fiche"></div>

<h2>3. Mes autres appareils</h2>
<p class="m">Les résultats et la liste « à revoir » de chaque animal sont déjà gardés en ligne : l'élève les retrouve sur la tablette, l'ordinateur de la classe ou à la maison, dès qu'il a écrit le code de la classe et choisi son animal. Cette page s'ouvre aussi partout avec ton mot de passe.</p>
<div class="c" id="synchro"></div>
<details><summary>Sans phrase secrète : copier / coller la liste des prénoms</summary>
  <p class="m">Pour retrouver les prénoms sur un autre ordinateur : copie cette liste, puis colle-la sur l'autre appareil (page « Mes élèves ») et clique « Enregistrer ».</p>
  <textarea id="corresp" spellcheck="false"></textarea>
  <p><button class="ok" type="button" id="enreg">Enregistrer</button> <button class="sec" type="button" id="copier">📋 Copier</button> <span class="m" id="msg"></span></p>
</details>
<details style="margin-top:12px"><summary>Tout effacer</summary>
  <form method="post" onsubmit="return confirm('Effacer TOUS les animaux et TOUS les résultats de la classe ?')"><button class="no" name="action" value="tout">Effacer tous les élèves et leurs résultats</button></form>
</details>

<div id="etiquettes"></div>

<style>#synchro input{font:inherit;padding:6px 10px;border:1px solid #d9d1c3;border-radius:8px;width:100%;max-width:320px;margin:4px 0 8px}#synchro p{margin:6px 0}</style>
<script>window.TDC_SANS_UI = true;</script>
<script src="/outils/tour-de-controle.js"></script>
<script>
var D = ${data};
var CLE = "suivi-prenoms";
var $ = function (id) { return document.getElementById(id); };
function esc(s) { return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
function prenoms() { try { return JSON.parse(localStorage.getItem(CLE) || "{}") || {}; } catch (e) { return {}; } }
function garder(p, sansEnvoi) {
  try { localStorage.setItem(CLE, JSON.stringify(p)); if (!sansEnvoi) localStorage.setItem(CLE + "-maj", String(Date.now())); } catch (e) {}
  if (!sansEnvoi) bientot();
}
var INFO = {}; (window.TDC && TDC.JEUX || []).forEach(function (z) { z[1].forEach(function (j) { INFO[j[0]] = j[1]; }); });
function titreJeu(j) { return INFO[j] || j.replace(/-/g, " ").replace(/^./, function (c) { return c.toUpperCase(); }); }
function jour(t) { if (!t) return "—"; var d = new Date(t); return d.toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" }) + " " + d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }); }
function duree(s) { s = Math.round(s || 0); var m = Math.round(s / 60); return m < 1 ? s + " s" : m < 60 ? m + " min" : Math.floor(m / 60) + " h " + String(m % 60).padStart(2, "0"); }
function pct(v) { return (typeof v.s === "number" && v.n) ? Math.max(0, Math.min(1, v.s / v.n)) : (v.g === true ? 1 : v.g === false ? 0 : null); }
function resultat(v) {
  if (v.type === "seance") return "Séance (" + duree(v.dur) + ")";
  if (typeof v.s === "number" && v.n) return v.s + " / " + v.n + " (" + Math.round(100 * pct(v)) + " %)";
  if (typeof v.s === "number") return String(v.s);
  if (v.g === true) return "Gagné"; if (v.g === false) return "Perdu";
  return "Joué";
}

function liste() {
  var P = prenoms();
  var L = D.eleves.slice().sort(function (a, b) { return (P[a.id] || "~" + a.nom).localeCompare(P[b.id] || "~" + b.nom, "fr"); });
  $("liste").innerHTML = L.length ? '<table><tr><th>Animal</th><th>Prénom</th><th class="n">Parties</th><th class="n">7 jours</th><th>Dernière partie</th><th></th></tr>' +
    L.map(function (e) {
      return '<tr><td><span class="em">' + e.emoji + '</span> ' + esc(e.nom) + '</td><td><input class="pr" data-id="' + e.id + '" value="' + esc(P[e.id] || "") + '" placeholder="Prénom de l\\'élève" maxlength="40"></td>' +
        '<td class="n">' + e.vols + '</td><td class="n">' + e.semaine + '</td><td>' + jour(e.dernier) + '</td>' +
        '<td class="n"><button class="ok" type="button" data-voir="' + e.id + '">Voir</button>' +
        '<form method="post" onsubmit="return confirm(\\'Retirer ' + esc(e.nom) + ' de la classe et effacer ses résultats ?\\')"><input type="hidden" name="id" value="' + e.id + '"><button class="no" name="action" value="retirer" title="Retirer">✕</button></form></td></tr>';
    }).join("") + "</table>"
    : '<p class="vide">Aucun élève pour l\\'instant : ajoute des animaux ci-dessous (un par élève).</p>';
  $("libres").innerHTML = D.libres.map(function (a) { return '<form method="post"><input type="hidden" name="action" value="ajouter"><input type="hidden" name="id" value="' + a.id + '"><button title="Ajouter ' + esc(a.nom) + '">' + a.emoji + " " + esc(a.nom) + "</button></form>"; }).join("");
  annexes();
}
function annexes() {
  var P = prenoms();
  var L = D.eleves.slice().sort(function (a, b) { return (P[a.id] || "~" + a.nom).localeCompare(P[b.id] || "~" + b.nom, "fr"); });
  $("corresp").value = L.filter(function (e) { return P[e.id]; }).map(function (e) { return e.id + " = " + P[e.id]; }).join("\\n");
  $("etiquettes").innerHTML = L.map(function (e) { return '<div class="etq"><span>' + e.emoji + "</span><b>" + esc(e.nom) + "</b>" + esc(P[e.id] || "") + "<br><small>Code de la classe : " + esc(D.code) + "</small></div>"; }).join("");
}
$("liste").addEventListener("input", function (e) {
  var i = e.target.closest("input.pr"); if (!i) return;
  var P = prenoms(), v = i.value.trim(); if (v) P[i.dataset.id] = v; else delete P[i.dataset.id]; garder(P); annexes();
});
$("liste").addEventListener("click", function (e) { var b = e.target.closest("[data-voir]"); if (b) fiche(b.dataset.voir); });

function fiche(id) {
  var e = D.eleves.filter(function (x) { return x.id === id; })[0]; if (!e) return;
  var P = prenoms(), nom = P[id] || e.nom;
  $("fiche").innerHTML = '<h2><span class="em">' + e.emoji + "</span> " + esc(nom) + ' <span class="m">(' + esc(e.nom) + ")</span></h2><p class='m'>Chargement…</p>";
  $("fiche").scrollIntoView({ behavior: "smooth" });
  fetch("?pseudo=" + encodeURIComponent(id), { credentials: "same-origin" }).then(function (r) { return r.json(); }).then(function (d) {
    var vols = d.vols || [], parJeu = {};
    vols.forEach(function (v) { (parJeu[v.j] = parJeu[v.j] || []).push(v); });
    var temps = vols.reduce(function (s, v) { return s + (v.dur || 0); }, 0);
    var rv = d.revoir || {}, rvJeux = Object.keys(rv).filter(function (j) { return rv[j].c && Object.keys(rv[j].c).length; });
    var aRevoir = rvJeux.length ? "<h2>🔁 À revoir</h2><p class='m'>Ce que l'élève a raté et que les jeux lui reproposent (le lendemain, 3 jours puis 7 jours plus tard), sur tous ses appareils.</p><table><tr><th>Jeu</th><th>Éléments</th></tr>" +
      rvJeux.map(function (j) { var c = rv[j].c; return "<tr><td>" + esc(titreJeu(j)) + "</td><td>" + Object.keys(c).map(function (k) { return esc(c[k].l || k); }).join(" · ") + "</td></tr>"; }).join("") + "</table>" : "";
    var jeux = Object.keys(parJeu).sort(function (a, b) { return parJeu[b][0].t - parJeu[a][0].t; });
    var resume = jeux.map(function (j) {
      var L = parJeu[j], notes = L.map(pct).filter(function (q) { return q != null; });
      var moy = notes.length ? Math.round(100 * notes.reduce(function (s, q) { return s + q; }, 0) / notes.length) : null;
      var der = notes.length ? Math.round(100 * notes[0]) : null;
      return "<tr><td>" + esc(titreJeu(j)) + '</td><td class="n">' + L.length + '</td><td class="n">' + (moy == null ? "—" : moy + " %") + '</td><td class="n ' + (der == null ? "" : der >= 60 ? "bon" : "faible") + '">' + (der == null ? "—" : der + " %") + "</td><td>" + jour(L[0].t) + "</td></tr>";
    }).join("");
    var detail = vols.slice(0, 300).map(function (v) {
      var q = pct(v);
      return "<tr><td>" + jour(v.t) + "</td><td>" + esc(titreJeu(v.j)) + '</td><td class="' + (q == null ? "" : q >= .6 ? "bon" : "faible") + '">' + esc(resultat(v)) + "</td><td>" + esc(v.niv || "") + "</td><td>" + esc(v.d || "") + '</td><td class="n">' + duree(v.dur) + "</td></tr>";
    }).join("");
    $("fiche").innerHTML = '<h2><span class="em">' + e.emoji + "</span> " + esc(nom) + ' <span class="m">(' + esc(e.nom) + ")</span></h2>" +
      '<div class="tuiles"><div class="tuile"><b>' + vols.length + '</b><span>parties</span></div><div class="tuile"><b>' + jeux.length + '</b><span>jeux différents</span></div><div class="tuile"><b>' + duree(temps) + "</b><span>temps de jeu</span></div></div>" +
      aRevoir + (vols.length ? "<h2>Par jeu</h2><table><tr><th>Jeu</th><th class='n'>Parties</th><th class='n'>Moyenne</th><th class='n'>Dernière</th><th>Dernière fois</th></tr>" + resume + "</table>" +
        "<h2>Toutes les parties</h2><div style='overflow:auto'><table><tr><th>Quand</th><th>Jeu</th><th>Résultat</th><th>Niveau</th><th>Bilan</th><th class='n'>Durée</th></tr>" + detail + "</table></div>" +
        '<p><form method="post" onsubmit="return confirm(\\'Effacer les résultats de ' + esc(nom) + ' ? (l’animal reste dans la classe)\\')"><input type="hidden" name="id" value="' + id + '"><button class="no" name="action" value="vider">Effacer ses résultats</button></form></p>'
        : '<p class="vide">Pas encore de partie enregistrée avec cet animal.</p>');
  }, function () { $("fiche").innerHTML = "<p>Impossible de charger les résultats.</p>"; });
}

$("enreg").addEventListener("click", function () {
  var P = prenoms(), n = 0;
  $("corresp").value.split(/\\n/).forEach(function (l) { var m = l.match(/^\\s*([a-z]+)\\s*=\\s*(.+?)\\s*$/); if (m) { P[m[1]] = m[2].slice(0, 40); n++; } });
  garder(P); liste(); $("msg").textContent = n + " prénom" + (n > 1 ? "s" : "") + " enregistré" + (n > 1 ? "s" : "") + " sur cet appareil.";
});
$("copier").addEventListener("click", function () { $("corresp").select(); try { navigator.clipboard.writeText($("corresp").value); } catch (e) { document.execCommand("copy"); } $("msg").textContent = "Liste copiée."; });
$("imprimer").addEventListener("click", function () { liste(); print(); });

/* ---------- Prénoms sur mes autres appareils : chiffrés ici avec la phrase secrète, le serveur ne voit que du texte chiffré ---------- */
var PHRASE = "suivi-phrase", serveur = D.prenoms || "", minuterie = 0;
var b64 = function (u) { return btoa(String.fromCharCode.apply(null, new Uint8Array(u))); };
var deb64 = function (s) { return Uint8Array.from(atob(s), function (c) { return c.charCodeAt(0); }); };
function phrase(v) { try { if (v === null) localStorage.removeItem(PHRASE); else if (v) localStorage.setItem(PHRASE, v); return localStorage.getItem(PHRASE) || ""; } catch (e) { return ""; } }
function majLocale() { try { return +localStorage.getItem(CLE + "-maj") || 0; } catch (e) { return 0; } }
function cle(ph, sel) {
  return crypto.subtle.importKey("raw", new TextEncoder().encode(ph), "PBKDF2", false, ["deriveKey"]).then(function (k) {
    return crypto.subtle.deriveKey({ name: "PBKDF2", salt: sel, iterations: 250000, hash: "SHA-256" }, k, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  });
}
function chiffrer(ph, obj) {
  var sel = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  return cle(ph, sel).then(function (k) { return crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, k, new TextEncoder().encode(JSON.stringify(obj))); })
    .then(function (x) { return JSON.stringify({ v: 1, sel: b64(sel), iv: b64(iv), x: b64(x) }); });
}
function dechiffrer(ph, txt) {
  var o = JSON.parse(txt);
  return cle(ph, deb64(o.sel)).then(function (k) { return crypto.subtle.decrypt({ name: "AES-GCM", iv: deb64(o.iv) }, k, deb64(o.x)); })
    .then(function (x) { return JSON.parse(new TextDecoder().decode(x)); });
}
function poster(blob) {
  return fetch(location.pathname, { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "prenoms", blob: blob }) })
    .then(function (r) { if (!r.ok) throw 0; serveur = blob; });
}
function envoyerPrenoms() {
  var ph = phrase(); if (!ph) return Promise.resolve();
  return chiffrer(ph, { maj: majLocale() || Date.now(), P: prenoms() }).then(poster)
    .then(function () { etat("✓ Prénoms enregistrés (chiffrés) à " + new Date().toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" }) + "."); },
      function () { etat("⚠️ Envoi impossible pour l'instant (connexion ?). Les prénoms restent sur cet appareil."); });
}
function bientot() { if (!phrase()) return; clearTimeout(minuterie); minuterie = setTimeout(envoyerPrenoms, 1200); }
var dernierEtat = "";
function etat(t) { dernierEtat = t; var e = $("etat-sync"); if (e) e.textContent = t; }
function recevoirPrenoms(ph) {
  return dechiffrer(ph, serveur).then(function (o) {
    if ((o.maj || 0) > majLocale()) {
      var P = prenoms(); Object.keys(o.P || {}).forEach(function (k) { P[k] = String(o.P[k]).slice(0, 40); });
      Object.keys(P).forEach(function (k) { if (!(o.P || {})[k]) delete P[k]; });
      garder(P, true); try { localStorage.setItem(CLE + "-maj", String(o.maj)); } catch (e) {}
      liste();
    } else if (majLocale() > (o.maj || 0)) envoyerPrenoms();
    return true;
  });
}
function synchro() {
  var ph = phrase(), z = $("synchro");
  if (!window.crypto || !crypto.subtle) { z.innerHTML = "<p class='m'>Ce navigateur ne permet pas de chiffrer les prénoms : utilise le copier / coller ci-dessous.</p>"; return; }
  if (ph) {
    z.innerHTML = "<p><b>🔒 Prénoms retrouvés sur tous tes appareils.</b> Ils sont chiffrés ici avec ta phrase secrète avant l'envoi : le serveur ne peut pas les lire.</p><p class='m' id='etat-sync'>" + esc(dernierEtat) + "</p>" +
      "<p><button class='sec' type='button' id='oublier-ph'>Oublier la phrase sur cet appareil</button> <button class='no' type='button' id='arreter'>Arrêter et effacer la copie chiffrée</button></p>";
    $("oublier-ph").onclick = function () { if (confirm("Oublier la phrase secrète sur cet appareil ? (Les prénoms restent ici et sur le serveur, chiffrés.)")) { phrase(null); synchro(); } };
    $("arreter").onclick = function () { if (confirm("Effacer la copie chiffrée des prénoms ? Ils resteront seulement sur cet appareil.")) poster("").then(function () { phrase(null); dernierEtat = ""; synchro(); }, function () { alert("Impossible pour l'instant (connexion ?)."); }); };
    if (serveur) recevoirPrenoms(ph).catch(function () { phrase(null); synchro(); $("msg-ph").textContent = "Cette phrase ne permet plus d'ouvrir les prénoms enregistrés. Écris la bonne phrase."; });
    else envoyerPrenoms();
    return;
  }
  z.innerHTML = serveur
    ? "<p><b>🔒 Tes prénoms sont enregistrés, chiffrés.</b> Écris ta phrase secrète pour les retrouver sur cet appareil.</p><form id='f-ph'><input type='password' id='ph' autocomplete='current-password' placeholder='Ta phrase secrète'><br><button class='ok'>Retrouver les prénoms</button> <span class='m' id='msg-ph'></span></form>" +
      "<p class='m'>Phrase oubliée ? <button class='sec' type='button' id='refaire'>Recommencer avec une nouvelle phrase</button> (les prénoms de cet appareil remplaceront ceux enregistrés).</p>"
    : "<p>Pour retrouver les <b>prénoms</b> sur ton autre ordinateur ou ta tablette, choisis une <b>phrase secrète</b> (au moins 10 caractères, différente de ton mot de passe). Les prénoms sont chiffrés dans ce navigateur avant l'envoi : sans la phrase, personne ne peut les lire, pas même le serveur. Si tu l'oublies, ils ne pourront pas être retrouvés.</p><form id='f-ph'><input type='password' id='ph' autocomplete='new-password' placeholder='Ma phrase secrète'><br><button class='ok'>Retrouver mes prénoms partout</button> <span class='m' id='msg-ph'></span></form>";
  $("f-ph").onsubmit = function (e) {
    e.preventDefault();
    var v = $("ph").value;
    if (v.length < 10) { $("msg-ph").textContent = "Au moins 10 caractères."; return; }
    $("msg-ph").textContent = "Un instant…";
    if (!serveur) { phrase(v); if (!majLocale()) try { localStorage.setItem(CLE + "-maj", String(Date.now())); } catch (e2) {} synchro(); return; }
    dechiffrer(v, serveur).then(function () { phrase(v); synchro(); }, function () { $("msg-ph").textContent = "Phrase incorrecte."; });
  };
  if ($("refaire")) $("refaire").onclick = function () { if (confirm("Remplacer les prénoms enregistrés par ceux de cet appareil, avec une nouvelle phrase ?")) { serveur = ""; synchro(); } };
}
liste();
synchro();
</script>`);
}

export async function onRequestPost({ request, env }) {
  if (!autorise(request, env)) return refus(env);
  // Prénoms chiffrés dans le navigateur (JSON seulement : un autre site ne peut pas l'envoyer à notre place)
  if ((request.headers.get("content-type") || "").startsWith("application/json")) {
    let d;
    try { d = JSON.parse(await request.text()); } catch { return json({ ok: false }, 400); }
    if (!d || d.action !== "prenoms" || typeof d.blob !== "string" || d.blob.length > 60000) return json({ ok: false }, 400);
    if (d.blob) {
      let o;
      try { o = JSON.parse(d.blob); } catch { return json({ ok: false }, 400); }
      if (!o || o.v !== 1 || ![o.sel, o.iv, o.x].every((x) => typeof x === "string" && /^[A-Za-z0-9+/=]+$/.test(x))) return json({ ok: false }, 400);
    }
    const db = await base(env);
    if (d.blob) await db.prepare("INSERT OR REPLACE INTO suivi_reglages (cle, valeur) VALUES ('prenoms', ?)").bind(d.blob).run();
    else await db.prepare("DELETE FROM suivi_reglages WHERE cle = 'prenoms'").run();
    return json({ ok: true });
  }
  const f = await request.formData();
  const action = f.get("action"), id = String(f.get("id") || "");
  const db = await base(env);
  const maintenant = Date.now();
  if (action === "code") {
    await db.prepare("INSERT OR REPLACE INTO suivi_reglages (cle, valeur) VALUES ('code', ?)").bind(nouveauCode()).run();
  } else if (action === "ajouter" && ANIMAL[id]) {
    await db.prepare("INSERT OR IGNORE INTO suivi_eleves (pseudo, cree) VALUES (?, ?)").bind(id, maintenant).run();
  } else if (action === "plusieurs") {
    const n = Math.max(1, Math.min(40, Number(f.get("n")) || 0));
    const { results } = await db.prepare("SELECT pseudo FROM suivi_eleves").all();
    const pris = new Set(results.map((r) => r.pseudo));
    const libres = ANIMAUX.map(([a]) => a).filter((a) => !pris.has(a)).slice(0, n);
    if (libres.length) await db.batch(libres.map((a) => db.prepare("INSERT OR IGNORE INTO suivi_eleves (pseudo, cree) VALUES (?, ?)").bind(a, maintenant)));
  } else if (action === "retirer" && ANIMAL[id]) {
    await db.batch([db.prepare("DELETE FROM suivi_vols WHERE pseudo = ?").bind(id), db.prepare("DELETE FROM suivi_revoir WHERE pseudo = ?").bind(id), db.prepare("DELETE FROM suivi_eleves WHERE pseudo = ?").bind(id)]);
  } else if (action === "vider" && ANIMAL[id]) {
    await db.batch([db.prepare("DELETE FROM suivi_vols WHERE pseudo = ?").bind(id), db.prepare("DELETE FROM suivi_revoir WHERE pseudo = ?").bind(id)]);
  } else if (action === "tout") {
    await db.batch([db.prepare("DELETE FROM suivi_vols"), db.prepare("DELETE FROM suivi_revoir"), db.prepare("DELETE FROM suivi_eleves"), db.prepare("DELETE FROM suivi_reglages WHERE cle = 'prenoms'")]);
  }
  return Response.redirect(new URL(new URL(request.url).pathname, request.url).toString(), 303);
}
