/* Carnet de vol de « La tour de contrôle » — commun à tous les jeux du site.
   L'élève donne son prénom dans la tour de contrôle (/outils/la-tour-de-controle.html) ;
   ensuite chaque jeu note ses résultats ici, dans le navigateur (localStorage).
   Pilote ordinaire (prénom) : rien n'est envoyé sur Internet, les résultats restent sur cet appareil.
   Pilote « de ma classe » (pseudo d'animal choisi avec le code de classe) : le résultat est aussi envoyé
   à /api/suivi, sans aucun prénom, pour la page privée « Mes élèves » de l'enseignant.

   Dans un jeu :  TDC.note({ s: 8, n: 10, d: "8 mots lus du premier coup", g: true, cle: "..." })
     s = score, n = sur combien, d = phrase de bilan, g = gagné (true/false), niv = niveau (sinon lu dans #niveau),
     cle = même clé qu'un résultat déjà noté pendant cette partie → il est remplacé (bilan recalculé). */
(function () {
  var CLE = "tdc-carnet", MAX = 400;
  var jeu = (location.pathname.split("/").pop() || "").replace(/\.html$/, "");
  var ses = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  var debut = Date.now(), dernier = Date.now(), noteFaite = false, seanceFaite = false;

  function lire() { try { var c = JSON.parse(localStorage.getItem(CLE) || "null"); if (c && c.pilotes) return c; } catch (e) {} return { actif: "", pilotes: {} }; }
  function ecrire(c) { try { localStorage.setItem(CLE, JSON.stringify(c)); return true; } catch (e) { return false; } }
  function propre(p) { p = String(p || "").replace(/[<>"&]/g, "").replace(/\s+/g, " ").trim().slice(0, 20); return p ? p.charAt(0).toUpperCase() + p.slice(1) : ""; }
  /* Même élève : « Léa », « léa », « LÉA », « Lea » ; « Léa M » et « Léa B » restent deux élèves. */
  function cleNom(s) { return String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[.\-'’_\s]+/g, " ").trim(); }
  function connu(n, c) { return Object.keys((c || lire()).pilotes).filter(function (p) { return cleNom(p) === cleNom(n); })[0] || ""; }
  /* Doublons déjà présents sur l'appareil (« Léa » et « LÉA ») : tout est regroupé sous le prénom qui a le plus joué.
     Ne fait rien s'il n'y en a pas. Les élèves reliés à une classe (animaux) ne sont jamais regroupés. */
  function regrouper() {
    var c = lire(), vus = {}, change = false;
    Object.keys(c.pilotes).forEach(function (n) {
      var k = cleNom(n), a = vus[k];
      if (!k || c.pilotes[n].classe) return;
      if (!a) { vus[k] = n; return; }
      var nb = function (p) { return (c.pilotes[p].vols || []).length; };
      var garde = nb(n) > nb(a) ? n : a, parti = garde === n ? a : n, G = c.pilotes[garde], X = c.pilotes[parti];
      G.vols = (G.vols || []).concat(X.vols || []).sort(function (x, y) { return x.t - y.t; });
      G.depuis = Math.min(G.depuis || Date.now(), X.depuis || Date.now());
      delete c.pilotes[parti];
      if (c.actif === parti) c.actif = garde;
      vus[k] = garde; change = true;
      suivre(garde, parti);
    });
    if (change) ecrire(c);
  }
  // Ce que les jeux gardent par prénom, à côté du carnet de vol
  function suivre(garde, parti) {
    function modifier(cle, f) { try { var t = JSON.parse(localStorage.getItem(cle) || "null"); if (t && typeof t === "object") { f(t); localStorage.setItem(cle, JSON.stringify(t)); } } catch (e) {} }
    function recent(g) { if (g && g[parti]) { if (!g[garde] || (g[parti].d || 0) > (g[garde].d || 0)) g[garde] = g[parti]; delete g[parti]; } }
    modifier("tdc-revoir", function (t) {   // liste « à revoir » de chaque jeu
      Object.keys(t).forEach(function (j) {
        var x = t[j] && t[j][parti]; if (!x) return;
        var g = t[j][garde] || (t[j][garde] = {});
        Object.keys(x).forEach(function (k) { if (!g[k] || x[k].d > g[k].d) g[k] = x[k]; });
        delete t[j][parti];
      });
    });
    modifier("tdc-test-niveau", function (t) { Object.keys(t).forEach(function (j) { recent(t[j]); }); });
    modifier("tdc-test-sons", recent);
    modifier("tdc-cloche", function (t) {   // étapes de « Ça va ou ça cloche ? » : « réussie » si elle l'a été une fois, phrases déjà vues réunies
      var x = t[parti]; if (!x) return;
      var g = t[garde] || (t[garde] = {});
      Object.keys(x).forEach(function (e) {
        if (!g[e]) { g[e] = x[e]; return; }
        g[e].ok = !!(g[e].ok || x[e].ok);
        if (!g[e].n && x[e].n) { g[e].s = x[e].s; g[e].n = x[e].n; }
        g[e].vus = (g[e].vus || []).concat((x[e].vus || []).filter(function (i) { return (g[e].vus || []).indexOf(i) < 0; }));
      });
      delete t[parti];
    });
    modifier("tdc-ferme", function (t) {   // étapes de la ferme des dix œufs : le palier le plus haut, « réussie » si elle l'a été une fois
      var x = t[parti]; if (!x) return;
      var g = t[garde] || (t[garde] = {});
      Object.keys(x).forEach(function (e) {
        var ok = !!(x[e].ok || (g[e] && g[e].ok));
        if (!g[e] || (x[e].pal || 1) > (g[e].pal || 1)) g[e] = x[e];
        g[e].ok = ok;
      });
      delete t[parti];
    });
    function reunir(debut, f) {   // une clé par prénom
      try {
        var x = JSON.parse(localStorage.getItem(debut + parti) || "null"), g = JSON.parse(localStorage.getItem(debut + garde) || "null");
        if (!x) return;
        localStorage.setItem(debut + garde, JSON.stringify(g ? f(g, x) : x)); localStorage.removeItem(debut + parti);
      } catch (e) {}
    }
    reunir("bd-album-p-", function (g, x) { return g.concat(x).sort(function (a, b) { return a.d - b.d; }).slice(-24); });
    reunir("bd-reglages-p-", function (g) { return g; });
    reunir("tdc-sons-vus-p-", function (g, x) { for (var k in x) if (!g[k]) g[k] = x[k]; return g; });
    reunir("dragon-village-p-", function (g, x) { g.libres = g.libres || {}; for (var k in x.libres) g.libres[k] = Math.max(g.libres[k] || 0, x.libres[k]); return g; });
    reunir("lanternes-carnet-p-", function (g, x) {
      g.s = g.s || {}; x.s = x.s || {};
      for (var k in x.s) if (!g.s[k] || x.s[k].b > g.s[k].b) g.s[k] = x.s[k];
      g.sess = Math.max(g.sess || 0, x.sess || 0);
      if (x.depart > (g.depart || 0)) g.depart = x.depart;
      return g;
    });
  }
  regrouper();
  function niveauAuto() {
    var r = document.querySelector("input[name=niveau]:checked");
    if (r) { var t = r.closest("label"); var b = t && t.querySelector("b"); return (b ? b.textContent : /^\d+$/.test(r.value) ? "Niveau " + r.value : r.value).trim().slice(0, 40); }
    var e = document.getElementById("niveau") || document.querySelector("select[name=niveau]");
    if (!e) return "";
    if (e.tagName === "SELECT" && e.selectedIndex >= 0) return e.options[e.selectedIndex].text.trim().slice(0, 40);
    return "";
  }
  function ajouter(v) {
    var c = lire(), p = c.actif && c.pilotes[c.actif];
    if (!p) return false;
    p.vols = (p.vols || []).filter(function (x) { return !(x.ses === ses && (x.type === "seance" || (v.cle && x.cle === v.cle))); });
    p.vols.push(v);
    if (p.vols.length > MAX) p.vols = p.vols.slice(-MAX);
    var ok = ecrire(c);
    if (p.classe && p.pseudo) envoyer({ code: p.classe, pseudo: p.pseudo, v: v });
    return ok;
  }

  /* Pilote « de ma classe » (pseudo d'animal, jamais de prénom) : le résultat part aussi vers /api/suivi,
     pour que l'enseignant le voie sur sa page privée « Mes élèves ». Sans réseau : mis en attente, renvoyé plus tard. */
  var ATTENTE = "tdc-attente";
  function fileAttente(l) {
    try { if (l) { localStorage.setItem(ATTENTE, JSON.stringify(l.slice(-200))); return l; } return JSON.parse(localStorage.getItem(ATTENTE) || "[]") || []; }
    catch (e) { return []; }
  }
  function poster(m) {
    return fetch("/api/suivi", { method: "POST", keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify(m) })
      .then(function (r) { return r.ok || r.status === 400 || r.status === 404; }, function () { return false; }); // 400/404 : inutile de réessayer
  }
  function envoyer(m) {
    if (!/^https?:$/.test(location.protocol)) return;
    poster(m).then(function (ok) { if (!ok) fileAttente(fileAttente().concat([m])); else vider(); });
  }
  var enCours = false;
  function vider() {
    var l = fileAttente();
    if (!l.length || enCours) return;
    enCours = true;
    fileAttente([]);
    var reste = [], i = 0;
    (function suite() {
      if (i >= l.length) { enCours = false; if (reste.length) fileAttente(fileAttente().concat(reste)); return; }
      var m = l[i++];
      poster(m).then(function (ok) { if (!ok) reste.push(m); suite(); });
    })();
  }
  setTimeout(vider, 1500);
  addEventListener("online", vider);

  /* Les jeux du site : fichier → titre, article (slug), image. Utilisé par la tour de contrôle et la page « Mes élèves ». */
  var JEUX = [
  ["Français : lire", [
    ["les-fleches-de-robin","Les flèches de Robin","les-fleches-de-robin"],
    ["la-roue-du-magicien","La roue du magicien","la-roue-du-magicien"],
    ["le-sous-marin-des-syllabes","Le sous-marin des syllabes","le-sous-marin-des-syllabes"],
    ["le-papillon-et-l-abeille","Le papillon et l'abeille","le-papillon-et-l-abeille"],
    ["les-fusees-des-syllabes","Les fusées des syllabes","les-fusees-des-syllabes"],
    ["la-minute-des-syllabes","La minute des syllabes","la-minute-des-syllabes"],
    ["le-dragon-qui-a-avale-les-sons","Le dragon qui a avalé les sons","le-dragon-qui-a-avale-les-sons"],
    ["les-lanternes-des-sons","Les lanternes des sons","les-lanternes-des-sons"],
    ["le-petit-train-des-sons","Le petit train des sons","le-petit-train-des-sons"],
    ["ma-premiere-bd","Ma première BD","ma-premiere-bd"],
    ["le-moulin-a-lire","Le moulin à lire","le-moulin-a-lire"],
    ["la-fabrique-des-mots","La fabrique des mots","la-fabrique-des-mots"],
    ["puissance-4-syllabique","Puissance 4 syllabique","puissance-4-syllabiques"],
    ["le-chemin-des-sons","Le chemin des sons","le-chemin-des-sons"],
    ["lecture-rapide-de-mots-avec-le-tachitoscope","Lecture rapide de mots","lecture-rapide-de-mots-tachistoscope"],
    ["images-du-quotidien","Quelle phrase pour cette image ?","images-du-quotidien"],
    ["teleprompteur-a-l-ecoute","Téléprompteur à l'écoute","teleprompteur-a-l-ecoute"],
    ["teleprompteur-de-lecture","Téléprompteur de lecture","teleprompteur-de-lecture"],
    ["le-chateau-des-detectives","Le Château des Détectives","le-chateau-des-detectives"],
    ["la-bibliotheque-des-contes","La Bibliothèque des contes","la-bibliotheque-des-contes"],
    ["ca-va-ou-ca-cloche","Ça va ou ça cloche ?","ca-va-ou-ca-cloche"],
    ["les-devinettes-de-la-foret","Les devinettes de la forêt","les-devinettes-de-la-foret"]
  ]],
  ["Français : contes, orthographe", [
    ["les-formules-du-sorcier","Les Formules du Sorcier","les-formules-du-sorcier"],
    ["le-jackpot-des-contes","Le Jackpot des contes","le-jackpot-des-contes","/images/contes/le-jackpot-des-contes.jpg"],
    ["le-saut-des-virelangues","Le saut des virelangues","le-saut-des-virelangues"],
    ["la-dictee-de-la-feuille-pliee","Prépare ta dictée !","la-dictee-de-la-feuille-pliee"],
    ["redis-la-regle","Apprends les règles d'orthographe","redis-la-regle"],
    ["la-machine-a-conjuguer","La machine à conjuguer","la-machine-a-conjuguer"]
  ]],
  ["Maths", [
    ["la-ferme-des-dix-oeufs","La ferme des dix œufs","la-ferme-des-dix-oeufs"],
    ["tour-des-nombres","La tour des nombres","la-tour-des-nombres"],
    ["le-chateau-des-nombres","Le château des nombres","le-chateau-des-nombres"],
    ["le-pont-des-nombres","Le pont des nombres","le-pont-des-nombres"],
    ["les-noisettes-de-l-ecureuil","Les noisettes de l'écureuil","les-noisettes-de-l-ecureuil"],
    ["la-chasse-au-tresor-des-nombres","La chasse au trésor des nombres","la-chasse-au-tresor-des-nombres"],
    ["la-phrase-en-desordre","La phrase en désordre","la-phrase-en-desordre"],
    ["qui-fait-quoi","Qui fait quoi ?","qui-fait-quoi"],
    ["le-puzzle-du-chateau","Le puzzle du château","le-puzzle-du-chateau-des-nombres"],
    ["la-maison-de-briques","La maison de briques","la-maison-de-briques"],
    ["la-course-des-additions","La Course des Additions","la-course-des-additions"],
    ["la-course-des-multiplications","La Course des Multiplications","la-course-des-multiplications"],
    ["le-tape-taupe-des-additions","Le Tape-taupe des additions","le-tape-taupe-des-additions"],
    ["le-secret-de-la-pyramide","Le secret de la pyramide","le-secret-de-la-pyramide"]
  ]],
  ["Mieux apprendre", [
    ["le-mistigri-des-attitudes","Le Mistigri des attitudes","le-mistigri-des-attitudes"],
    ["les-explorateurs-du-cerveau","Les explorateurs du cerveau","les-explorateurs-du-cerveau"]
  ]]
];

  /* Révision espacée — commune à tous les jeux (sur le modèle des Lanternes des sons).
     Un élément raté (un calcul, un mot, une syllabe…) est noté dans la liste « à revoir » de l'élève,
     puis reproposé : dès la partie suivante, puis le lendemain, 3 jours plus tard et 7 jours plus tard.
     Réussi à chacun de ces rendez-vous, il est su et sort de la liste ; raté, il repart au début.
     La liste est propre à chaque jeu et à chaque pilote (ou à l'appareil sans pilote), gardée dans ce navigateur.
     Dans un jeu :
       TDC.rev.rate(cle, lib) / TDC.rev.bon(cle, lib)  pendant la partie (lib = texte montré dans la tour de contrôle) ;
       TDC.rev.dus(n, filtre)                         en composant la partie : clés à reproposer (les plus en retard d'abord) ;
       TDC.rev.melanger(liste, cleDe, faire)          raccourci : remplace au plus 1/3 de la liste par des éléments à revoir ;
       TDC.rev.ajouter(liste, cleDe, faire, max)      la même chose, en ajoutant les éléments à revoir au lieu d'en remplacer ;
       TDC.rev.plan(nb, prefixe)                      pour les questions tirées une à une : la clé à revoir de chaque question, ou null ;
       TDC.rev.fin()                                  en fin de partie (fait tout seul par TDC.note et en quittant la page). */
  var REVCLE = "tdc-revoir", RYTHME = [0, 1, 3, 7], REVMAX = 60;
  function jour() { var d = new Date(); return Math.floor((d.getTime() - d.getTimezoneOffset() * 60000) / 86400000); }
  function revLire() { try { var t = JSON.parse(localStorage.getItem(REVCLE) || "{}"); return t && typeof t === "object" ? t : {}; } catch (e) { return {}; } }
  function revQui() { return lire().actif || "·"; }
  function revCarnet(t, j, p) { var g = t[j] || (t[j] = {}); return g[p] || (g[p] = {}); }
  function revDu(e, auj) { return auj - e.d >= RYTHME[Math.min(e.b, RYTHME.length - 1)]; }
  var revPartie = {};
  function revMarque(cle, lib, quoi) {
    if (cle == null || cle === "") return;
    cle = String(cle).slice(0, 80);
    var x = revPartie[cle] || (revPartie[cle] = {});
    x[quoi] = true;
    if (lib) x.l = String(lib).slice(0, 60);
  }
  var rev = {
    rate: function (cle, lib) { revMarque(cle, lib, "rate"); },
    bon: function (cle, lib) { revMarque(cle, lib, "bon"); },
    oublier: function (cle) { delete revPartie[String(cle).slice(0, 80)]; }, // réponse annulée par l'adulte
    dus: function (n, filtre, j) {
      var c = revCarnet(revLire(), j || jeu, revQui()), auj = jour();
      var l = Object.keys(c).filter(function (k) { return revDu(c[k], auj) && (!filtre || filtre(k)); });
      l.sort(function (a, b) { return c[a].b - c[b].b || c[a].d - c[b].d || (c[b].n || 0) - (c[a].n || 0); });
      return n == null ? l : l.slice(0, n);
    },
    /* liste : la partie déjà tirée ; cleDe(élément) → clé ; faire(clé) → élément (ou null si impossible).
       Les éléments à revoir prennent la place d'éléments nouveaux (au plus 1/3 de la partie), à des places tirées au hasard. */
    melanger: function (liste, cleDe, faire, part) {
      try {
        var max = Math.max(1, Math.round(liste.length * (part || 1 / 3)));
        if (liste.length < 3) return liste;
        var deja = {}; liste.forEach(function (x) { deja[cleDe(x)] = 1; });
        var ajout = [];
        rev.dus().forEach(function (k) { if (ajout.length >= max || deja[k]) return; var x = faire(k); if (x != null) { ajout.push(x); deja[k] = 1; } });
        if (!ajout.length) return liste;
        var l = liste.slice(), places = l.map(function (_, i) { return i; });
        for (var i = places.length - 1; i > 0; i--) { var j = Math.random() * (i + 1) | 0, t = places[i]; places[i] = places[j]; places[j] = t; }
        ajout.forEach(function (x, i) { l[places[i]] = x; });
        rev.nbPartie = ajout.length;
        return l;
      } catch (e) { return liste; }
    },
    /* Comme melanger, mais les éléments à revoir s'ajoutent à la liste (au plus max, 3 par défaut) au lieu d'en remplacer. */
    ajouter: function (liste, cleDe, faire, max) {
      try {
        var deja = {}; liste.forEach(function (x) { deja[cleDe(x)] = 1; });
        var l = liste.slice(), n = 0;
        rev.dus().forEach(function (k) {
          if (n >= (max || 3) || deja[k]) return;
          var x = faire(k); if (x == null) return;
          deja[k] = 1; n++;
          l.splice(1 + (Math.random() * l.length | 0), 0, x);
        });
        rev.nbPartie = n;
        return l;
      } catch (e) { return liste; }
    },
    /* Pour les jeux qui tirent les questions une à une : tableau de nb cases, avec les clés à revoir
       (commençant par prefixe, par exemple le niveau) à des places tirées au hasard (au plus 1/3), null ailleurs.
       La 1re question reste nouvelle, pour bien démarrer. */
    plan: function (nb, prefixe, part) {
      var p = []; for (var i = 0; i < nb; i++) p.push(null);
      try {
        var max = Math.max(1, Math.round(nb * (part || 1 / 3)));
        var d = rev.dus(max, prefixe ? function (k) { return k.indexOf(prefixe) === 0; } : null);
        if (nb < 3 || !d.length) return p;
        var places = []; for (var j = 1; j < nb; j++) places.push(j);
        for (var a = places.length - 1; a > 0; a--) { var b = Math.random() * (a + 1) | 0, t = places[a]; places[a] = places[b]; places[b] = t; }
        d.forEach(function (k, i) { p[places[i]] = prefixe ? k.slice(prefixe.length) : k; });
        rev.nbPartie = d.length;
      } catch (e) {}
      return p;
    },
    nbPartie: 0,
    fin: function () {
      var cles = Object.keys(revPartie);
      if (!cles.length || jeu === "la-tour-de-controle") return;
      var t = revLire(), c = revCarnet(t, jeu, revQui()), auj = jour();
      cles.forEach(function (k) {
        var x = revPartie[k], e = c[k];
        if (x.rate) c[k] = { b: 0, d: auj, n: ((e && e.n) || 0) + 1, l: x.l || (e && e.l) || k };
        else if (e && x.bon && revDu(e, auj)) {
          if (e.b >= RYTHME.length - 1) delete c[k]; // dernier rendez-vous réussi : su
          else { e.b++; e.d = auj; }
        }
      });
      var ks = Object.keys(c);
      if (ks.length > REVMAX) ks.sort(function (a, b) { return c[a].d - c[b].d; }).slice(0, ks.length - REVMAX).forEach(function (k) { delete c[k]; });
      if (!Object.keys(c).length) delete t[jeu][revQui()];
      t[jeu][" titre"] = (document.title || jeu).split(/\s+[-–|:]\s+/)[0].slice(0, 60); // pour la tour de contrôle (un pilote n'a jamais d'espace au début)
      revPartie = {}; rev.nbPartie = 0;
      try { localStorage.setItem(REVCLE, JSON.stringify(t)); } catch (e) {}
      revPartager(jeu, revQui(), (t[jeu] && t[jeu][revQui()]) || {});
    },
    /* Pour la tour de contrôle : { jeu: [{cle, l, b, d, n, du}] } du pilote donné (la liste porte aussi .titre, le titre du jeu). */
    tout: function (p) {
      var t = revLire(), auj = jour(), r = {};
      Object.keys(t).forEach(function (j) {
        var c = t[j] && t[j][p || revQui()]; if (!c) return;
        var l = Object.keys(c).map(function (k) { var e = c[k]; return { cle: k, l: e.l || k, b: e.b, d: e.d, n: e.n || 1, du: revDu(e, auj) }; });
        if (l.length) { r[j] = l.sort(function (a, b) { return a.b - b.b || a.d - b.d; }); r[j].titre = t[j][" titre"] || j; }
      });
      return r;
    },
    effacer: function (j, p) { p = p || revQui(); var t = revLire(); if (t[j]) { delete t[j][p]; try { localStorage.setItem(REVCLE, JSON.stringify(t)); } catch (e) {} revPartager(j, p, {}); } },
    /* Élève « de ma classe » : met sa liste à jour avec celle du serveur (faite sur ses autres appareils).
       serveur = { jeu: { maj, c } } ; pour chaque jeu, la version la plus récente gagne, et la nôtre part si elle est plus récente. */
    recevoir: function (serveur, p) {
      p = p || revQui();
      var pil = lire().pilotes[p]; if (!pil || !pil.classe || !pil.pseudo || !serveur) return false;
      var t = revLire(), m = revMajLire(), change = false;
      Object.keys(serveur).forEach(function (j) {
        var s = serveur[j]; if (!s || !s.c || !/^[a-z0-9-]{1,80}$/.test(j)) return;
        if (s.maj > (m[j + "|" + p] || 0)) {
          if (Object.keys(s.c).length) { (t[j] || (t[j] = {}))[p] = s.c; if (!t[j][" titre"]) t[j][" titre"] = j; }
          else if (t[j]) delete t[j][p];
          m[j + "|" + p] = s.maj; change = true;
        }
      });
      // Ce qui est ici et plus récent (ou pas encore sur le serveur) part vers le serveur.
      Object.keys(t).forEach(function (j) {
        var c = t[j] && t[j][p]; if (!c || !Object.keys(c).length) return;
        var s = serveur[j];
        if (!s || (m[j + "|" + p] || 0) > s.maj) revPartager(j, p, c, m[j + "|" + p] || Date.now());
      });
      if (change) {
        try { localStorage.setItem(REVCLE, JSON.stringify(t)); } catch (e) {}
        revMajLire(m);
        try { dispatchEvent(new CustomEvent("tdc-revoir")); } catch (e) {}
      }
      return change;
    },
    RYTHME: RYTHME
  };
  addEventListener("pagehide", function () { rev.fin(); });

  /* Date de dernière modification de chaque liste (« jeu|pilote » → ms), pour savoir quelle version est la plus récente. */
  var REVMAJ = "tdc-revoir-maj";
  function revMajLire(m) {
    try { if (m) { localStorage.setItem(REVMAJ, JSON.stringify(m)); return m; } var x = JSON.parse(localStorage.getItem(REVMAJ) || "{}"); return x && typeof x === "object" ? x : {}; }
    catch (e) { return m || {}; }
  }
  /* La liste d'un élève « de ma classe » part aussi vers /api/suivi : il la retrouve sur ses autres appareils. */
  function revPartager(j, p, c, maj) {
    var pil = lire().pilotes[p];
    if (!pil || !pil.classe || !pil.pseudo) return;
    var m = revMajLire(); maj = maj || Math.max(Date.now(), (m[j + "|" + p] || 0) + 1);
    m[j + "|" + p] = maj; revMajLire(m);
    envoyer({ code: pil.classe, pseudo: pil.pseudo, revoir: { jeu: j, maj: maj, c: c } });
  }
  /* En ouvrant un jeu (ou la tour de contrôle), l'élève de la classe récupère sa liste faite ailleurs. */
  function revSynchro() {
    var c = lire(), p = c.actif, pil = p && c.pilotes[p];
    if (!pil || !pil.classe || !pil.pseudo || !/^https?:$/.test(location.protocol) || !window.fetch) return;
    fetch("/api/suivi?code=" + encodeURIComponent(pil.classe) + "&pseudo=" + encodeURIComponent(pil.pseudo) + "&quoi=revoir")
      .then(function (r) { return r.json(); })
      .then(function (d) { if (d && d.ok && d.revoir && lire().actif === p) rev.recevoir(d.revoir, p); }, function () {});
  }
  setTimeout(revSynchro, 0);

  var TDC = window.TDC = {
    jeu: jeu, JEUX: JEUX, vider: vider, rev: rev, revSynchro: revSynchro,
    pilote: function () { return lire().actif || ""; },
    lire: lire, ecrire: ecrire, propre: propre, connu: connu,
    note: function (r) {
      r = r || {};
      try { if (window.TCStats) TCStats.fin(r.cle); } catch (e) {} // statistiques du site (anonymes)
      try { rev.fin(); } catch (e) {} // liste « à revoir » (révision espacée)
      if (!TDC.pilote() || jeu === "la-tour-de-controle") { try { rappelFin(r); } catch (e) {} return false; }
      var maintenant = Date.now();
      var v = { j: jeu, t: maintenant, ses: ses, dur: Math.round((maintenant - (r.cle && TDC._debutCle === r.cle ? TDC._t0Cle : dernier)) / 1000) };
      if (typeof r.s === "number" && isFinite(r.s)) v.s = r.s;
      if (typeof r.n === "number" && isFinite(r.n) && r.n > 0) v.n = r.n;
      if (typeof r.g === "boolean") v.g = r.g;
      var niv = r.niv != null ? String(r.niv) : niveauAuto(); if (niv) v.niv = niv.slice(0, 40);
      if (r.d) v.d = String(r.d).slice(0, 160);
      if (r.cle) { v.cle = String(r.cle); if (TDC._debutCle !== r.cle) { TDC._debutCle = r.cle; TDC._t0Cle = dernier; } }
      dernier = maintenant; noteFaite = true;
      var ok = ajouter(v);
      if (ok) badge(true);
      try { rappelFin(r); } catch (e) {}
      return ok;
    }
  };

  /* ---------- « Qui joue ? », lien vers la tour de contrôle, rappel de fin de partie ---------- */
  var URL_TOUR = "/post/la-tour-de-controle/", SANS = "tdc-sans-prenom";
  var dansJeu = jeu !== "la-tour-de-controle";
  var seul = (function () { try { return window.top === window; } catch (e) { return false; } })(); // jeu ouvert seul, pas dans un article
  function sansUI() { return !dansJeu || window.TDC_SANS_UI; }
  function prevenir() { try { if (!seul && parent.tdcBarres) parent.tdcBarres(); } catch (e) {} } // barre au-dessus du jeu, dans l'article
  function versTour() {
    try { rev.fin(); } catch (e) {}
    /* Plus haute page du site (l'article autour du jeu) : pas window.top, qui peut être une autre application
       (aperçu, visionneuse) où le navigateur bloque la navigation sans rien dire. */
    var w = window;
    try { while (w.parent !== w && w.parent.location.host === location.host) w = w.parent; } catch (e) {}
    /* Jeu en plein écran : on le referme d'abord, sinon la page demande « Quitter ? » (ou bloque la sortie sans rien dire). */
    try {
      w.document.querySelectorAll(".jeu-fixe").forEach(function (e) { e.classList.remove("jeu-fixe"); });
      w.document.documentElement.classList.remove("jeu-ouvert");
      var d = w.document, x = d.exitFullscreen || d.webkitExitFullscreen;
      if ((d.fullscreenElement || d.webkitFullscreenElement) && x) x.call(d);
    } catch (e) {}
    try { w.location.href = URL_TOUR; } catch (e) { location.href = URL_TOUR; }
  }
  /* Choisit le pilote (même prénom écrit autrement, lea / Léa → même badge). Rend le prénom gardé, ou "". */
  function choisir(n) {
    n = propre(n);
    if (!n) return "";
    var c = lire();
    n = connu(n, c) || n;
    if (!c.pilotes[n]) c.pilotes[n] = { depuis: Date.now(), vols: [] };
    c.actif = n;
    if (!ecrire(c)) return "";
    try { sessionStorage.removeItem(SANS); } catch (e) {}
    badge(false); prevenir();
    return n;
  }
  function sansPrenom() {
    var c = lire();
    if (c.actif) { c.actif = ""; ecrire(c); }
    try { sessionStorage.setItem(SANS, "1"); } catch (e) {}
    badge(false); prevenir();
  }
  function el(tag, cls, txt) { var x = document.createElement(tag); if (cls) x.className = cls; if (txt != null) x.textContent = txt; return x; }
  var styleFait = false;
  function style() {
    if (styleFait) return; styleFait = true;
    var s = el("style");
    s.textContent =
      ".tdc-voile{position:fixed;inset:0;z-index:2147483600;background:rgba(10,25,50,.62);display:flex;align-items:center;justify-content:center;padding:12px;font:16px/1.35 system-ui,-apple-system,'Segoe UI',sans-serif}" +
      ".tdc-qui{background:#fff;color:#14233a;border-radius:22px;padding:22px 20px 16px;width:min(440px,100%);max-height:100%;overflow:auto;text-align:center;box-shadow:0 14px 40px rgba(0,0,0,.35)}" +
      ".tdc-qui h2{margin:0 0 4px;font-size:28px;line-height:1.15}" +
      ".tdc-qui p{margin:0 0 12px;color:#4a5a70}" +
      ".tdc-qui [hidden]{display:none!important}" +
      ".tdc-qui form{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}" +
      ".tdc-qui input{flex:1 1 180px;min-width:0;padding:12px 14px;border-radius:999px;border:3px solid #7cc8ff;font:700 22px system-ui,sans-serif;text-align:center;color:#14233a}" +
      ".tdc-qui input:focus{outline:3px solid #ffd23f}" +
      ".tdc-deja{flex-basis:100%}.tdc-qui .tdc-deja p{margin:8px 0;color:#14233a;font-weight:600}" +
      ".tdc-b{border:0;border-radius:999px;padding:12px 20px;font:700 18px system-ui,sans-serif;cursor:pointer;background:#ffd23f;color:#1d2430;box-shadow:0 3px 0 #c79a00}" +
      ".tdc-b.bleu{background:#1e6fd9;color:#fff;box-shadow:0 3px 0 #134a94}" +
      ".tdc-badges{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin:14px 0 4px}" +
      ".tdc-badges button{border:2px solid #7cc8ff;background:#eaf6ff;color:#14233a;border-radius:999px;padding:8px 14px;font:700 16px system-ui,sans-serif;cursor:pointer}" +
      ".tdc-badges button.moi{background:#1e6fd9;border-color:#1e6fd9;color:#fff}" +
      ".tdc-bas{display:flex;flex-wrap:wrap;gap:6px 14px;justify-content:center;margin-top:14px;font-size:14px}" +
      ".tdc-lien{border:0;background:none;color:#1e6fd9;font:600 14px system-ui,sans-serif;cursor:pointer;text-decoration:underline;padding:4px}" +
      ".tdc-lien.gris{color:#6b7a90}" +
      ".tdc-petit{font-size:13px;color:#6b7a90;margin:12px 0 0!important}" +
      ".tdc-rappel{position:fixed;left:50%;top:10px;transform:translate(-50%,-20px);opacity:0;transition:transform .35s,opacity .35s;z-index:2147483500;" +
      "width:max-content;max-width:calc(100% - 20px);background:#0f2846;color:#fff;border:2px solid #ffd23f;border-radius:18px;padding:10px 40px 10px 14px;" +
      "font:16px/1.35 system-ui,-apple-system,sans-serif;box-shadow:0 8px 26px rgba(0,0,0,.35);text-align:left}" +
      ".tdc-rappel:not(.vu){pointer-events:none}.tdc-rappel.vu{transform:translate(-50%,0);opacity:1}" +
      ".tdc-rappel b{color:#ffd23f}" +
      ".tdc-rappel .tdc-b{font-size:15px;padding:7px 14px;margin-top:8px}" +
      ".tdc-rappel .tdc-x{position:absolute;right:6px;top:4px;border:0;background:none;color:#fff;font:700 22px system-ui;cursor:pointer;padding:2px 8px;opacity:.8}" +
      "@media (prefers-reduced-motion:reduce){.tdc-rappel{transition:none}}";
    document.head.appendChild(s);
  }
  /* Les touches et les clics dans nos fenêtres ne doivent pas arriver au jeu qui est dessous. */
  function isoler(x) {
    ["keydown", "keyup", "keypress", "click", "pointerdown", "pointerup", "mousedown", "mouseup", "touchstart", "touchend"].forEach(function (t) {
      x.addEventListener(t, function (e) { e.stopPropagation(); });
    });
  }

  /* Fenêtre « Qui joue ? » : au lancement du jeu si personne n'est inscrit, ou en touchant le prénom au-dessus du jeu. */
  var voile = null;
  function quiJoue() {
    if (sansUI() || !document.body) return;
    style();
    if (voile) voile.remove();
    var c = lire(), moi = c.actif;
    var noms = Object.keys(c.pilotes).sort(function (a, b) {
      var va = c.pilotes[a].vols || [], vb = c.pilotes[b].vols || [];
      return ((vb.length ? vb[vb.length - 1].t : c.pilotes[b].depuis || 0) - (va.length ? va[va.length - 1].t : c.pilotes[a].depuis || 0));
    }).slice(0, 16);
    voile = el("div", "tdc-voile");
    voile.setAttribute("role", "dialog"); voile.setAttribute("aria-modal", "true"); voile.setAttribute("aria-label", "Qui joue ?");
    var boite = el("div", "tdc-qui");
    boite.appendChild(el("h2", "", "✈️ Qui joue ?"));
    boite.appendChild(el("p", "", noms.length ? "Tu as déjà joué ici ? Touche ton prénom :" : "Écris ton prénom : tes résultats iront dans ta tour de contrôle."));
    if (noms.length) {
      var bs = el("div", "tdc-badges");
      noms.forEach(function (n) {
        var x = el("button", "", "✈️ " + n); // aucun prénom mis en avant : sur un ordinateur partagé, chacun cherche le sien
        x.type = "button";
        x.addEventListener("click", function () { choisir(n); fermer(); });
        bs.appendChild(x);
      });
      boite.appendChild(bs);
    }
    var f = el("form"), inp = el("input"), ok = el("button", "tdc-b", "C'est parti !");
    f.autocomplete = "off";
    inp.maxLength = 20; inp.placeholder = "Ton prénom"; inp.spellcheck = false; inp.setAttribute("autocapitalize", "words"); inp.setAttribute("aria-label", "Ton prénom");
    ok.type = "submit";
    f.appendChild(inp); f.appendChild(ok);
    // Prénom déjà pris : est-ce le même enfant, ou un autre qui a le même prénom ?
    var deja = el("div", "tdc-deja"); deja.setAttribute("role", "status"); f.appendChild(deja);
    inp.addEventListener("input", function () { deja.textContent = ""; });
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      if (!propre(inp.value)) { inp.focus(); return; }
      var ex = connu(propre(inp.value));
      if (ex) {
        deja.textContent = "";
        deja.appendChild(el("p", "", ex + " joue déjà ici. C'est toi ?"));
        var oui = el("button", "tdc-b bleu", "Oui, je suis " + ex); oui.type = "button";
        oui.addEventListener("click", function () { choisir(ex); fermer(); });
        deja.appendChild(oui);
        deja.appendChild(el("p", "", "Sinon, ajoute la première lettre de ton nom, par exemple : " + ex + " M"));
        return;
      }
      if (!choisir(inp.value)) { alert("Ce navigateur ne permet pas de garder les résultats (navigation privée ?)."); return; }
      fermer();
    });
    if (noms.length) {
      var nouveau = el("button", "tdc-b bleu", "➕ Nouveau joueur");
      nouveau.type = "button";
      nouveau.addEventListener("click", function () { nouveau.remove(); f.hidden = false; try { inp.focus({ preventScroll: true }); } catch (e) {} });
      f.hidden = true;
      boite.appendChild(nouveau);
    }
    boite.appendChild(f);
    var bas = el("div", "tdc-bas");
    var code = el("button", "tdc-lien", "🏫 J'ai un code de classe");
    code.type = "button"; code.addEventListener("click", versTour);
    var sans = el("button", "tdc-lien gris", "Jouer sans prénom");
    sans.type = "button"; sans.addEventListener("click", function () { sansPrenom(); fermer(); });
    bas.appendChild(code); bas.appendChild(sans);
    boite.appendChild(bas);
    boite.appendChild(el("p", "tdc-petit", "🔒 Rien n'est envoyé sur Internet : ton prénom et tes résultats restent seulement sur cet appareil."));
    voile.appendChild(boite);
    isoler(voile);
    voile.addEventListener("keydown", function (e) { if (e.key === "Escape") { if (!lire().actif) sansPrenom(); fermer(); } });
    document.body.appendChild(voile);
    // Dans un article, pas de focus automatique : la page sauterait jusqu'au jeu et le clavier s'ouvrirait.
    if (!noms.length && (seul || document.hasFocus())) setTimeout(function () { try { inp.focus({ preventScroll: true }); } catch (e) {} }, 60);
  }
  function fermer() { if (voile) { voile.remove(); voile = null; } }
  /* Au lancement de chaque jeu, on demande qui joue (ordinateur partagé : chaque enfant touche son prénom),
     sauf si l'élève a choisi « Jouer sans prénom » pendant cette visite. */
  function auDepart() {
    if (sansUI()) return;
    if (!TDC.pilote()) { try { if (sessionStorage.getItem(SANS)) return; } catch (e) {} }
    quiJoue();
  }

  /* Rappel de fin de partie : « Bravo Léa ! Tu as 3 choses à revoir », avec un lien vers la tour de contrôle. */
  var rappel = null, rappelT = 0;
  function rappelFin(r) {
    if (sansUI() || !document.body) return;
    style();
    var p = TDC.pilote();
    if (!rappel) {
      rappel = el("div", "tdc-rappel");
      rappel.setAttribute("role", "status");
      isoler(rappel);
      document.body.appendChild(rappel);
    }
    rappel.textContent = "";
    var x = el("button", "tdc-x", "×"); x.type = "button"; x.setAttribute("aria-label", "Fermer");
    x.addEventListener("click", cacher);
    var t = el("div"), bt;
    if (p) {
      var a = rev.tout()[jeu] || [], n = a.length;
      var pc = typeof r.s === "number" && r.n ? r.s / r.n : r.g === false ? 0 : 1;
      t.appendChild(el("b", "", (pc >= 0.5 ? "Bravo " : "Bien joué ") + p + " !"));
      t.appendChild(document.createTextNode(" "));
      if (n) {
        t.appendChild(document.createTextNode("Tu as " + n + (n > 1 ? " choses" : " chose") + " à revoir"));
        var ex = a.slice(0, 3).map(function (e) { return e.l; }).join(", ");
        if (ex) t.appendChild(document.createTextNode(" (" + ex + (n > 3 ? "…" : "") + ")"));
        t.appendChild(document.createTextNode(". " + (n > 1 ? "Elles reviendront" : "Elle reviendra") + " dans tes prochaines parties."));
      } else t.appendChild(document.createTextNode("Ton vol est enregistré."));
      bt = el("button", "tdc-b", "📡 Voir ma tour de contrôle");
      bt.addEventListener("click", versTour);
    } else {
      t.appendChild(el("b", "", "Partie terminée !"));
      t.appendChild(document.createTextNode(" Écris ton prénom pour garder tes résultats."));
      bt = el("button", "tdc-b", "✈️ Écrire mon prénom");
      bt.addEventListener("click", function () { cacher(); quiJoue(); });
    }
    bt.type = "button";
    rappel.appendChild(x); rappel.appendChild(t); rappel.appendChild(bt);
    requestAnimationFrame(function () { rappel.classList.add("vu"); });
    clearTimeout(rappelT);
    rappelT = setTimeout(cacher, 15000);
  }
  function cacher() { if (rappel) rappel.classList.remove("vu"); clearTimeout(rappelT); }

  TDC.quiJoue = quiJoue; TDC.choisir = choisir; TDC.versTour = versTour; TDC.URL_TOUR = URL_TOUR;
  addEventListener("storage", function (e) { if (e.key === CLE) { badge(false); prevenir(); } });

  /* Séance sans bilan (outil sans score, partie arrêtée en route) : notée si l'élève a joué au moins 45 s. */
  function seance() {
    if (noteFaite || seanceFaite || jeu === "la-tour-de-controle" || window.TDC_SANS_UI || !TDC.pilote()) return;
    var s = Math.round((Date.now() - debut) / 1000);
    if (s < 45) return;
    seanceFaite = true;
    ajouter({ j: jeu, t: Date.now(), ses: ses, dur: s, type: "seance" });
  }
  addEventListener("pagehide", seance);
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden") seance(); else seanceFaite = false; });

  /* Petit badge discret : rappelle à l'élève que ses vols sont enregistrés. */
  var b = null;
  function badge(flash) {
    var p = TDC.pilote();
    if (jeu === "la-tour-de-controle" || window.TDC_SANS_UI || !document.body) return;
    if (!p) { if (b) b.style.display = "none"; return; }
    if (!b) {
      b = document.createElement("div");
      b.setAttribute("aria-hidden", "true");
      b.style.cssText = "position:fixed;left:8px;bottom:8px;z-index:2147483000;pointer-events:none;font:600 12px/1 system-ui,sans-serif;" +
        "background:rgba(15,40,70,.78);color:#fff;padding:6px 10px;border-radius:999px;opacity:.75;transition:transform .3s,opacity .3s,background .3s";
      /* Jeu ouvert seul (sans l'article et sa barre) : le badge mène à la tour de contrôle. */
      /* Toucher le badge : changer d'élève. */
      b.style.pointerEvents = "auto"; b.style.cursor = "pointer"; b.removeAttribute("aria-hidden"); b.setAttribute("role", "button"); b.title = "Changer d'élève";
      b.addEventListener("click", function (e) { e.stopPropagation(); quiJoue(); });
      document.body.appendChild(b);
    }
    b.style.display = "";
    b.textContent = "✈️ " + p + " · changer";
    if (flash) {
      b.textContent = "✈️ " + p + " · vol enregistré";
      b.style.background = "rgba(30,130,70,.92)"; b.style.opacity = "1"; b.style.transform = "scale(1.15)";
      setTimeout(function () { b.style.transform = ""; }, 400);
      setTimeout(function () { b.textContent = "✈️ " + p + " · changer"; b.style.background = "rgba(15,40,70,.78)"; b.style.opacity = ".75"; }, 3500);
    }
  }
  function pret() { badge(false); auDepart(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", pret); else pret();

  /* Fin de partie : boutons « 🎮 Autres jeux » (retour à la rubrique du site) et, pour les jeux qui n'ont pas
     déjà de bouton Réglages, « ☰ Menu du jeu » (retour à l'écran de départ).
     b = bouton de fin du jeu (Rejouer…) : les boutons s'ajoutent à côté et s'affichent en même temps que lui.
     box = zone de fin sans bouton (si = texte qui signale la fin). menu = ajouter « Menu du jeu ». */
  var FIN = {
    "images-du-quotidien": { b: "#again" },
    "la-bibliotheque-des-contes": { b: "#again", menu: 1 },
    "la-course-des-additions": { b: "#again" },
    "la-course-des-multiplications": { b: "#again" },
    "la-dictee-de-la-feuille-pliee": { b: "#refaire" },
    "la-machine-a-conjuguer": { b: "#again" },
    "la-maison-de-briques": { b: "#reglages" },
    "la-minute-des-syllabes": { b: "#btnRejouer" },
    "le-dragon-qui-a-avale-les-sons": { b: "#b-rejouer" },
    "les-lanternes-des-sons": { b: "#b-rejouer" },
    "le-petit-train-des-sons": { b: "#b-rejouer" },
    "ma-premiere-bd": { b: "#b-rejouer" },
    "le-moulin-a-lire": { b: "#b-rejouer" },
    "la-fabrique-des-mots": { b: "#b-rejouer" },
    "la-roue-du-magicien": { b: "#b-rejouer" },
    "le-sous-marin-des-syllabes": { b: "#b-rejouer" },
    "le-papillon-et-l-abeille": { b: "#b-rejouer" },
    "la-ferme-des-dix-oeufs": { b: "#b-rejouer" },
    "le-pont-des-nombres": { b: "#b-rejouer" },
    "les-noisettes-de-l-ecureuil": { b: "#b-rejouer" },
    "la-chasse-au-tresor-des-nombres": { b: "#b-rejouer" },
    "la-phrase-en-desordre": { b: "#b-rejouer" },
    "qui-fait-quoi": { b: "#b-rejouer" },
    "le-chateau-des-detectives": { b: "#again" },
    "le-chateau-des-nombres": { b: "#finRejouer" },
    "le-chemin-des-sons": { b: "#b-rejouer" },
    "le-mistigri-des-attitudes": { b: "#vSuite", menu: 1 },
    "le-puzzle-du-chateau": { b: "#finNouveau" },
    "le-secret-de-la-pyramide": { b: "#finBoutons button" },
    "le-tape-taupe-des-additions": { b: "#again" },
    "ca-va-ou-ca-cloche": { b: "#b-rejouer" },
    "les-devinettes-de-la-foret": { b: "#again" },
    "les-explorateurs-du-cerveau": { b: "#rejouer", menu: 1 },
    "les-fleches-de-robin": { b: "#b-rejouer" },
    "les-formules-du-sorcier": { b: "#again" },
    "les-fusees-des-syllabes": { b: "#rejouer" },
    "redis-la-regle": { b: "#rejouer", menu: 1 },
    "tour-des-nombres": { b: "#btnRejouer" },
    "lecture-rapide-de-mots-avec-le-tachitoscope": { box: "#word-display", si: /BRAVO/ },
    "teleprompteur-de-lecture": { box: "#done" },
    "teleprompteur-a-l-ecoute": { box: "#done" }
  };
  var FIN_TXT = /rejouer|recommencer|refaire|nouvelle partie|nouveau puzzle|réessayer|réglages/i;

  function urlAutresJeux() {
    try {
      var a = window.top.document.querySelectorAll("nav.crumbs a");
      if (a.length) return a[a.length - 1].href;
    } catch (e) {}
    return "/outils-pedagogiques/";
  }
  function bouton(txt, cls, fn, style) {
    var x = document.createElement("button");
    x.type = "button"; x.className = cls || ""; x.textContent = txt;
    if (style) x.style.cssText = style;
    x.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); fn(); });
    return x;
  }
  function autresJeux() {
    var u = urlAutresJeux();
    try { window.top.location.href = u; } catch (e) { location.href = u; }
  }
  function boutonsFin(cfg, cls, style) {
    var s = document.createElement("span");
    s.className = "tdc-fin"; s.style.display = "contents";
    if (cfg.menu) { s.appendChild(bouton("☰ Menu du jeu", cls, function () { location.reload(); }, style)); s.appendChild(document.createTextNode(" ")); }
    s.appendChild(bouton("🎮 Autres jeux", cls, autresJeux, style));
    return s;
  }
  function visible(el) {
    for (var e = el; e && e !== document.body; e = e.parentElement) {
      if (e.hidden) return false;
      if (e === el && getComputedStyle(e).display === "none") return false;
    }
    return true;
  }
  function verifierFin() {
    var cfg = FIN[jeu];
    if (!cfg) return;
    if (cfg.box) {
      var z = document.querySelector(cfg.box);
      if (!z || z.querySelector(".tdc-fin")) return;
      if (cfg.si && !cfg.si.test(z.textContent)) return;
      var p = boutonsFin(cfg, "", "font:600 15px system-ui,sans-serif;margin:8px 4px 0;padding:8px 14px;border-radius:999px;border:0;background:#1e6fd9;color:#fff;cursor:pointer");
      p.style.display = "block"; p.style.textAlign = "center"; p.style.whiteSpace = "normal";
      z.appendChild(p);
      return;
    }
    var bs = document.querySelectorAll(cfg.b);
    for (var i = 0; i < bs.length; i++) {
      var a = bs[i];
      if (!FIN_TXT.test(a.textContent)) continue;
      var par = a.parentElement, s = par.querySelector(":scope > .tdc-fin");
      if (!s) {
        /* même style que les autres boutons secondaires de la fin (Réglages, Accueil…), sinon que le bouton Rejouer */
        var modele = a, autres = par.querySelectorAll(":scope > button");
        for (var k = 0; k < autres.length; k++) if (autres[k] !== a && !FIN_TXT.test(autres[k].textContent) || /réglages/i.test(autres[k].textContent)) { if (autres[k] !== a) { modele = autres[k]; break; } }
        s = boutonsFin(cfg, modele.className);
        par.appendChild(document.createTextNode(" "));
        par.appendChild(s);
        s._a = a;
      }
      var d = visible(s._a || a) ? "contents" : "none";
      if (s.style.display !== d) s.style.display = d;
    }
  }
  var attente = false;
  function planifier() { if (attente) return; attente = true; requestAnimationFrame(function () { attente = false; verifierFin(); }); }
  function demarrerFin() {
    if (!FIN[jeu] || !document.body) return;
    new MutationObserver(planifier).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden", "class", "style"] });
    verifierFin();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", demarrerFin); else demarrerFin();
})();
