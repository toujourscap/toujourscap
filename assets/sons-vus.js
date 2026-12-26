/* « Les sons déjà vus » — réglage commun aux jeux de syllabes (Le petit train des sons, jeu de combinatoire…).
   L'adulte touche chaque son : pas encore vu → déjà vu → à travailler aujourd'hui → pas encore vu.
   La liste est gardée dans ce navigateur, une par enfant de « Qui joue ? » (ou une pour l'appareil), et sert à tous ces jeux.
   Rien n'est envoyé sur Internet.
   Dans un jeu (après tour-de-controle.js) :
     SonsVus.monter(element, function () { … })   dessine le réglage ; la fonction est appelée à chaque changement (et si l'enfant change)
     SonsVus.vus()     → ["a", "ch", …] sons déjà vus, ceux du jour compris
     SonsVus.neufs()   → sons à travailler aujourd'hui
     SonsVus.relire()  → relit la liste gardée
     SonsVus.direSon("ch") → fait entendre le son (enregistrement du studio, sinon voix de l'ordinateur) ; SonsVus.taire()
     SonsVus.test({ avant: element, niveaux: [{ nom: "Syllabes", q: function () { return { t: "cha", dire: "cha", pieges: ["sa", "cho"] }; } }, …],
                    appliquer: function (i) { … } })
       phase test au départ : 1. les sons connus (une seule fois par enfant, pour tous ces jeux) → remplit la liste ;
       2. les niveaux du jeu, 2 questions par niveau, arrêt à la première erreur → appliquer(numéro du niveau à travailler).
       ecrit: true → jeu d'écriture : les questions des niveaux sont des dictées (l'enfant écrit sur l'ardoise, ou choisit seul la bonne écriture).
       q(0) et q(1) donnent les 2 questions ; null si rien n'est possible avec les sons connus (question passée, sans erreur). Le bandeau « Refaire le test » se place devant « avant ». */
(function () {
  if (window.SonsVus) return;
  var RANGS = [
    ["Voyelles", "a i o u é e è ê y"],
    ["Consonnes", "l m r s f v n j z p t b d c g k ç"],
    ["Sons écrits avec plusieurs lettres", "ch ou on om an am en em in im ain ein un oi oin ien ai ei au eau eu er ill gn qu gu ph"]
  ];
  var LISTE = RANGS.map(function (r) { return r[1]; }).join(" ").split(" ");
  var DEPARTS = [
    ["Premiers sons", "a i o u é l m r s f ch ou"],
    ["Lettres simples", "a i o u é e è l m r s f v n j p t b d c g z ch ou"],
    ["+ on, an, in, oi, au, eu", "a i o u é e è ê l m r s f v n j p t b d c g z k ch ou on an en in oi au eau eu ai qu"],
    ["Tous", LISTE.join(" ")],
    ["Aucun", ""]
  ];
  // son entendu (enregistrement « son-… » du studio), puis ce que dit la voix de l'ordinateur sans enregistrement
  var SONS = {"a":["a","a"], "i":["i","i"], "o":["o","o"], "u":["u","u"], "é":["e","é"], "e":["eu","eu"], "è":["ai","è"], "ê":["ai","è"], "l":["l","le son de lune"], "m":["m","le son de maman"], "r":["r","le son de rat"], "s":["s","le son de serpent"], "f":["f","le son de fusée"], "v":["v","le son de vélo"], "n":["n","le son de nez"], "j":["j","le son de jupe"], "z":["z","le son de zèbre"], "p":["p","le son de papa"], "t":["t","le son de tomate"], "b":["b","le son de bébé"], "d":["d","le son de dodo"], "c":["k","le son de koala"], "g":["g","le son de gâteau"], "k":["k","le son de koala"], "ç":["s","le son de serpent"], "ch":["ch","le son de chat"], "ou":["ou","ou"], "on":["on","on"], "an":["an","en"], "en":["an","en"], "in":["in","hein"], "ain":["in","hein"], "un":["un","un"], "oi":["oi","oua"], "ai":["ai","è"], "ei":["ai","è"], "au":["o","o"], "eau":["o","o"], "eu":["eu","eu"], "gn":["gn","le son de montagne"], "qu":["k","le son de koala"], "gu":["g","le son de gâteau"], "ph":["f","le son de fusée"], "y":["i","i"], "om":["on","on"], "am":["an","en"], "em":["an","en"], "im":["in","hein"], "ein":["in","hein"], "er":["e","é"], "oin":["oin","ouin"], "ien":["ien","yin"], "ill":["ill","ille"]};
  var VOYELLES = "a i o u é e è ê ou on an en in ain un oi ai ei au eau eu y om am em im ein er oin ien".split(" ");
  var ETAT = ["pas encore vu", "déjà vu", "à travailler aujourd'hui"], CLE = "tdc-sons-vus";
  var CSS = ".sv-leg{display:flex;flex-wrap:wrap;gap:6px 18px;align-items:center;font-size:.93rem;margin-bottom:8px}" +
    ".sv-leg div{display:flex;align-items:center;gap:7px}.sv-info{font-size:.9rem;margin:8px 0;line-height:1.35}" +
    ".sv-t{font-size:.95rem;font-weight:700;margin:10px 0 5px}.sv-rang{display:flex;flex-wrap:wrap;gap:8px 7px;align-items:center}" +
    ".sv-dep{font:inherit;font-weight:700;border:0;border-radius:12px;padding:9px 14px;background:#ebe5d6;color:#25323b;cursor:pointer}" +
    ".sv-g{font:inherit;font-weight:700;font-size:1.3rem;line-height:1;min-width:46px;height:48px;padding:0 9px;border-radius:12px;border:3px dashed #aaa38f;background:#fff;color:#66625a;cursor:pointer;position:relative}" +
    ".sv-g.vu{border:3px solid #1f6fb8;background:#dcecfa;color:#25323b}.sv-g.neuf{border:3px solid #c98a00;background:#ffc52e;color:#25323b}" +
    ".sv-g.neuf::after{content:'★';position:absolute;top:-10px;right:-6px;font-size:1.05rem;color:#a86f00;text-shadow:0 0 3px #fff,0 0 3px #fff}" +
    "span.sv-g{display:inline-flex;align-items:center;justify-content:center;cursor:default;height:36px;min-width:38px;font-size:1.05rem}" +
    ".sv-g:focus-visible,.sv-dep:focus-visible{outline:3px solid #111;outline-offset:2px}";
  var vu = {}, zone = null, change = null, dernier;

  function pilote() { try { return (window.TDC && TDC.pilote()) || ""; } catch (e) { return ""; } }
  function cle() { return pilote() ? CLE + "-p-" + pilote() : CLE; }
  function lire(k) { try { var o = JSON.parse(localStorage.getItem(k)); return o && typeof o === "object" && !Array.isArray(o) ? o : null; } catch (e) { return null; } }
  function prends(texte) { var o = {}; texte.split(" ").forEach(function (x) { if (x) o[x] = 1; }); return o; }
  function relire() { dernier = pilote(); vu = lire(cle()) || lire(CLE) || prends(DEPARTS[0][1]); }
  function garder() { try { localStorage.setItem(cle(), JSON.stringify(vu)); } catch (e) {} }
  function filtre(f) { return LISTE.filter(function (x) { return f(vu[x]); }); }

  function peindre() {
    if (!zone) return;
    zone.querySelectorAll("[data-g]").forEach(function (b) {
      var e = vu[b.dataset.g] || 0;
      b.className = "sv-g" + (e === 1 ? " vu" : e === 2 ? " neuf" : "");
      b.setAttribute("aria-label", b.dataset.g + " : " + ETAT[e]);
    });
    zone.querySelector(".sv-qui").textContent = pilote() ? "Cette liste est gardée pour " + pilote() + " sur cet appareil."
      : "Cette liste est gardée sur cet appareil. Si un enfant est choisi dans « Qui joue ? », il a sa propre liste.";
  }
  function monter(el, f) {
    zone = el; change = f || null;
    var st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
    el.innerHTML = '<div class="sv-leg"><div><span class="sv-g">a</span> pas encore vu</div><div><span class="sv-g vu">a</span> déjà vu</div>' +
      '<div><span class="sv-g neuf">a</span> à travailler aujourd\'hui (revient plus souvent)</div></div>' +
      '<p class="sv-info">Toucher un son pour changer sa couleur. Le jeu n\'utilise que les sons bleus et jaunes.</p>' +
      '<div class="sv-rang"><span>Départ rapide :</span>' + DEPARTS.map(function (d, i) { return '<button type="button" class="sv-dep" data-dep="' + i + '">' + d[0] + "</button>"; }).join("") + "</div>" +
      RANGS.map(function (r) { return '<div class="sv-t">' + r[0] + '</div><div class="sv-rang">' + r[1].split(" ").map(function (x) { return '<button type="button" class="sv-g" data-g="' + x + '">' + x + "</button>"; }).join("") + "</div>"; }).join("") +
      '<p class="sv-info sv-qui"></p>';
    el.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      if (b.dataset.g) { var g = b.dataset.g, n = ((vu[g] || 0) + 1) % 3; if (n) vu[g] = n; else delete vu[g]; }
      else if (b.dataset.dep) {
        var l = prends(DEPARTS[b.dataset.dep][1]);
        LISTE.forEach(function (x) { if (!l[x]) delete vu[x]; else if (!vu[x]) vu[x] = 1; });
      } else return;
      garder(); peindre(); if (change) change();
    });
    peindre();
  }
  /* ---------- Faire entendre un son ---------- */
  var lecteur = null;
  function taire() { try { speechSynthesis.cancel(); } catch (e) {} if (lecteur) { lecteur.pause(); lecteur = null; } }
  function dire(texte) {   // la promesse se termine à la fin (ou après 4 s si le navigateur ne prévient pas)
    return new Promise(function (ok) {
      if (!("speechSynthesis" in window)) return ok();
      var u = new SpeechSynthesisUtterance(texte); u.lang = "fr-FR"; u.rate = .8; u.onend = u.onerror = function () { ok(); };
      setTimeout(ok, 4000); speechSynthesis.speak(u);
    });
  }
  function direSon(x) {
    var k = "son-" + SONS[x][0], m = window.VoixSite && VoixSite.manifeste;
    if (!m || !m[k]) return dire(SONS[x][1]);
    return new Promise(function (ok) {
      var a = lecteur = new Audio("/api/voix/" + k + "?v=" + m[k]), secours = function () { dire(SONS[x][1]).then(ok); };
      a.onended = ok; a.onerror = secours; setTimeout(ok, 4000);
      var p = a.play(); if (p && p.catch) p.catch(secours);
    });
  }

  /* ---------- Phase test au départ ---------- */
  var GROUPES = ["a i o u é", "l m r s f ch ou", "v n j p t b d", "e è ê c g z k", "on an in oi au eau eu", "en ai un ain ei qu gn ph gu ç", "om am em im ein oin ien er ill y"]
    .map(function (g) { return g.split(" "); });
  var CLET = "tdc-test-sons", JEU = (location.pathname.split("/").pop() || "jeu").replace(/\.html$/, "");
  var cfg = null, bandeau = null, boite = null;
  // pendant le test, les réglages placés en dessous sont cachés
  var CSST = ".sv-test:not(.sv-fini)~*{display:none!important}" +
    ".sv-test,.sv-bandeau{max-width:880px;margin:10px auto;background:#fffaf0;color:#25323b;border:3px solid #15181c;border-radius:14px;padding:12px 16px;text-align:center}" +
    ".sv-bandeau{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;justify-content:center;font-weight:700;padding:8px 14px}" +
    ".sv-eleve{display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center;justify-content:center;font-weight:700;font-size:1.1rem}.sv-eleve .sv-b{padding:7px 14px;min-height:40px}.sv-bandeau .sv-eleve{flex-basis:100%}.sv-test .sv-eleve{border-bottom:2px solid #ddd5c2;padding-bottom:8px}" +
    ".sv-test h2{font-size:1.3rem;margin:4px 0 8px}.sv-test p{margin:6px auto 12px;max-width:640px;line-height:1.4}" +
    ".sv-l{display:flex;flex-wrap:wrap;gap:12px;justify-content:center;margin:14px 0}" +
    ".sv-c{font:inherit;font-weight:700;font-size:2.1rem;line-height:1;min-width:78px;min-height:74px;padding:6px 14px;border-radius:14px;border:4px solid #1f6fb8;background:#fff;color:#25323b;cursor:pointer}" +
    ".sv-c.non{border:4px dashed #b3471f;background:#fbe3d9;text-decoration:line-through}.sv-c.juste{background:#cdf3d8;border-color:#1f9a50}" +
    ".sv-c:disabled{cursor:default}.sv-b{font:inherit;font-weight:700;font-size:1.05rem;border:0;border-radius:12px;padding:12px 20px;min-height:46px;cursor:pointer;background:#1f6fb8;color:#fff}" +
    ".sv-b.gris{background:#ebe5d6;color:#25323b;font-size:.98rem}.sv-b.stop{background:#fff;color:#b3261e;border:3px solid #b3261e;font-size:.98rem}.sv-b.vert{background:#1f8747}.sv-b.orange{background:#c04a22}.sv-mot{font-size:clamp(3rem,13vw,5rem);font-weight:700;line-height:1.2}" +
    ".sv-c:focus-visible,.sv-b:focus-visible{outline:3px solid #111;outline-offset:2px}";
  function melanger(t) { t = t.slice(); for (var i = t.length - 1; i > 0; i--) { var j = Math.random() * (i + 1) | 0, x = t[i]; t[i] = t[j]; t[j] = x; } return t; }
  function tests() { return lire(CLET) || {}; }
  function fait() { return tests()[pilote() || "·"] || null; }
  function noter(f) { var t = tests(), q = pilote() || "·"; f(t[q] || (t[q] = { j: {} })); try { localStorage.setItem(CLET, JSON.stringify(t)); } catch (e) {} }
  function el(tag, cl, txt) { var e = document.createElement(tag); if (cl) e.className = cl; if (txt != null) e.textContent = txt; return e; }
  function bouton(txt, cl, f) { var b = el("button", "sv-b " + (cl || ""), txt); b.type = "button"; b.onclick = f; return b; }
  function ligne(l) { var d = el("div", "sv-l"); l.forEach(function (x) { d.appendChild(x); }); return d; }

  // « Élève : Léa — Changer d'élève » : ouvre la fenêtre « Qui joue ? » du site
  function eleve() {
    var d = el("div", "sv-eleve"); d.appendChild(el("span", "", pilote() ? "👤 Élève : " + pilote() : "👤 Aucun prénom choisi"));
    if (window.TDC && TDC.quiJoue) d.appendChild(bouton(pilote() ? "Changer d'élève" : "Choisir un prénom", "gris", function () { taire(); TDC.quiJoue(); }));
    return d;
  }
  function majBandeau() {
    if (!bandeau) { bandeau = el("div", "sv-bandeau"); cfg.avant.parentNode.insertBefore(bandeau, cfg.avant); }
    var f = fait(), n = f && f.j[JEU];
    bandeau.hidden = !!boite; bandeau.style.display = boite ? "none" : "";
    bandeau.textContent = "";
    bandeau.appendChild(eleve());
    bandeau.appendChild(el("span", "", f && f.d ? "Test fait le " + new Date(f.d).toLocaleDateString("fr-FR") + (n != null && cfg.niveaux[n] ? " · niveau conseillé : " + cfg.niveaux[n].nom : "") : "Un test rapide peut régler le jeu pour l'enfant."));
    bandeau.appendChild(bouton(f && f.d ? "Refaire le test" : "Faire le test (2 min)", "", function () { ouvrir(false); }));
  }
  function fermer() { taire(); if (boite) boite.remove(); boite = null; majBandeau(); }
  // arret : on peut quitter le test à tout moment ; les réglages restent comme ils étaient et le test pourra être refait
  function arreterTest() { passes[pilote()] = 1; fermer(); }
  function ecran(titre, texte, arret) { boite.textContent = ""; var e = eleve(); if (arret) e.appendChild(bouton("■ Arrêter le test", "stop", arreterTest)); boite.appendChild(e); boite.appendChild(el("h2", "", titre)); if (texte) boite.appendChild(el("p", "", texte)); }
  // sonsFaits : les sons ont déjà été testés dans un autre jeu, il reste seulement les niveaux de celui-ci
  function ouvrir(sonsFaits) {
    if (!boite) { boite = el("div", "sv-test"); cfg.avant.parentNode.insertBefore(boite, cfg.avant); }
    majBandeau();
    ecran(sonsFaits ? "Un tout petit test avant de jouer" : "Un petit test avant de jouer",
      sonsFaits ? "Les sons connus sont déjà réglés. " + (cfg.ecrit ? "Quelques mots à écrire" : "Quelques lectures") + " suffisent pour choisir le bon niveau de ce jeu." : "Il repère les sons que l'enfant connaît et règle le jeu. On s'arrête dès que cela devient difficile.");
    var go = function (seul) { return function () { sonsFaits ? niveau(seul, 0, 0) : groupe(seul, 0, [], []); }; };
    boite.appendChild(ligne([bouton("👂 Avec un adulte", "", go(false)), bouton("🎧 L'enfant tout seul", "", go(true)), bouton("Passer le test", "gris", arreterTest)]));
  }
  var passes = {};

  /* 1. Les sons, par groupes de plus en plus difficiles ; on s'arrête quand la moitié d'un groupe est ratée. */
  function groupe(seul, n, sus, rates) {
    if (n >= GROUPES.length) return finSons(seul, sus, rates);
    var l = melanger(GROUPES[n]);
    var apres = function (non) {
      sus = sus.concat(l.filter(function (x) { return non.indexOf(x) < 0; })); rates = rates.concat(non);
      if (non.length * 2 >= l.length) finSons(seul, sus, rates); else groupe(seul, n + 1, sus, rates);
    };
    var titre = "Les sons · étape " + (n + 1) + " sur " + GROUPES.length;
    if (!seul) {
      ecran(titre, "L'enfant dit le bruit de chaque étiquette (pas le nom de la lettre). L'adulte touche celles qu'il ne sait pas lire.", true);
      var non = [];
      boite.appendChild(ligne(l.map(function (x) {
        var b = el("button", "sv-c", x); b.type = "button"; b.setAttribute("aria-pressed", "false"); b.setAttribute("aria-label", x + " : pas su");
        b.onclick = function () { var k = non.indexOf(x); if (k < 0) non.push(x); else non.splice(k, 1); b.classList.toggle("non", k < 0); b.setAttribute("aria-pressed", k < 0); };
        return b;
      })));
      boite.appendChild(ligne([bouton("Continuer ➜", "vert", function () { apres(non); }), bouton("Rien n'est su", "gris", function () { rates = rates.concat(l); finSons(seul, sus, rates); })]));
      return;
    }
    var pasSu = [];
    (function suivant(k) {
      if (k >= l.length || pasSu.length * 2 >= l.length) { l.slice(k).forEach(function (x) { pasSu.push(x); }); return apres(pasSu); }
      var x = l[k];
      // pièges : d'autres écritures qui ne font pas le même son, prises d'abord dans les groupes déjà vus
      var autres = melanger(GROUPES.slice(0, n + 1).reduce(function (a, g) { return a.concat(g); }, []).filter(function (y) { return SONS[y][0] !== SONS[x][0]; })).slice(0, 3);
      choisir(titre, "Écoute le son, puis touche les lettres qui font ce son.", x, autres, function () { taire(); direSon(x); }, function (ok) { if (!ok) pasSu.push(x); suivant(k + 1); });
    })(0);
  }
  // Une question pour l'enfant seul : écouter, puis toucher la bonne écriture
  function choisir(titre, texte, bon, autres, ecouter, suite) {
    ecran(titre, texte, true);
    boite.appendChild(ligne([bouton("🔊 Écouter encore", "", ecouter)]));
    var fini = false, l = melanger([bon].concat(autres)).map(function (y) {
      var b = el("button", "sv-c", y); b.type = "button";
      b.onclick = function () { repondre(y === bon, b); };
      return b;
    });
    function repondre(ok, b) {
      if (fini) return; fini = true;
      l.forEach(function (x) { x.disabled = true; }); if (b) b.classList.add("juste");   // on montre seulement le choix fait : pendant le test, on ne corrige pas
      setTimeout(function () { if (boite) suite(ok); }, 450);
    }
    boite.appendChild(ligne(l));
    boite.appendChild(ligne([bouton("Je ne sais pas", "gris", function () { repondre(false); })]));
    ecouter();
  }
  function finSons(seul, sus, rates) {
    var anciens = vu, neuf = {};
    for (var x in anciens) if (LISTE.indexOf(x) < 0) neuf[x] = anciens[x];   // sons d'un autre jeu : conservés
    sus.forEach(function (g) { neuf[g] = 1; });
    // Pas assez de sons pour faire une syllabe : on commence par quelques sons, marqués « à travailler aujourd'hui »
    var voy = sus.some(function (g) { return VOYELLES.indexOf(g) >= 0; }), con = sus.some(function (g) { return VOYELLES.indexOf(g) < 0; });
    if (!voy) ["a", "i", "o"].forEach(function (g) { neuf[g] = 2; });
    if (!con) ["l", "m", "r"].forEach(function (g) { neuf[g] = 2; });
    vu = neuf; garder(); peindre(); if (change) change();
    noter(function (t) { t.d = Date.now(); t.r = rates; t.j = {}; });
    niveau(seul, 0, 0);
  }

  /* 2. Les niveaux du jeu : 2 lectures par niveau, arrêt à la première erreur. */
  var dernierNiveau = 0;   // le plus haut niveau où une question a été posée
  function niveau(seul, n, k) {
    if (n >= cfg.niveaux.length) return finir(dernierNiveau);
    if (!n && !k) dernierNiveau = 0;
    var N = cfg.niveaux[n], q = N.q(k);
    if (!q) return k < 1 ? niveau(seul, n, k + 1) : niveau(seul, n + 1, 0);   // rien de possible avec ces sons : question suivante
    dernierNiveau = n;
    var apres = function (ok) { if (!ok) return finir(n); if (k < 1) return niveau(seul, n, k + 1); niveau(seul, n + 1, 0); };
    if (seul) return choisir((cfg.ecrit ? "Écrire · " : "Lire · ") + N.nom, cfg.ecrit ? "Écoute, puis touche ce qui est bien écrit." : "Écoute, puis touche ce que tu as entendu.", q.t, q.pieges || [], function () { taire(); dire(q.dire || q.t); }, apres);
    if (cfg.ecrit) return dictee(N, q, apres);
    ecran("Lire · " + N.nom, "L'enfant lit à voix haute.", true);
    boite.appendChild(el("div", "sv-mot", q.t));
    boite.appendChild(ligne([bouton("✓ Bien lu", "vert", function () { apres(true); }), bouton("✗ Pas encore", "orange", function () { apres(false); })]));
  }
  // Jeu d'écriture, avec un adulte : dicter, laisser écrire sur l'ardoise, puis montrer le modèle pour vérifier
  function dictee(N, q, apres) {
    var ecouter = function () { taire(); dire(q.dire || q.t); };
    ecran("Écrire · " + N.nom, "L'enfant écoute et écrit sur l'ardoise. Ensuite, l'adulte montre le modèle.", true);
    var mot = el("div", "sv-mot", q.t); mot.hidden = true; if (q.t.length > 12) mot.style.fontSize = "clamp(1.6rem,6vw,3rem)";
    var juge = ligne([bouton("✓ Bien écrit", "vert", function () { taire(); apres(true); }), bouton("✗ Pas encore", "orange", function () { taire(); apres(false); })]); juge.style.display = "none";
    var voir = bouton("Voir le modèle", "gris", function () { mot.hidden = false; juge.style.display = ""; voir.style.display = "none"; });
    boite.appendChild(ligne([bouton("🔊 Écouter", "", ecouter), voir])); boite.appendChild(mot); boite.appendChild(juge); ecouter();
  }
  function finir(i) {
    noter(function (t) { t.j[JEU] = i; });
    cfg.appliquer(i); regle();
    var r = (fait() || {}).r || [], n = filtre(function (e) { return e === 1; }).length, neufs = filtre(function (e) { return e === 2; });
    boite.classList.add("sv-fini");
    ecran("Le jeu est réglé !", (n ? n + (n > 1 ? " sons connus. " : " son connu. ") : "") + "Niveau pour commencer : " + cfg.niveaux[i].nom + ".");
    if (neufs.length) boite.appendChild(el("p", "", "Il faut encore quelques sons pour faire des syllabes. Le jeu commence avec : " + neufs.join(", ") + "."));
    else if (r.length) boite.appendChild(el("p", "", "Sons à apprendre ensuite : " + r.join(", ") + "."));
    boite.appendChild(el("p", "", "L'adulte peut tout changer dans les réglages juste en dessous."));
    boite.appendChild(ligne([bouton("C'est parti !", "vert", fermer)]));
  }
  function dernierRegle() { return (lire(CLET + "-der") || {})[JEU]; }
  function regle() { var o = lire(CLET + "-der") || {}; o[JEU] = pilote() || "·"; try { localStorage.setItem(CLET + "-der", JSON.stringify(o)); } catch (e) {} }
  // Au lancement et quand l'enfant change : le niveau trouvé est remis, sinon le test s'ouvre (sauf si l'adulte l'a passé).
  function lancerTest() {
    if (boite) { taire(); boite.remove(); boite = null; }
    var f = fait(), n = f && f.j[JEU];
    // remis seulement quand l'enfant change : un réglage fait ensuite par l'adulte n'est pas effacé
    if (n != null && cfg.niveaux[n]) { if (dernierRegle() !== (pilote() || "·")) { cfg.appliquer(n); regle(); } }
    else if (!passes[pilote()]) return ouvrir(!!(f && f.d));
    majBandeau();
  }
  function test(c) {
    cfg = c;
    var st = document.createElement("style"); st.textContent = CSST; document.head.appendChild(st);
    lancerTest();
  }

  // Un autre enfant est choisi dans « Qui joue ? » : on prend sa liste.
  function verifier() { if (pilote() !== dernier) { relire(); peindre(); if (change) change(); if (cfg) lancerTest(); } }
  document.addEventListener("click", function () { setTimeout(verifier, 50); setTimeout(verifier, 700); }, true);   // true : la fenêtre « Qui joue ? » arrête les clics avant le document
  document.addEventListener("submit", function () { setTimeout(verifier, 50); }, true);
  addEventListener("storage", verifier);

  relire();
  window.SonsVus = { LISTE: LISTE, RANGS: RANGS, DEPARTS: DEPARTS, SONS: SONS, VOYELLES: VOYELLES, monter: monter, test: test, direSon: direSon, taire: taire, relire: function () { relire(); peindre(); },
    vus: function () { return filtre(function (e) { return e === 1 || e === 2; }); }, neufs: function () { return filtre(function (e) { return e === 2; }); } };
})();
