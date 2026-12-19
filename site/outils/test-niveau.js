/* Test rapide de niveau — commun aux jeux du site.
   Au début d'un jeu, quelques questions courtes (2 par niveau, du plus facile au plus difficile) :
   tant que l'enfant réussit les 2 questions d'un niveau, on passe au suivant ; dès qu'il en rate une,
   on s'arrête : c'est ce niveau-là qu'il travaillera. Le jeu est réglé tout seul sur ce niveau.
   Le résultat est gardé sur l'appareil, pour chaque jeu et chaque pilote de la tour de contrôle :
   la fois suivante, le niveau est remis directement (bouton « Refaire le test » pour recommencer).
   Rien n'est envoyé sur Internet. Aucune image, aucune animation lourde : quelques boutons.

   Dans un jeu (après tour-de-controle.js) :
     TDC_TEST({
       ou: "#reglages",                        // où mettre le bandeau « Test rapide » (au début de cet élément ;
                                               // ou avant: "sélecteur" : juste avant cet élément ; par défaut : avant le choix du niveau)
       niveaux: [ { nom: "Niveau 1 · …", q: function () { return { q: "3 + 3 = ?", choix: [6, 5, 8, 9], dire: "3 plus 3" }; } }, … ],
           // q() renvoie la question : q = texte affiché, choix = réponses (la 1re est la bonne, elles sont mélangées),
           // dire = texte lu à voix haute (facultatif), lire = true pour lire aussi chaque réponse en la touchant
       appliquer: function (i) { … }           // règle le jeu sur le niveau i (0 = le premier de la liste) ; sinon :
                                             // conseil: "sélecteur" du bouton de ce niveau (s'il lance le jeu) : il est seulement signalé,
                                             // clic: "sélecteur" (ou liste) des boutons du jeu à toucher pour ce niveau,
                                             // ou v: valeur du bouton radio name="niveau" (ou de la liste #niveau)
     });
*/
(function () {
  var CLE = "tdc-test-niveau";
  var jeu = (location.pathname.split("/").pop() || "").replace(/\.html$/, "");
  function qui() { try { return (window.TDC && TDC.pilote()) || "·"; } catch (e) { return "·"; } }
  function lire() { try { return JSON.parse(localStorage.getItem(CLE) || "{}") || {}; } catch (e) { return {}; } }
  function garder(i, nom) {
    var t = lire(), g = t[jeu] || (t[jeu] = {});
    g[qui()] = { i: i, nom: nom, d: Date.now() };
    try { localStorage.setItem(CLE, JSON.stringify(t)); } catch (e) {}
  }
  function resultat() { var g = lire()[jeu]; return g && g[qui()] || null; }
  function melanger(a) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), x = a[i]; a[i] = a[j]; a[j] = x; } return a; }
  function dire(t) {
    if (!t) return;
    try { speechSynthesis.cancel(); var u = new SpeechSynthesisUtterance(String(t)); u.lang = "fr-FR"; u.rate = .9; speechSynthesis.speak(u); } catch (e) {}
  }
  function el(tag, css, txt) { var e = document.createElement(tag); if (css) e.style.cssText = css; if (txt != null) e.textContent = txt; return e; }

  var BOUTON = "font:700 17px/1.2 system-ui,sans-serif;padding:10px 18px;border-radius:999px;border:0;cursor:pointer;margin:4px;";
  var BLEU = BOUTON + "background:#1e6fd9;color:#fff;", GRIS = BOUTON + "background:#e8edf3;color:#234;";

  window.TDC_TEST = function (cfg) {
    var N = cfg.niveaux || [], NB = cfg.nb || 2;
    if (!N.length) return;
    var bandeau = null, voile = null;

    /* où se placent le bandeau et le test : au début de cfg.ou, sinon juste avant le choix du niveau */
    function place() {
      var e = cfg.ou && document.querySelector(cfg.ou);
      if (e) return { p: e, avant: e.firstChild };
      e = cfg.avant && document.querySelector(cfg.avant);   // ou juste avant cet élément
      if (e) return { p: e.parentNode, avant: e };
      e = document.querySelector('.niveaux, #niveaux, #niveau');
      if (!e) { e = document.querySelector('input[name="niveau"]'); e = e && (e.closest("fieldset, .groupe, .bloc") || e.parentNode.parentNode); }
      if (e) { e = e.closest(".groupe, fieldset") || e; return { p: e.parentNode, avant: e }; }
      return null;
    }
    function appliquer(i) {
      try {
        if (cfg.appliquer) cfg.appliquer(i);
        else if (N[i].conseil) { // niveaux = boutons qui lancent le jeu : on signale seulement le bouton conseillé
          var v = document.querySelectorAll(".tdc-conseil"); for (var k = 0; k < v.length; k++) v[k].remove();
          var c = document.querySelector(N[i].conseil);
          if (c) { var t = el("span", "display:block;margin-top:4px;font:800 13px/1.2 system-ui,sans-serif;color:#1e6fd9;", "⚡ conseillé par le test"); t.className = "tdc-conseil"; c.appendChild(t); }
        }
        else if (N[i].clic) [].concat(N[i].clic).forEach(function (sel) { var e = document.querySelector(sel); if (e) e.click(); }); // les boutons du jeu
        else { // par défaut : bouton radio name="niveau" ou liste #niveau, valeur v du niveau
          var v = String(N[i].v), r = document.querySelector('input[name="niveau"][value="' + v + '"]'), s = document.getElementById("niveau");
          if (r) { r.checked = true; r.dispatchEvent(new Event("change", { bubbles: true })); }
          else if (s) { s.value = v; s.dispatchEvent(new Event("change", { bubbles: true })); }
        }
      } catch (e) {}
      majBandeau();
    }
    function majBandeau() {
      var lieu = place();
      if (!lieu) return;
      if (!bandeau) {
        bandeau = el("div", "display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:6px;margin:0 auto 12px;padding:8px 12px;" +
          "max-width:640px;border-radius:14px;background:rgba(255,255,255,.9);border:2px solid #1e6fd9;font:600 15px/1.3 system-ui,sans-serif;color:#123;");
        bandeau.className = "tdc-test-bandeau";
        lieu.p.insertBefore(bandeau, lieu.avant);
      }
      bandeau.textContent = "";
      var r = resultat();
      bandeau.appendChild(el("span", "", r ? "⚡ Niveau conseillé par le test rapide : " + r.nom : "⚡ Pas encore de test rapide pour trouver le bon niveau."));
      var b = el("button", BLEU + "font-size:15px;padding:7px 14px;", r ? "Refaire le test" : "Faire le test (1 min)");
      b.type = "button"; b.onclick = function () { ouvrir(); }; bandeau.appendChild(b);
    }

    function ouvrir(auto) {
      if (voile) return;
      var niv = 0, k = 0, bons = 0, total = 0;
      /* Le test s'affiche dans la page, en haut du jeu (pas en fenêtre fixe : dans le cadre d'un article,
         sur téléphone, une fenêtre fixe se place au milieu du cadre, hors de l'écran). */
      voile = el("div", "margin:0 auto 12px;max-width:560px;width:100%;scroll-margin-top:8px;");
      voile.className = "tdc-test";
      var boite = el("div", "background:#fff;border:3px solid #1e6fd9;border-radius:22px;padding:16px 12px;text-align:center;font:600 18px/1.35 system-ui,sans-serif;color:#123;box-shadow:0 6px 24px rgba(0,0,0,.18);");
      voile.appendChild(boite);
      var lieu = place() || { p: document.body, avant: document.body.firstChild };
      lieu.p.insertBefore(voile, bandeau && bandeau.parentNode === lieu.p ? bandeau : lieu.avant);
      if (bandeau) bandeau.style.display = "none";
      function voir() { try { voile.scrollIntoView({ block: "start" }); } catch (e) {} }

      function fermer() { try { speechSynthesis.cancel(); } catch (e) {} if (voile) voile.remove(); voile = null; if (bandeau) bandeau.style.display = "flex"; }
      function finir(i) {
        garder(i, N[i].nom); appliquer(i);
        boite.textContent = "";
        boite.appendChild(el("div", "font-size:44px;", "🎯"));
        boite.appendChild(el("p", "margin:6px 0 4px;", "Test terminé ! " + bons + " bonne" + (bons > 1 ? "s" : "") + " réponse" + (bons > 1 ? "s" : "") + " sur " + total + "."));
        boite.appendChild(el("p", "margin:0 0 14px;font-weight:800;color:#1e6fd9;", "Ton niveau : " + N[i].nom));
        boite.appendChild(el("p", "margin:0 0 12px;font-size:14px;font-weight:500;color:#456;", "Le jeu est réglé sur ce niveau. L'adulte peut toujours le changer."));
        var ok = el("button", BLEU, "C'est parti !"); ok.type = "button"; ok.onclick = fermer; boite.appendChild(ok);
        dire("Test terminé !");
      }
      function question() {
        var x; try { x = N[niv].q(k) || {}; } catch (e) { x = {}; }
        var bonne = String((x.choix || [""])[0]);
        boite.textContent = "";
        var haut = el("div", "display:flex;justify-content:space-between;align-items:center;font-size:13px;color:#567;margin-bottom:6px;");
        haut.appendChild(el("span", "", "⚡ Test rapide · question " + (total + 1)));
        var passer = el("button", GRIS + "font-size:13px;padding:5px 12px;margin:0;", "Passer le test"); passer.type = "button";
        passer.onclick = function () { fermer(); majBandeau(); };
        haut.appendChild(passer); boite.appendChild(haut);
        if (x.image) { var im = el("div", "margin:8px auto 0;max-width:220px;"); im.innerHTML = x.image; // image du jeu (img ou svg, déjà fournie par le jeu)
          var g = im.firstElementChild; if (g) { g.style.width = "100%"; g.style.height = "auto"; g.style.maxHeight = "170px"; g.style.objectFit = "contain"; g.style.borderRadius = "12px"; }
          boite.appendChild(im); }
        if (x.consigne) boite.appendChild(el("div", "font-size:17px;font-weight:700;color:#345;margin:8px 0 0;", x.consigne));
        var q = el("div", "font-size:min(" + (x.taille || 30) + "px,8vw);font-weight:800;margin:14px 0 16px;white-space:pre-line;", x.q || "");
        boite.appendChild(q);
        if (x.cache) setTimeout(function () { if (q.isConnected) { q.style.visibility = "hidden"; } }, x.cache);
        if (x.dire) {
          var ec = el("button", GRIS + "font-size:15px;", "🔊 Écouter"); ec.type = "button"; ec.onclick = function () { dire(x.dire); };
          boite.appendChild(ec); boite.appendChild(el("br")); dire(x.dire);
        }
        var zone = el("div", "display:flex;flex-wrap:wrap;justify-content:center;gap:4px;margin-top:6px;");
        var longs = (x.choix || []).some(function (c) { return String(c).length > 14; }); // phrases : une réponse par ligne
        melanger((x.choix || []).map(String)).forEach(function (c) {
          var b = el("button", GRIS + "font-size:min(" + (x.tailleChoix || 24) + "px,7vw);min-width:72px;padding:10px 14px;border:3px solid #c9d4e0;" + (longs ? "width:100%;border-radius:16px;" : ""), c);
          b.type = "button";
          b.onclick = function () { repondre(c === bonne, b); };
          zone.appendChild(b);
        });
        boite.appendChild(zone);
        var sais = el("button", GRIS + "font-size:14px;margin-top:12px;background:none;color:#567;text-decoration:underline;", "Je ne sais pas"); sais.type = "button";
        sais.onclick = function () { repondre(false, null); };
        boite.appendChild(sais);
        function repondre(juste, b) {
          var tous = boite.querySelectorAll("button"); for (var i = 0; i < tous.length; i++) tous[i].disabled = true;
          if (b) { b.style.background = juste ? "#2e9d57" : "#e2574c"; b.style.color = "#fff"; b.style.borderColor = "transparent"; }
          total++; if (juste) bons++;
          setTimeout(function () {
            if (!juste) return finir(niv);              // une erreur : c'est ce niveau qu'il faut travailler
            if (++k < NB) return question();
            if (niv + 1 >= N.length) return finir(niv);  // tout réussi : le niveau le plus haut
            niv++; k = 0; question();
          }, 550);
        }
      }
      question(); if (auto !== true) voir(); // ouvert par le bouton : on le montre (à l'ouverture, la page ne saute pas)
    }

    function demarrer() {
      var r = resultat();
      if (r && r.i < N.length) appliquer(r.i); else { majBandeau(); if (cfg.auto !== false) ouvrir(true); }
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", demarrer); else setTimeout(demarrer, 0);
  };
  /* Outils pour écrire les questions */
  TDC_TEST.hasard = function (a, b) { return a + Math.floor(Math.random() * (b - a + 1)); };
  TDC_TEST.un = function (l) { return l[Math.floor(Math.random() * l.length)]; };
  // la bonne réponse (nombre) + 3 nombres proches, sans doublon ni nombre négatif
  TDC_TEST.nombres = function (b, ecarts) {
    var r = [b], e = melanger(ecarts || [1, -1, 2, -2, 10, -10]);
    for (var i = 0; i < e.length && r.length < 4; i++) { var v = b + e[i]; if (v >= 0 && r.indexOf(v) < 0) r.push(v); }
    for (var j = 3; r.length < 4; j++) if (r.indexOf(b + j) < 0) r.push(b + j);
    return r;
  };
  // k mots pièges : une lettre de m remplacée par une lettre qui lui ressemble (sim = { b: "dpq", … })
  TDC_TEST.pieges = function (m, sim, k) {
    var r = [], pos = melanger(m.split("").map(function (c, i) { return i; }));
    for (var t = 0; t < 40 && r.length < (k || 3); t++) {
      var i = pos[t % pos.length], l = sim[m.charAt(i)]; if (!l) continue;
      var v = m.slice(0, i) + l.charAt(Math.floor(Math.random() * l.length)) + m.slice(i + 1);
      if (v !== m && r.indexOf(v) < 0) r.push(v);
    }
    return r;
  };
  // la bonne réponse + 3 réponses de la liste qui lui ressemblent le plus (pièges proches)
  TDC_TEST.proches = function (b, liste) {
    function d(a, c) { // distance d'édition (mots courts)
      var m = [], i, j; for (i = 0; i <= a.length; i++) { m[i] = [i]; for (j = 1; j <= c.length; j++) m[i][j] = i ? Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === c[j - 1] ? 0 : 1)) : j; }
      return m[a.length][c.length];
    }
    var l = melanger(liste.filter(function (x, i) { return x !== b && liste.indexOf(x) === i; }));
    l.sort(function (x, y) { return d(b, x) - d(b, y); });
    return [b].concat(l.slice(0, 3));
  };
  /* 3 « faux mots » qui ressemblent à m, comme les erreurs de lecture d'un enfant :
     son complexe confondu (ou → on, an → na…), lettre en miroir (b/d/p/q), deux lettres inversées, lettre oubliée. */
  var SONS = [["eau", "oau", "au", "ea"], ["ou", "on", "uo", "o"], ["on", "ou", "an", "no"], ["an", "on", "na", "en"], ["en", "an", "ne", "in"],
    ["in", "ni", "an", "un"], ["oi", "io", "o", "ou"], ["ai", "ia", "a", "ei"], ["ei", "ie", "ai", "e"], ["au", "ua", "ou", "a"], ["eu", "ue", "ou", "u"],
    ["ch", "c", "sh", "j"], ["gn", "ng", "n", "ni"], ["ill", "il", "li", "ll"], ["qu", "q", "uq", "g"], ["ph", "p", "f", "hp"]];
  var MIROIR = { b: "d", d: "b", p: "q", q: "p", m: "n", n: "u", u: "n", f: "t", t: "f" };
  TDC_TEST.fauxMots = function (m, k) {
    var c = [], i;
    SONS.forEach(function (g) { var j = m.indexOf(g[0]); if (j >= 0) for (var x = 1; x < g.length; x++) c.push(m.slice(0, j) + g[x] + m.slice(j + g[0].length)); });
    for (i = 0; i < m.length; i++) {
      if (MIROIR[m[i]]) c.push(m.slice(0, i) + MIROIR[m[i]] + m.slice(i + 1));
      if (i < m.length - 1 && m[i] !== m[i + 1] && m[i] !== " " && m[i + 1] !== " ") c.push(m.slice(0, i) + m[i + 1] + m[i] + m.slice(i + 2));
      if (m.length > 3 && m[i] !== " ") c.push(m.slice(0, i) + m.slice(i + 1));
    }
    var r = []; melanger(c).forEach(function (x) { if (r.length < (k || 3) && x !== m && x.trim() && r.indexOf(x) < 0) r.push(x); });
    return r;
  };
  // la bonne réponse + 3 autres tirées dans une liste
  TDC_TEST.parmi = function (b, liste) {
    var r = [b]; melanger(liste).forEach(function (x) { if (r.length < 4 && r.indexOf(x) < 0) r.push(x); });
    return r;
  };
})();
