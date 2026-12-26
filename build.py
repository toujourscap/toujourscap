#!/usr/bin/env python3
"""Génère le site statique « Toujours cap ! » à partir des articles exportés de Wix."""
import json, os, re, shutil, unicodedata, html
from datetime import datetime

ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, "site")
WIX = "https://static.wixstatic.com/media/"
SITE = "https://toujourscap.com"
SITE_NAME = "Toujours cap !"
DEFAULT_IMAGE = "/images/accueil/saut-toujours-cap-titre.jpg"
# Auteur affiché à Google (prénom seulement)
AUTEUR = {"@type": "Person", "name": "Toujours cap !", "jobTitle": "Enseignant spécialisé", "url": "https://toujourscap.com/qui-suis-je/"}
SITEMAP = []  # (chemin, date de modification)
TITRES = {}  # chemin → titre de la page
# Logo en bandeau, intégré directement dans la page pour profiter de la police Fraunces.
LOGO_BANDEAU = re.sub(r"\s*<!--.*?-->", "", open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "assets", "logo-bandeau.svg")).read().strip()).replace(
    '<svg ', '<svg class="logo-bandeau" aria-hidden="true" focusable="false" ', 1).replace(' role="img" aria-label="Toujours cap !"', "")


def _version(nom):
    """Empreinte du fichier, ajoutée à l'URL pour que les navigateurs prennent toujours la dernière version."""
    import hashlib
    return hashlib.md5(open(os.path.join(ROOT, "assets", nom), "rb").read()).hexdigest()[:8]


CSS_V = _version("style.css")

# Mesure d'audience de chaque page (voir functions/api/vue.js) : page vue, provenance, puis temps passé (onglet visible).
# « tc_vu » : simple repère « déjà venu » dans le navigateur, sans identifiant.
VUE_JS = ("(function(){try{var B=function(m){navigator.sendBeacon('/api/vue',JSON.stringify(m))},"
          "v=Math.random().toString(36).slice(2,12),n=null,u='';"
          "try{n=!localStorage.getItem('tc_vu');localStorage.setItem('tc_vu','1')}catch(e){}"
          "try{u=new URLSearchParams(location.search).get('utm_source')||''}catch(e){}"
          "B({p:location.pathname,r:document.referrer,u:u,v:v,n:n,a:/Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>1?1:0});"
          "var t=0,d=document.visibilityState=='visible'?Date.now():0,s=0;"
          "var f=function(){if(d){t+=Date.now()-d;d=0}var x=Math.round(t/1000);if(x>s){s=x;B({v:v,t:x})}};"
          "document.addEventListener('visibilitychange',function(){if(document.visibilityState=='visible')d=Date.now();else f()});"
          "addEventListener('pagehide',f);"
          # filet de sécurité si la page se ferme sans prévenir : envoi à 10 s, 30 s, 1, 2, 5, 10, 20 et 30 min visibles
          "var P=[10,30,60,120,300,600,1200,1800];setInterval(function(){var x=Math.round((t+(d?Date.now()-d:0))/1000);"
          "if(P.length&&x>=P[0]){while(P.length&&x>=P[0])P.shift();if(x>s){s=x;B({v:v,t:x})}}},5000)"
          "}catch(e){}})()")
JS_V = _version("commentaires.js")
# Lien de paiement pour l'encart « Offrir un café » (page Qui suis-je ?). Vide = encart masqué.
DON_URL = ""
# Bouton Ko-fi sur la page Qui suis-je ? (mettre True pour le réafficher)
KOFI_ACTIF = True
KOFI_HTML = """  <div class="kofi"><script type='text/javascript' src='https://storage.ko-fi.com/cdn/widget/Widget_2.js'></script><script type='text/javascript'>kofiwidget2.init('Offrir un café ☕', '#72a4f2', 'Z5K629G818');kofiwidget2.draw();</script></div>
"""
JACKPOT_URL = "https://b0bbbd46-7a7a-40c3-ab1e-0aebb386faeb.filesusr.com/html/5e2b25_648fdee2fa523d3b1c131a04e3d6b955.html"

CATS = {
    "cercle-conteur": {"name": "Langage oral", "desc": "Outils et contes pour mener des cercles conteurs en GS et CP.", "domain": "francais"},
    "lecture": {"name": "Lecture", "desc": "Jeux et outils numériques pour lire plus vite et avec plaisir au CP et au CE1 : sons, syllabes, mots, phrases, tachistoscope et téléprompteurs.", "domain": "francais"},
    "comprehension": {"name": "Compréhension", "desc": "Jeux pour comprendre ce qu'on lit ou ce qu'on entend, du CP au CE2 : devinettes, enquêtes dans un texte, contes à écouter et à lire.", "domain": "francais"},
    "etude-langue": {"name": "Étude de la langue", "desc": "Jeux et outils pour travailler l'orthographe, la grammaire, la conjugaison et le vocabulaire au cycle 2 : dictées, mots à retenir, machine à conjuguer.", "domain": "francais"},
    "ecriture": {"name": "Encodage, production d'écrits, copie", "desc": "Jeux pour écrire au cycle 2 : encoder les mots entendus, copier sans erreur et produire ses propres phrases.", "domain": "francais"},
    "numeration": {"name": "Numération", "desc": "Jeux et activités pour lire, écrire, dire et comparer les nombres au cycle 2 : dizaines et unités, tableau des nombres, plus grand ou plus petit, fractions.", "domain": "maths"},
    "problemes": {"name": "Résolution de problèmes", "desc": "Jeux pour apprendre à résoudre des problèmes au CP et au CE1 : lire l'énoncé, se représenter la situation, choisir l'opération, trouver la réponse.", "domain": "maths"},
    "maitre-e": {"name": "Enseignant spécialisé à dominante pédagogique (Maître E)", "desc": "Synthèses de recherche et pistes pratiques pour l'aide pédagogique spécialisée en RASED (maître E) : difficultés d'apprentissage, analyse de la lecture, prévention.", "domain": "divers"},
    "metacognition": {"name": "Métacognition", "desc": "Jeux pour aider les élèves à réfléchir à leur façon d'apprendre : nommer les attitudes qui aident, vérifier, demander de l'aide, apprendre de ses erreurs.", "domain": "divers"},
    "memorisation": {"name": "Mémorisation", "desc": "Ressources pour aider les élèves à comprendre comment fonctionne leur mémoire et à apprendre leurs leçons efficacement.", "domain": "divers"},
    "methode": {"name": "Méthode", "desc": "Des modes d'emploi à donner aux élèves et aux familles pour apprendre efficacement : dictée, leçons, mots à retenir.", "domain": "divers"},
    "evaluations": {"name": "Évaluations", "desc": "Des évaluations à faire passer à un élève du cycle 2, avec l'enseignant ou en autonomie, avec un compte rendu écrit à la fin.", "domain": "divers"},
    "calcul": {"name": "Calcul", "desc": "Jeux pour automatiser le calcul mental au cycle 2 : tables d'addition et de multiplication, additions et soustractions jusqu'à 1000.", "domain": "maths"},
}
# Jeux de lecture : compétence travaillée (filtres de la page Lecture) et repères affichés sur les vignettes.
# Dans posts.json, chaque jeu porte un champ "jeu" :
#   {"competence": "sons-syllabes" (ou une liste : ["sons-syllabes", "mots"]), "niveaux": ["CP"], "joueurs": "2 joueurs", "supports": ["ecran", "imprimable", "projetable"]}
COMPETENCES = {
    "discrimination-visuelle": "Discrimination visuelle",
    "sons": "Sons",
    "sons-syllabes": "Syllabes",
    "mots": "Mots",
    "phrases-textes": "Phrases",
    "comprehension": "Compréhension",
    "fluence": "Fluence",
    # Jeux de calcul (onglets de la page Calcul)
    "addition": "Addition",
    "soustraction": "Soustraction",
    "multiplication": "Multiplication",
}
def comps(q):
    """Compétences d'un jeu : "competence" peut être une chaîne ou une liste (un jeu dans plusieurs filtres)."""
    c = (q.get("jeu") or {}).get("competence")
    return [c] if isinstance(c, str) else list(c or [])


SUPPORTS = {"ecran": ("🖥️", "À l'écran"), "imprimable": ("🖨️", "À imprimer"), "projetable": ("📽️", "Projetable"),
            "plusieurs-ecrans": ("📱", "Plusieurs écrans"),  # ajouté tout seul aux jeux qui utilisent /api/salle
            "micro": ("🎤", "Avec le micro")}  # ajouté tout seul aux jeux qui écoutent l'élève (getUserMedia, SpeechRecognition)
ORDRE_SUPPORTS = ["projetable", "imprimable", "ecran", "plusieurs-ecrans", "micro"]  # branches « Par support » du catalogue
CAT_IDS = {"99949fe7-71e5-42b1-bfde-2cc31c2dac61": "cercle-conteur", "4508e272-b88b-42c8-a68d-b55e8afea67b": "numeration"}

# Images rapatriées localement (identifiant Wix -> chemin sur le site)
LOCAL_IMAGES = {
    "5e2b25_8e1e3a5e38e34c2e87be88227464213b~mv2.jpg": "/images/radis/01-graine.jpg",
    "5e2b25_2a7ef24cb4b04b92bc0f97af5a4647fc~mv2.jpg": "/images/radis/02-radis-geant.jpg",
    "5e2b25_eef56e7531914e43a4d6815921dc9cad~mv2.jpg": "/images/radis/03-papi.jpg",
    "5e2b25_60baf114cf9e47c7abc67d1132765c74~mv2.jpg": "/images/radis/04-mamie.jpg",
    "5e2b25_cf0a9f31e4024e3598c38d177a035852~mv2.jpg": "/images/radis/05-petite-fille.jpg",
    "5e2b25_da49de5ef5ea4abea3d3d75926444dd2~mv2.jpg": "/images/radis/06-chien.jpg",
    "5e2b25_a46eda32a3894ae3a428f84cdf200631~mv2.jpg": "/images/radis/07-chat.jpg",
    "5e2b25_a8791a9d613648e6918ec94bdb9c01f5~mv2.jpg": "/images/radis/08-souris.jpg",
    "5e2b25_5f68ac9bbc6a4c68a532937c9eab83cb~mv2.jpg": "/images/radis/09-tout-le-monde-tombe.jpg",
    "5e2b25_651e0f1b36634860b8a30def4faf8eef~mv2.jpg": "/images/radis/10-soupe.jpg",
    "5e2b25_3bc9778b15314e008890c72950529f64~mv2.png": "/images/puissance-4/sons-simples.jpg",
    "5e2b25_b3ca1bf1b2174c1dbb4fcfda4f2383a1~mv2.png": "/images/puissance-4/sons-complexes.jpg",
}


def img_url(ref):
    """Renvoie l'image locale si elle a été rapatriée, sinon l'URL Wix."""
    key = ref.replace(WIX, "")
    return LOCAL_IMAGES.get(key) or (ref if ref.startswith("http") else WIX + ref)


MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"]


def ascii_slug(s):
    s = s.replace("œ", "oe").replace("Œ", "oe")
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def fr_date(iso):
    d = datetime.fromisoformat(iso.replace("Z", "+00:00"))
    return f"{d.day} {MONTHS[d.month - 1]} {d.year}"


_GIT = {}


def date_git(rel):
    """Date du dernier commit qui a modifié un fichier du dépôt (None si clone superficiel ou sans git)."""
    import subprocess
    if "shallow" not in _GIT:
        try:
            _GIT["shallow"] = subprocess.run(["git", "-C", ROOT, "rev-parse", "--is-shallow-repository"], capture_output=True, text=True).stdout.strip() != "false"
        except Exception:
            _GIT["shallow"] = True
    if _GIT["shallow"]:
        return None
    if rel not in _GIT:
        try:
            _GIT[rel] = subprocess.run(["git", "-C", ROOT, "log", "-1", "--format=%cI", "--", rel], capture_output=True, text=True).stdout.strip() or None
        except Exception:
            _GIT[rel] = None
    return _GIT[rel]


def meta_desc(s, n=158):
    """Coupe une description trop longue au dernier mot entier."""
    s = " ".join((s or "").split())
    if len(s) <= n:
        return s
    return s[:n].rsplit(" ", 1)[0].rstrip(" ,;:.") + "…"


TOOL_CANON = {}  # page d'outil autonome -> page de référence


def esc(s):
    return html.escape(s or "", quote=True)


# ---------- Jeu intégré, avec un seul bouton « Plein écran » bien visible au-dessus ----------
PLEIN_ECRAN_JS = """<script>
/* Plein écran « verrouillé » : le jeu reste fixé à l'écran même après une mauvaise manipulation
   (glisser du bord, bouton retour, tirer vers le bas pour recharger…). Seul « ✕ Quitter le jeu » le referme. */
function pleinEcran(b){
  var e = b.closest('.embed');
  if (!e.classList.contains('jeu-fixe')) {
    e.classList.add('jeu-fixe'); document.documentElement.classList.add('jeu-ouvert');
    try { history.pushState({ jeuFixe: 1 }, ''); } catch (er) {}
  }
  var req = e.requestFullscreen || e.webkitRequestFullscreen;
  if (req) { try { var p = req.call(e);
    // Sur tablette : passer en paysage, même si la rotation automatique est bloquée (Android)
    var paysage = function () { try { var o = screen.orientation; if (o && o.lock) o.lock('landscape').catch(function () {}); } catch (er) {} };
    if (p && p.then) p.then(paysage, function () {}); else paysage();
  } catch (er) {} }
  // iPhone : pas de vrai plein écran, le jeu occupe quand même toute la fenêtre
}
function quitterJeu(b){
  var e = b.closest('.embed');
  if (!confirm('Quitter le jeu ?')) return;
  e.classList.remove('jeu-fixe'); document.documentElement.classList.remove('jeu-ouvert');
  var x = document.exitFullscreen || document.webkitExitFullscreen;
  if ((document.fullscreenElement || document.webkitFullscreenElement) && x) try { x.call(document); } catch (er) {}
  if (history.state && history.state.jeuFixe) history.back();
}
/* Barre au-dessus du jeu : lien vers la tour de contrôle, montré seulement pour les jeux qui notent leurs résultats (tour-de-controle.js). */
function tdcBarres(){
  document.querySelectorAll('.embed').forEach(function (e) {
    var f = e.querySelector('iframe'), t = e.querySelector('.embed-tdc');
    if (!f || !t) return;
    var T = null, w = null; try { w = f.contentWindow; T = w && w.TDC; } catch (er) {}
    t.hidden = !(T && T.quiJoue && !w.TDC_SANS_UI && T.jeu !== 'la-tour-de-controle');
  });
}
document.querySelectorAll('.embed iframe').forEach(function (f) { if (!f.dataset.tdc) { f.dataset.tdc = 1; f.addEventListener('load', tdcBarres); } });
if (!window.jeuFixeOk) {
  window.jeuFixeOk = 1;
  addEventListener('pageshow', tdcBarres);
  // Bouton ou geste « retour » pendant le jeu : on reste sur le jeu
  addEventListener('popstate', function () {
    if (document.querySelector('.jeu-fixe')) try { history.pushState({ jeuFixe: 1 }, ''); } catch (er) {}
  });
  // Rechargement ou fermeture par erreur pendant le jeu : le navigateur demande confirmation
  addEventListener('beforeunload', function (ev) {
    if (document.querySelector('.jeu-fixe')) { ev.preventDefault(); ev.returnValue = ''; }
  });
}
</script>"""


# Jeux publiés sous deux noms à partir d'un seul fichier (le jeu se règle d'après son nom)
COPIES = {"le-puzzle-magique-des-multiplications.html": "le-puzzle-magique-des-additions.html"}


def embed(src, height, title, lazy=False, large=False):
    # Pas d'empreinte ?v= dans l'adresse (Google y voyait des doublons) : le fichier _headers
    # demande au navigateur de revérifier les jeux à chaque visite.
    # hauteur "ecran" : le jeu prend la hauteur de la fenêtre (sous le menu) et s'y adapte, sans défilement
    style = "height:calc(100vh - 84px);min-height:460px;max-height:1000px" if str(height) == "ecran" else f"height:{int(height)}px"
    return (f'<div class="embed{" embed-large" if large else ""}"><div class="embed-bar">'
            '<a class="embed-tdc" href="/post/la-tour-de-controle/" hidden>📡 Tour de contrôle</a><button class="btn embed-fs" type="button" onclick="pleinEcran(this)">⛶ Plein écran</button><button class="embed-quitter" type="button" onclick="quitterJeu(this)">✕ Quitter le jeu</button></div>'
            f'<iframe src="{esc(src)}" style="{style}" title="{esc(title)}"{" loading=\"lazy\"" if lazy else ""} '
            f'allow="microphone; fullscreen" allowfullscreen></iframe></div>{PLEIN_ECRAN_JS}')


# ---------- Conversion Ricos -> HTML ----------
def text_node(n):
    td = n.get("textData", {})
    out = esc(td.get("text", "")).replace("\n", "<br>")
    for dec in td.get("decorations", []):
        t = dec["type"]
        if t == "BOLD":
            out = f"<strong>{out}</strong>"
        elif t == "ITALIC":
            out = f"<em>{out}</em>"
        elif t == "UNDERLINE":
            out = f"<u>{out}</u>"
        elif t == "LINK":
            url = dec.get("linkData", {}).get("link", {}).get("url", "#")
            ext = '' if url.startswith("/") else ' target="_blank" rel="noopener"'  # liens internes : même onglet
            out = f'<a href="{esc(url)}"{ext}>{out}</a>'
    return out


# ---------- Contes du cercle conteur lus à voix haute (voix enregistrée dans /admin/studio) ----------
# Les paragraphes des parties « Le conte… » et « La formule… » reçoivent data-lire (texte dit) ;
# le studio lit /outils/contes-voix.json, la page joue les enregistrements avec voix.js.
CONTES_VOIX = []


def texte_brut(n):
    return "".join(c.get("textData", {}).get("text", "") if c.get("type") == "TEXT" else texte_brut(c) for c in n.get("nodes", []))


def a_lire(n, ctx):
    if not ctx.get("lire") or ctx.get("dans_li"):
        return ""
    t = re.sub(r"\s+", " ", texte_brut(n)).strip()
    if ctx["lire"] == "etapes":  # « Abandonnée — Pendant la cueillette… » : on ne dit pas le titre de l'étape
        m = re.match(r"^([^«—]{1,60}) — (.+)$", t)
        t = m.group(2) if m else t
    if not t:
        return ""
    ctx.setdefault("lus", []).append(t)
    if ctx["lire"] == "formule":  # seule la formule elle-même (studio), pas l'explication qui suit ; pas dans le bouton Écouter
        ctx["lire"] = None
        return f' data-lire="{esc(t)}"'
    return f' class="conte-lu" data-lire="{esc(t)}"'


LECTEUR_CONTE = """<style>.conte-ici { background: #fff4d6; border-radius: 6px; box-shadow: 0 0 0 6px #fff4d6; }</style>
<p class="btn-wrap conte-ecoute"><button type="button" class="btn" id="conte-ecoute">🔊 Écouter le conte</button></p>
<script>
(function () {
  var b = document.getElementById("conte-ecoute"), en = false, i = 0, prets = null;
  var ps = [];
  function fin() { en = false; b.textContent = "🔊 Écouter le conte"; ps.forEach(function (p) { p.classList.remove("conte-ici"); }); try { speechSynthesis.cancel(); } catch (e) {} }
  function dire() {
    if (!en) return;
    ps.forEach(function (p) { p.classList.remove("conte-ici"); });
    if (i >= ps.length) return fin();
    var p = ps[i++]; p.classList.add("conte-ici");
    var u = new SpeechSynthesisUtterance(p.getAttribute("data-lire")); u.lang = "fr-FR"; u.rate = 0.9;
    u.onend = function () { setTimeout(dire, 500); };
    speechSynthesis.speak(u);
  }
  // voix.js n'est chargé qu'au premier clic : aucune requête pour les visiteurs qui n'écoutent pas.
  function charger(ok) {
    if (prets) return prets.then(ok);
    prets = new Promise(function (r) {
      var s = document.createElement("script"); s.src = "/outils/voix.js"; s.onerror = r;
      s.onload = function () { var t = 0, k = setInterval(function () { if ((window.VoixSite && window.VoixSite.manifeste) || ++t > 20) { clearInterval(k); r(); } }, 100); };
      document.head.appendChild(s);
    });
    prets.then(ok);
  }
  if (!("speechSynthesis" in window)) { b.parentNode.remove(); return; }
  b.onclick = function () {
    if (en) return fin();
    ps = [].slice.call(document.querySelectorAll(".conte-lu"));  // le texte est placé après le bouton
    en = true; i = 0; b.textContent = "⏹ Arrêter";
    charger(dire);
  };
})();
</script>"""


def children(n, ctx):
    return "".join(render(c, ctx) for c in n.get("nodes", []))


def render(n, ctx):
    t = n.get("type")
    if t == "TEXT":
        return text_node(n)
    if t == "PARAGRAPH":
        inner = children(n, ctx)
        return f"<p{a_lire(n, ctx)}>{inner}</p>" if inner.strip() else ""
    if t == "HEADING":
        lvl = max(2, min(4, n.get("headingData", {}).get("level", 2)))
        return f"<h{lvl}>{children(n, ctx)}</h{lvl}>"
    if t == "BLOCKQUOTE":
        return f"<blockquote>{children(n, ctx)}</blockquote>"
    if t == "ORDERED_LIST":
        return f"<ol>{children(n, ctx)}</ol>"
    if t == "BULLETED_LIST":
        return f"<ul>{children(n, ctx)}</ul>"
    if t == "LIST_ITEM":
        ctx["dans_li"] = True
        inner = children(n, ctx)
        ctx["dans_li"] = False
        inner = re.sub(r"^<p>(.*)</p>$", r"\1", inner, flags=re.S) if inner.count("<p>") == 1 else inner
        return f"<li{a_lire(n, ctx)}>{inner}</li>"
    if t == "DIVIDER":
        return "<hr>"
    if t == "IMAGE":
        img = n.get("imageData", {})
        src = img.get("image", {}).get("src", {}).get("id") or img.get("image", {}).get("src", {}).get("url", "")
        if src:
            src = img_url(src)
        alt = img.get("altText") or ""
        cap = ""
        for c in n.get("nodes", []):
            if c.get("type") == "CAPTION":
                cap = children(c, ctx)
        cap = cap or esc(alt)
        alt = alt or html.unescape(re.sub(r"<[^>]+>", "", cap))  # à défaut, la légende sert de texte alternatif
        fig = f'<img src="{esc(src)}" alt="{esc(alt)}" loading="lazy">'
        return f"<figure>{fig}{f'<figcaption>{cap}</figcaption>' if cap else ''}</figure>"
    if t == "CAPTION":
        return ""
    if t == "NOTE":  # encadré d'avertissement (ex. navigateur requis)
        return f'<p class="note-nav" role="note">⚠️ {n["html"]}</p>'
    if t == "RAW_HTML":  # article rédigé directement en HTML (assets/articles/)
        return open(os.path.join(ROOT, "assets", "articles", n["file"])).read()
    if t == "BUTTON":
        b = n.get("buttonData", {})
        url = b.get("link", {}).get("url", "#")
        if url == JACKPOT_URL:
            url = "/outils/le-jackpot-des-contes.html"
        return f'<p class="btn-wrap"><a class="btn" href="{esc(url)}" target="_blank" rel="noopener">{esc(b.get("text", "Ouvrir"))}</a></p>'
    if t == "HTML":
        h = n.get("htmlData", {})
        height = h.get("containerData", {}).get("height", {}).get("custom", "700")
        if h.get("html"):
            name = f"{ctx['slug']}.html"
            with open(os.path.join(OUT, "outils", name), "w") as f:
                f.write(h["html"])
            src = f"/outils/{name}"
        else:
            src = "/outils/le-jackpot-des-contes.html" if h.get("url") == JACKPOT_URL else h.get("url", "")
        ctx.setdefault("tools", []).append(src)
        TOOL_CANON.setdefault(src, (f"/post/{ctx['slug']}/", ctx.get("excerpt", "")))
        # "large": true dans containerData -> le jeu déborde de la colonne de texte et prend la largeur de l'écran
        return embed(src, height, ctx.get("title") or "Outil interactif", lazy=True, large=h.get("containerData", {}).get("large", False))
    return children(n, ctx)



# ---------- Boîte aux lettres (avis anonymes ; mêmes clés que lib/avis.js) ----------
BAL_BESOINS = {"lecture": "Plus de jeux de lecture", "langue": "Orthographe, grammaire, dictée", "oral": "Langage oral, contes",
    "numeration": "Numération", "calcul": "Calcul", "problemes": "Résolution de problèmes", "evaluations": "Plus d'évaluations",
    "imprimer": "Plus de fiches à imprimer", "cycle3": "Plus pour le cycle 3", "maternelle": "Plus pour la maternelle",
    "ecrans": "Jeux à plusieurs écrans", "aide": "Des explications pour s'en servir"}
BAL_PROFILS = {"enseignant": "Enseignant(e)", "parent": "Parent", "aesh": "AESH, rééducateur, orthophoniste…", "eleve": "Élève", "autre": "Autre"}
BAL_HTML = """<section class="wrap narrow prose bal">
  <div class="bal-tete">
    <svg class="bal-boite" viewBox="0 0 160 170" aria-hidden="true">
      <rect x="74" y="92" width="12" height="74" rx="3" fill="#7a5a3a"/>
      <path d="M20 60 a40 40 0 0 1 80 0 v44 h-80z" fill="#1f6f5c"/>
      <path d="M100 60 a40 40 0 0 0 -40 -40 h60 a40 40 0 0 1 40 40 v44 h-60z" fill="#2b8a73"/>
      <rect x="28" y="70" width="64" height="10" rx="5" fill="#174f42"/>
      <g class="bal-lettre"><rect x="34" y="40" width="52" height="34" rx="3" fill="#fff" stroke="#e8835a" stroke-width="2"/><path d="M34 42 l26 18 l26 -18" fill="none" stroke="#e8835a" stroke-width="2"/></g>
      <g class="bal-drapeau"><rect x="140" y="40" width="5" height="50" fill="#555"/><rect x="140" y="40" width="22" height="14" fill="#e8835a"/></g>
    </svg>
    <div>
      <h1>La boîte aux lettres</h1>
      <p class="lead">Trois questions, une minute. Votre lettre reste anonyme&nbsp;: ni nom, ni e-mail.</p>
    </div>
  </div>
  <form id="bal" class="bal-form" novalidate>
    <fieldset>
      <legend>1. Avez-vous aimé le site&nbsp;? <span class="muted">(de 1 à 10)</span></legend>
      <div class="bal-notes" role="radiogroup" aria-label="Note de 1 à 10"></div>
      <p class="bal-smiley" aria-live="polite"></p>
    </fieldset>
    <fieldset>
      <legend>2. Qu'est-ce qui vous a plu&nbsp;? <span class="muted">(facultatif)</span></legend>
      <textarea id="bal-plu" maxlength="2000" rows="3" aria-label="Ce qui vous a plu" placeholder="Un jeu, une évaluation, le micro, les fiches à imprimer…"></textarea>
    </fieldset>
    <fieldset>
      <legend>3. De quoi auriez-vous besoin&nbsp;?</legend>
      <div class="bal-besoins"></div>
      <label for="bal-msg" class="bal-lab">Dites-le avec vos mots <span class="muted">(facultatif)</span></label>
      <textarea id="bal-msg" maxlength="2000" rows="4" placeholder="Un jeu, une évaluation, une fiche, un niveau… ou ce qui ne marche pas."></textarea>
    </fieldset>
    <fieldset>
      <legend>Vous êtes… <span class="muted">(facultatif)</span></legend>
      <div class="bal-profils"></div>
    </fieldset>
    <input type="text" name="site" class="bal-piege" tabindex="-1" autocomplete="off" aria-hidden="true">
    <p class="bal-err" role="alert"></p>
    <p><button class="btn" type="submit">📮 Poster ma lettre</button></p>
    <p class="muted small">N'écrivez ni nom ni information personnelle. Voir <a href="/confidentialite/">Confidentialité</a>.</p>
  </form>
  <div class="bal-merci" hidden>
    <h2>Merci, votre lettre est postée&nbsp;!</h2>
    <p>Elle sera lue avec attention. Les prochains jeux tiendront compte de vos besoins.</p>
    <p><a class="btn" href="/outils-pedagogiques/">Retour aux outils</a></p>
  </div>
</section>
<script>
(function(){
var B=__BESOINS__,P=__PROFILS__,f=document.getElementById("bal"),t0=Date.now(),note=0;
var notes=f.querySelector(".bal-notes"),sm=f.querySelector(".bal-smiley"),err=f.querySelector(".bal-err");
var S=["","😞 Pas du tout","😟","🙁","😐 Bof","🙂 Moyen","🙂","😊 Bien","😃","😍","🤩 J'adore !"];
for(var i=1;i<=10;i++){var b=document.createElement("button");b.type="button";b.textContent=i;b.setAttribute("role","radio");b.setAttribute("aria-checked","false");
b.style.setProperty("--h",Math.round((i-1)*12));b.onclick=(function(n){return function(){note=n;
[].forEach.call(notes.children,function(x,k){x.setAttribute("aria-checked",k+1===n?"true":"false")});sm.textContent=S[n];err.textContent=""}})(i);notes.appendChild(b)}
function cases(box,obj,type,nom){for(var k in obj){var l=document.createElement("label");l.className="bal-case";
l.innerHTML='<input type="'+type+'" name="'+nom+'" value="'+k+'"> <span>'+obj[k]+'</span>';box.appendChild(l)}}
cases(f.querySelector(".bal-besoins"),B,"checkbox","besoins");cases(f.querySelector(".bal-profils"),P,"radio","profil");
var ref="";try{ref=new URL(document.referrer).hostname===location.hostname?new URL(document.referrer).pathname:""}catch(e){}
f.onsubmit=function(e){e.preventDefault();if(!note){err.textContent="Choisissez d'abord une note de 1 à 10.";return}
var bt=f.querySelector("button[type=submit]");bt.disabled=true;
var d={note:note,message:f.querySelector("#bal-msg").value,plu:f.querySelector("#bal-plu").value,site:f.site.value,t:t0,page:ref,
besoins:[].map.call(f.querySelectorAll("[name=besoins]:checked"),function(x){return x.value}),
profil:(f.querySelector("[name=profil]:checked")||{}).value||""};
fetch("/api/avis",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(d)})
.then(function(r){return r.json().catch(function(){return{erreur:"Le serveur n'a pas pu répondre (erreur "+r.status+")."}})})
.then(function(j){if(j.erreur){err.textContent=j.erreur;bt.disabled=false;return}
document.querySelector(".bal").classList.add("postee");setTimeout(function(){f.hidden=true;document.querySelector(".bal-merci").hidden=false},900)})
.catch(function(){err.textContent="Pas de connexion. Réessayez dans un instant.";bt.disabled=false})};
})();
</script>"""


BAL_ENCART = """<a class="bal-encart" href="/boite-aux-lettres/">
    <span class="bal-encart-ico" aria-hidden="true">📮</span>
    <span><strong>La boîte aux lettres</strong><br>Avez-vous aimé le site&nbsp;? Qu'est-ce qui vous a plu&nbsp;? De quoi auriez-vous besoin&nbsp;? <span class="muted">Une minute, anonyme.</span></span>
    <span class="btn">Donner mon avis</span>
  </a>"""

# ---------- Gabarit ----------
NAV = [("/", "Accueil"), ("/outils-pedagogiques/", "Outils pédagogiques"), ("/francais/", "Français"),
       ("/maths/", "Maths"), ("/divers/", "Divers"), ("/evaluations/", "Évaluations"), ("/enseignants/", "Enseignants"), ("/qui-suis-je/", "Qui suis-je ?")]


DOM_NOMS = {"francais": "Français", "maths": "Maths", "divers": "Divers"}


FONDS = {"/": "lac-foret", "/francais/": "canopee", "/maths/": "riviere", "/blog/": "cascade",
    "/outils-pedagogiques/": "lac-brume", "/divers/": "vagues", "/evaluations/": "cascade", "/enseignants/": "lac-foret"}


def page(title, body, active="", desc="", og_image="", og_type="website", jsonld=None, noindex=False):
    fond = FONDS.get(active, "canopee")
    nav = "".join(f'<a href="{h}"{" aria-current=\"page\"" if h == active else ""}>{l}</a>' for h, l in NAV)
    full_title = f"{title} | Toujours cap !" if title != "Toujours cap !" else "Toujours cap ! Jeux et outils pédagogiques, cycles 2 et 3"
    desc = meta_desc(desc) or "Jeux et outils pédagogiques gratuits, sans publicité, pour les cycles 2 et 3 (GS au CM2), en classe ou à la maison : lecture, contes, numération, calcul."
    og_image = og_image or DEFAULT_IMAGE
    if og_image.startswith("/"):
        og_image = SITE + og_image
    robots = '<meta name="robots" content="noindex">\n' if noindex else ""
    ld = "".join(f'<script type="application/ld+json">{json.dumps(j, ensure_ascii=False)}</script>\n' for j in (jsonld or []))
    return f"""<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(full_title)}</title>
<meta name="description" content="{esc(desc)}">
{robots}<link rel="canonical" href="__CANONICAL__">
<meta property="og:type" content="{og_type}">
<meta property="og:locale" content="fr_FR">
<meta property="og:url" content="__CANONICAL__">
<meta property="og:title" content="{esc(full_title)}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:site_name" content="Toujours cap !">
<meta property="og:image" content="{esc(og_image)}">
<meta name="twitter:card" content="summary_large_image">
{ld}<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/logo.png">
<link rel="stylesheet" href="/fonts/polices.css">
<link rel="stylesheet" href="/style.css?v={CSS_V}">
</head>
<body class="fond fond-{fond}">
<header class="site-header">
  <div class="wrap header-inner">
    <a class="logo" href="/" aria-label="Toujours cap ! Accueil">{LOGO_BANDEAU}</a>
    <button class="menu-toggle" aria-expanded="false" aria-controls="nav" onclick="this.setAttribute('aria-expanded', document.getElementById('nav').classList.toggle('open'))">Menu</button>
    <nav id="nav" class="nav">{nav}<a class="nav-admin" href="/admin/commentaires" hidden>🔒 Admin</a></nav>
    <a class="tc-cadre" href="/outils-pedagogiques/#tri" title="Trouver un article par niveau ou par catégorie"><span aria-hidden="true">🔎</span> <span class="tc-txt">Trouver un article</span></a>
    <script>if(document.cookie.indexOf("tc_moi=1")>-1)document.querySelector(".nav-admin").hidden=false</script>
  </div>
</header>
<main>
{body}
</main>
<footer class="site-footer">
  <div class="wrap">
{"" if active == "/boite-aux-lettres/" or noindex else '<div class="bal-bas">' + BAL_ENCART + '</div>'}
    <p><strong>Toujours cap&nbsp;!</strong> — ressources pédagogiques pour les cycles 2 et 3.</p>
    <p class="muted">© {datetime.now().year} Toujours cap&nbsp;! — Contenus sous licence <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/deed.fr" rel="license noopener" target="_blank">CC BY-NC-SA 4.0</a> : libres pour la classe, avec mention de la source, sans usage commercial (sauf <a href="/confidentialite/#credits">photos, illustrations et polices signalées</a>).</p>
    <p class="muted"><a href="/confidentialite/">Confidentialité et mentions légales</a></p>
  </div>
</footer>
<script>{VUE_JS}</script>
</body>
</html>
"""


def reperes(p):
    """Niveaux, nombre de joueurs et supports d'un jeu de lecture."""
    j = p.get("jeu")
    if not j:
        return ""
    items = [f'<span class="niv">{esc(n)}</span>' for n in j.get("niveaux", [])]
    if j.get("joueurs"):
        items.append(f'<span>👥 {esc(j["joueurs"])}</span>')
    items += [f'<span title="{t}">{ic} {t}</span>' for k in j.get("supports", []) for ic, t in [SUPPORTS[k]]]
    return '<div class="reperes">' + "".join(items) + "</div>"


def card(p):
    img = f'<img src="{esc(p["cover"])}" alt="{esc(p["title"])}" loading="lazy">' if p["cover"] else f'<div class="card-ph">{esc(p["title"][:1])}</div>'
    cat = CATS[p["cat"]]["name"] if p["cat"] else ""
    cs = comps(p)
    comp = " ".join(cs)
    if cs:
        cat = " · ".join(COMPETENCES[c] for c in cs)
    return f"""<a class="card" href="/post/{p['slug']}/"{f' data-comp="{comp}"' if comp else ''}>
  <div class="card-img">{img}</div>
  <div class="card-body">
    {f'<span class="chip">{cat}</span>' if cat else ''}
    <h3>{esc(p['title'])}</h3>
    <p>{esc(p['excerpt'])}</p>
    {reperes(p)}
    <span class="muted small">{p['date_fr']}</span>
  </div>
</a>"""


def comments(p):
    """Section commentaires (modérés, voir functions/). Masquée par le script si le service ne répond pas."""
    return f"""<section class="wrap narrow comments" id="commentaires" data-page="{esc(p['slug'])}" hidden>
  <h2>Vos commentaires</h2>
  <div class="com-liste"></div>
  <form class="com-form">
    <p class="muted small">Une question, une idée, un retour d'expérience en classe ? Votre message sera publié après relecture.</p>
    <label>Prénom ou pseudo<input name="nom" maxlength="60" required autocomplete="nickname"></label>
    <label>Message<textarea name="message" rows="5" maxlength="3000" required></textarea></label>
    <label class="com-piege" aria-hidden="true" style="position:absolute;left:-9999px">Site web<input name="site" tabindex="-1" autocomplete="off"></label>
    <button class="btn" type="submit">Envoyer</button>
    <p class="com-etat" role="status"></p>
  </form>
</section>
<script src="/commentaires.js?v={JS_V}" defer></script>"""


# Page Parents : (titre de la section, phrase d'explication, articles dans l'ordre)
PARENTS_BESOINS = [
    ("Reconnaître les sons et lire des syllabes", "Pour l'enfant qui débute (GS, CP) ou qui hésite encore sur « ba, bi, bo » et les sons comme « ou », « on », « ch ».",
     ["le-sous-marin-des-syllabes", "les-fusees-des-syllabes", "la-minute-des-syllabes", "le-chemin-des-sons", "le-dragon-qui-a-avale-les-sons", "les-lanternes-des-sons", "le-petit-train-des-sons", "le-moulin-a-lire", "ma-premiere-bd", "la-fabrique-des-mots", "les-cristaux-de-la-planete-sonora", "puissance-4-syllabiques"]),
    ("Confondre b, d, p, q", "Des jeux courts pour bien regarder les lettres et ne plus les mélanger.",
     ["la-roue-du-magicien", "les-fleches-de-robin"]),
    ("Confondre f et v, p et b, ch et j", "Il entend mal la différence entre deux sons proches et écrit « vleur » pour « fleur »&nbsp;? Un jeu d'écoute, main sur la gorge.",
     ["le-papillon-et-l-abeille"]),
    ("Lire les mots plus vite", "Pour que la lecture des mots devienne automatique, sans tout déchiffrer.",
     ["les-formules-du-sorcier", "lecture-rapide-de-mots-tachistoscope"]),
    ("Lire des phrases avec fluidité", "Lire à voix haute, avec le bon rythme, des phrases puis des textes.",
     ["teleprompteur-de-lecture", "teleprompteur-a-l-ecoute", "images-du-quotidien", "la-phrase-en-desordre"]),
    ("Comprendre ce qu'il lit", "Il lit les mots mais ne sait pas raconter ce qu'il a lu&nbsp;? Ces jeux posent des questions sur le texte.",
     ["ca-va-ou-ca-cloche", "les-devinettes-de-la-foret", "le-chateau-des-detectives", "la-bibliotheque-des-contes"]),
    ("Apprendre sa dictée et l'orthographe", "Une méthode simple pour préparer la dictée de la semaine, et des jeux pour les règles et la conjugaison.",
     ["apprendre-sa-dictee-methode-de-la-feuille-pliee", "la-dictee-de-la-feuille-pliee", "la-dictee-a-trous", "redis-la-regle", "le-kiosque-des-mots", "la-machine-a-conjuguer", "qui-fait-quoi"]),
    ("Lire et comprendre les nombres", "Lire, écrire et comparer les nombres, comprendre les dizaines et les fractions.",
     ["la-ferme-des-dix-oeufs", "la-tour-des-nombres", "le-chateau-des-nombres", "le-crocodile-glouton", "le-bal-masque-des-nombres", "les-nombres-farceurs", "le-pont-des-nombres", "les-noisettes-de-l-ecureuil", "la-chasse-au-tresor-des-nombres", "la-pizzeria-des-fractions"]),
    ("Apprendre les tables d'addition et calculer", "Les doubles, les compléments à 10, le calcul mental, les additions et les soustractions posées.",
     ["les-jumeaux-des-doubles", "la-grande-roue-des-complements", "la-course-des-additions", "la-course-des-soustractions", "le-tape-taupe-des-additions", "l-atelier-des-barres", "les-additions-en-colonne", "les-soustractions-en-colonne"]),
    ("Apprendre les tables de multiplication", "Réviser les tables en s'amusant, puis poser les multiplications.",
     ["la-course-des-multiplications", "le-puzzle-magique-des-multiplications", "les-multiplications-en-colonne"]),
    ("Résoudre des problèmes", "Comprendre l'énoncé, choisir le bon calcul, compter la monnaie.",
     ["le-secret-de-la-pyramide", "le-jour-du-marche"]),
    ("Apprendre ses leçons", "Comprendre comment fonctionne la mémoire et suivre ses progrès d'un jeu à l'autre.",
     ["les-explorateurs-du-cerveau", "la-tour-de-controle"]),
]

SLUGS_PARENTS = {s for _, _, lst in PARENTS_BESOINS for s in lst}

PARENTS_ICONES = {"Reconnaître les sons et lire des syllabes": "🔤", "Confondre b, d, p, q": "🔍", "Confondre f et v, p et b, ch et j": "👂", "Lire les mots plus vite": "⚡",
    "Lire des phrases avec fluidité": "📖", "Comprendre ce qu'il lit": "💡", "Apprendre sa dictée et l'orthographe": "✏️",
    "Lire et comprendre les nombres": "🔢", "Apprendre les tables d'addition et calculer": "➕", "Apprendre les tables de multiplication": "✖️",
    "Résoudre des problèmes": "🧩", "Apprendre ses leçons": "🧠"}

FILTRES_JS = """<script>
document.querySelectorAll('.filtres button').forEach(function (b) {
  b.addEventListener('click', function () {
    var f = b.dataset.f;
    document.querySelectorAll('.filtres button').forEach(function (x) {
      x.classList.toggle('active', x === b); x.setAttribute('aria-pressed', x === b);
    });
    var n = 0;
    document.querySelectorAll('.grid .card[data-comp]').forEach(function (c) {
      c.hidden = !!f && c.dataset.comp.split(' ').indexOf(f) < 0;
      if (!c.hidden) n++;
    });
    var v = document.querySelector('.filtres-vide');
    if (v) v.hidden = n > 0;
  });
});
</script>"""


# Précision affichée sous l'introduction de la page Langage oral
NOTE_CC = ""


# Encadré sous l'introduction de la page Lecture
NOTE_LECTURE = """"""


# Arborescence de la page Outils pédagogiques : tri des articles par niveau ou par catégorie
NIVEAUX_ARBRE = ["GS", "CP", "CE1", "CE2", "CM1", "CM2"]
DOMAINES = [("francais", "Français"), ("maths", "Maths"), ("divers", "Divers")]


POUR_ENSEIGNANTS = {"ce-que-le-site-propose-aux-enseignants"}  # articles réservés aux adultes


def niveaux_de(p):
    """Niveaux d'un article : ceux du jeu, sinon ceux de sa rubrique (contes : GS-CP ; Maître E : enseignants)."""
    if p.get("slug") in POUR_ENSEIGNANTS:
        return ["Enseignants"]
    n = (p.get("jeu") or {}).get("niveaux") or {"cercle-conteur": ["GS", "CP"], "maitre-e": ["Enseignants"]}.get(p["cat"], ["CP", "CE1"])
    # tous les articles « Divers » servent aussi aux enseignants
    if CATS.get(p.get("cat"), {}).get("domain") == "divers" and "Enseignants" not in n:
        n = list(n) + ["Enseignants"]
    return n


def ordre_niveaux(lst):
    """Rubriques : articles du plus petit niveau (GS) au plus grand (CM2), puis « Enseignants ».
    Épinglés toujours en tête ; à niveaux égaux, l'ordre précédent est gardé (tri stable)."""
    rang = lambda q: sorted(NIVEAUX_ARBRE.index(n) if n in NIVEAUX_ARBRE else 99 for n in niveaux_de(q))
    return sorted(lst, key=lambda q: (not q.get("epingle"), rang(q)))


SUPPORTS_AUTO = {"plusieurs-ecrans": ("/api/salle",), "micro": ("getUserMedia", "SpeechRecognition")}


def supports_auto(nodes):
    """Supports repérés dans le code des jeux de l'article : plusieurs écrans (/api/salle), micro."""
    trouves = []
    for n in nodes:
        u = (n.get("htmlData") or {}).get("url", "")
        if not u.startswith("/outils/"):
            continue
        b = os.path.basename(u)
        b = COPIES.get(b, b)
        f = os.path.join(ROOT, "assets", b if b.endswith(".html") else b + ".html")
        if os.path.exists(f):
            code = open(f, encoding="utf-8").read()
            trouves += [k for k, mots in SUPPORTS_AUTO.items() if k not in trouves and any(m in code for m in mots)]
    return trouves


# Tableau « Outils à imprimer » (/outils-a-imprimer/) : ce que chaque article permet d'imprimer est repéré
# tout seul dans le code de ses jeux et dans ses fichiers PDF. Un nouvel outil y apparaît donc sans rien faire.
# Pour corriger une étiquette à la main : "imprimer": ["Jeu de cartes", …] dans le champ "jeu" de posts.json.
# Compétences travaillées : "competences": "…" dans l'article de posts.json (à remplir pour chaque nouvel outil).
A_IMPRIMER = [  # (mots repérés dans le code du jeu, étiquette affichée) — dans l'ordre d'affichage
    (("DocEcrit.cartes", "Cartes à imprimer", "Jeu de cartes à imprimer"), "Jeu de cartes"),
    (("Fiche d'exercices", "Fiche à imprimer", "fiches à imprimer", "Fiche des virelangues", "Imprimer la fiche", "Imprimer mes phrases"), "Fiche d'exercices"),
    (("Imprimer texte + questions",), "Texte et questions"),
    (("Imprimer un puzzle",), "Puzzle à découper"),
    (("-a-imprimer",), "Version papier"),
    (("Document à imprimer", "Document de passation papier", "Documents papier"), "Document d'évaluation"),
    (('titre:"Bilan', "Bilan à imprimer"), "Bilan de la partie"),
]
PDF_NOMS = [("cartes", "Jeu de cartes"), ("diaporama", "Diaporama"), ("version-papier", "Version papier"), ("grille", "Grille")]


def imprimables(p):
    """Ce qu'on peut imprimer dans un article : [(étiquette, lien du PDF ou "")]."""
    codes, pdfs = [], []
    for n in p["nodes"]:
        u = (n.get("htmlData") or {}).get("url", "")
        if u.startswith("/outils/"):
            b = os.path.basename(u)
            b = COPIES.get(b, b)
            f = os.path.join(ROOT, "assets", b if b.endswith(".html") else b + ".html")
            if os.path.exists(f):
                codes.append(open(f, encoding="utf-8").read())
        elif n.get("type") == "RAW_HTML":
            f = os.path.join(ROOT, "assets", "articles", n["file"])
            if os.path.exists(f):
                pdfs += re.findall(r'href="(/fichiers/[^"?]+\.pdf)', open(f, encoding="utf-8").read())
    pdfs += re.findall(r'(/fichiers/[^"?\\ ]+\.pdf)', json.dumps(p["nodes"]))
    code = re.sub(r"titre\s*:\s*", "titre:", "".join(codes))
    manuel = (p.get("jeu") or {}).get("imprimer")
    res = [(t, "") for t in manuel] if manuel else [(t, "") for mots, t in A_IMPRIMER if any(m in code for m in mots)]
    for f in dict.fromkeys(pdfs):
        if os.path.exists(os.path.join(ROOT, "assets", f.lstrip("/"))):
            res.append((next((t for k, t in PDF_NOMS if k in f), "Document") + " (PDF)", f))
    if not res and "imprimable" in (p.get("jeu") or {}).get("supports", []):
        res.append(("Document à imprimer", ""))
    return res


def tableau_imprimer(posts):
    """Page /outils-a-imprimer/ : un tableau par onglet (Français, Maths, Divers), rangé par rubrique puis niveau.
    Tout est calculé au moment de la construction du site : la page est du HTML simple, sans script."""
    blocs, total = "", 0
    for d, dn in DOMAINES:
        lignes = ""
        for k, v in CATS.items():
            if v["domain"] != d:
                continue
            for p in ordre_niveaux(sorted([q for q in posts if q["cat"] == k and q.get("imprimer")], key=lambda q: q["title"].lower())):
                quoi = "<br>".join(f'<a href="{esc(h)}">{esc(t)}</a>' if h else esc(t) for t, h in p["imprimer"])
                niv = " ".join(f'<span class="niv">{esc(n)}</span>' for n in niveaux_de(p))
                # compétences : "competences" dans posts.json, sinon les compétences du jeu, sinon la rubrique
                comp = p["competences"] or " · ".join(COMPETENCES[c] for c in comps(p)) or v["name"]
                lignes += (f'<tr><th scope="row"><a href="/post/{p["slug"]}/">{esc(p["title"])}</a><br><span class="muted small">{esc(v["name"])}</span></th>'
                           f'<td class="reperes">{niv}</td><td>{esc(comp)}</td><td>{quoi}</td></tr>')
                total += 1
        if lignes:
            blocs += f"""<h2>{dn}</h2>
<div class="table-wrap"><table class="comparatif imprimer">
<thead><tr><th scope="col">Outil</th><th scope="col">Niveaux</th><th scope="col">Compétences travaillées</th><th scope="col">À imprimer</th></tr></thead>
<tbody>{lignes}</tbody></table></div>"""
    return blocs, total


def arbre(posts):
    """Carte mentale : racine → niveaux (ou domaines) → catégories → articles (liens). Un clic ouvre une branche."""
    COULEURS = ["#2f9b4f", "#3a6fb0", "#e07a2e", "#8e44ad", "#d2503c", "#16a3a8", "#c99400"]

    def feuille(p, badges):
        niv = "".join(f'<span class="niv">{esc(n)}</span>' for n in niveaux_de(p)) if badges else ""
        return f'<li class="mm-f"><a class="mm-n" href="/post/{p["slug"]}/">{esc(p["title"])}{f" <span class=\"arbre-niv\">{niv}</span>" if niv else ""}</a></li>'

    def branche(nom, n, enfants, style=""):
        return (f'<li{style}><button class="mm-n" type="button" aria-expanded="false">{nom} <span class="compte">{n}</span></button>'
                f'<ul>{enfants}</ul></li>')

    def cats_de(lst, badges, domaine=None):
        h = ""
        for k, v in CATS.items():
            if domaine and v["domain"] != domaine:
                continue
            q = ordre_niveaux(sorted([p for p in lst if p["cat"] == k or k in p.get("aussi", [])], key=lambda p: p["title"].lower()))
            if q:
                h += branche(esc(v["name"]), len(q), "".join(feuille(p, badges) for p in q))
        return h

    def carte(racine, branches):
        return (f'<div class="mm"><ul class="mm-racine"><li class="ouvert"><span class="mm-n mm-r">{racine}</span>'
                f'<ul>{branches}</ul></li></ul></div>')

    par_niveau, i = "", 0
    for n in NIVEAUX_ARBRE + ["Enseignants"]:
        lst = [p for p in posts if n in niveaux_de(p)]
        if lst:
            nom = "Pour les enseignants" if n == "Enseignants" else n
            par_niveau += branche(nom, len(lst), cats_de(lst, False), f' style="--b:{COULEURS[i % len(COULEURS)]}"')
            i += 1
    par_cat, i = "", 0
    for d, dn in DOMAINES:
        lst = [p for p in posts if any(CATS.get(c, {}).get("domain") == d for c in [p["cat"]] + p.get("aussi", []))]
        if lst:
            par_cat += branche(dn, len(lst), cats_de(lst, True, d), f' style="--b:{COULEURS[i % len(COULEURS)]}"')
            i += 1
    par_support, i = "", 0
    for k in ORDRE_SUPPORTS:
        lst = [p for p in posts if k in (p.get("jeu") or {}).get("supports", [])]
        if lst:
            ic, t = SUPPORTS[k]
            par_support += branche(f"{ic} {t}", len(lst), cats_de(lst, True), f' style="--b:{COULEURS[i % len(COULEURS)]}"')
            i += 1
    return f"""<details class="arbre" id="tri">
  <summary class="arbre-titre">🔎 Trouver un article <span class="muted">par niveau, par catégorie ou par support</span></summary>
  <div class="chips arbre-choix" role="group" aria-label="Trier les articles">
    <button class="chip active" type="button" aria-pressed="true" data-arbre="niveau">Par niveau</button>
    <button class="chip" type="button" aria-pressed="false" data-arbre="categorie">Par catégorie</button>
    <button class="chip" type="button" aria-pressed="false" data-arbre="support">Par support</button>
  </div>
  <p class="mm-aide muted">Clique sur une bulle pour ouvrir sa branche, puis sur un article pour le lire.</p>
  <div class="arbre-liste" data-vue="niveau">{carte("🎓 Par niveau", par_niveau)}</div>
  <div class="arbre-liste" data-vue="categorie" hidden>{carte("📚 Par catégorie", par_cat)}</div>
  <div class="arbre-liste" data-vue="support" hidden>{carte("🧰 Par support", par_support)}</div>
</details>
<script>
document.querySelectorAll('.arbre-choix button').forEach(function (b) {{
  b.addEventListener('click', function () {{
    document.querySelectorAll('.arbre-choix button').forEach(function (x) {{
      x.classList.toggle('active', x === b); x.setAttribute('aria-pressed', x === b);
    }});
    document.querySelectorAll('.arbre-liste').forEach(function (l) {{ l.hidden = l.dataset.vue !== b.dataset.arbre; }});
  }});
}});
document.querySelectorAll('.mm button.mm-n').forEach(function (b) {{
  b.addEventListener('click', function () {{
    var li = b.parentNode, ouvrir = !li.classList.contains('ouvert');
    // une seule branche ouverte par étage : la carte reste lisible
    Array.prototype.forEach.call(li.parentNode.children, function (x) {{
      if (x !== li) {{
        x.classList.remove('ouvert');
        x.querySelectorAll('.ouvert').forEach(function (y) {{ y.classList.remove('ouvert'); }});
        x.querySelectorAll('[aria-expanded]').forEach(function (y) {{ y.setAttribute('aria-expanded', 'false'); }});
        var bx = x.querySelector(':scope > .mm-n'); if (bx && bx.hasAttribute('aria-expanded')) bx.setAttribute('aria-expanded', 'false');
      }}
    }});
    li.classList.toggle('ouvert', ouvrir); b.setAttribute('aria-expanded', ouvrir);
    if (ouvrir) {{
      var ul = li.querySelector(':scope > ul'), mm = li.closest('.mm');
      if (ul && mm && mm.scrollWidth > mm.clientWidth) {{
        var r = ul.getBoundingClientRect(), m = mm.getBoundingClientRect();
        if (r.right > m.right) mm.scrollBy({{ left: r.right - m.right + 16, behavior: 'smooth' }});
      }}
    }}
  }});
}});
// lien « Trouver un article » de l'en-tête : ouvrir la carte
function ouvreTri() {{
  if (location.hash !== '#tri') return;
  var d = document.getElementById('tri'); d.open = true;
  setTimeout(function () {{ d.scrollIntoView({{ behavior: 'smooth', block: 'start' }}); }}, 50);
}}
ouvreTri(); window.addEventListener('hashchange', ouvreTri);
</script>"""


def grid(posts):
    return '<div class="grid">' + "".join(card(p) for p in posts) + "</div>"


# Titres pour Google (balise <title>) : le titre visible sur la page ne change pas
SEO_TITRES = {
    "/post/trois-dimensions-difficultes-apprentissage/": "Difficultés d'apprentissage : la carte des 3 dimensions",
    "/post/ecouter-un-eleve-lire-grille-analyse/": "Écouter un élève lire : grille d'analyse des erreurs",
    "/post/synthese-comparative-internationale-aide-specialisee/": "Aide spécialisée : synthèse internationale de la réussite",
    "/post/intelligence-ordinaire-culture-peu-scolaire-maitre-e/": "Intelligence ordinaire et culture peu scolaire : maître E",
    "/post/seances-lecture-enfant-dyslexique/": "Enfant dyslexique : 24 séances de lecture avec les textes",
    "/post/temps-de-latence-enfant-dyslexique/": "Temps de latence de l'enfant dyslexique devant un mot",
    "/post/memoriser-pour-apprendre-eleves-en-difficulte/": "Mémoriser pour apprendre : élèves en difficulté et ESADP",
    "/post/le-chateau-des-nombres/": "Le château des nombres : lire les nombres de 0 à 99, CP-CE1",
    "/post/le-puzzle-du-chateau-des-nombres/": "Puzzle du tableau des nombres 0-99 à imprimer, CP-CE1",
    "/post/le-cercle-conteur/": "Le cercle conteur (Suzy Platiel) : déroulé et règles GS-CP",
    "/post/le-nourrissage-culturel/": "Le nourrissage culturel (Serge Boimare) en GS et CP",
    "/post/les-formules-du-sorcier/": "Formules du Sorcier : jeu de lecture de pseudo-mots CP-CE1",
    "/post/le-radis-geant/": "Le radis géant : conte de randonnée pour la GS et le CP",
    "/post/le-jackpot-des-contes/": "Le Jackpot des contes : générateur d'histoires GS-CP",
    "/post/pourquoi-le-moustique-bourdonne-a-nos-oreilles/": "Pourquoi le moustique bourdonne : conte africain GS-CP",
    "/post/qui-de-l-oeuf-qui-du-poussin/": "Qui de l'œuf, qui du poussin ? Mythe bambara, GS-CP",
    "/post/comment-anansi-devint-le-maitre-des-histoires/": "Anansi, le maître des histoires : conte ashanti GS-CP",
    "/post/les-calebasses-de-kouss/": "Les calebasses de Kouss : conte de Leuk et Bouki, GS-CP",
    "/post/rafara/": "Rafara : conte malgache pour le cercle conteur en GS et CP",
    "/post/la-petite-poule-et-le-grain-de-mil/": "La petite poule et le grain de mil : conte GS-CP",
    "/post/lecture-rapide-de-nombres/": "Lecture rapide de nombres : flash nombres en ligne, cycle 2",
    "/post/lecture-rapide-de-mots-tachistoscope/": "Tachistoscope en ligne gratuit : lecture de mots CP-CE1",
    "/post/teleprompteur-de-lecture/": "Téléprompteur de lecture en ligne : fluence CP-CE1",
    "/post/teleprompteur-a-l-ecoute/": "Fluence CP-CE1 : lecture à voix haute avec micro",
    "/post/la-maison-de-briques/": "La maison de briques : dizaines et unités au CP",
    "/post/puissance-4-syllabiques/": "Puissance 4 syllabique : jeu de lecture de syllabes CP-CE1",
    "/post/la-minute-des-syllabes/": "La minute des syllabes : jeu de fluence en 1 minute, CP-CE1",
    "/post/les-fusees-des-syllabes/": "Les fusées des syllabes : combinatoire GS, CP, CE1",
    "/post/la-roue-du-magicien/": "La roue du magicien : discrimination b, d, p, q GS-CE1",
    "/post/le-sous-marin-des-syllabes/": "Le sous-marin des syllabes : pla, pra, bla, GS-CE1",
    "/post/le-papillon-et-l-abeille/": "Le papillon et l'abeille : f ou v, p ou b, ch ou j GS-CE1",
    "/post/la-tour-de-controle/": "La tour de contrôle : suivre les résultats de chaque élève",
    "/post/les-fleches-de-robin/": "Les flèches de Robin : discrimination et empan visuel",
    "/post/bilan-de-lecture/": "Évaluation de lecture cycle 2 : test GS, CP, CE1, CE2",
    "/post/bilan-de-maths/": "Évaluation de maths du cycle 2 : une épreuve par niveau",
    "/post/bilan-approfondi-numeration-calcul/": "Évaluation approfondie en numération et calcul CP-CE2",
    "/post/bilan-de-phonologie/": "Évaluation de phonologie GS-CP",
    "/post/le-chemin-des-sons/": "Le chemin des sons : lire des mots avec ou, an, in, eu au CP",
    "/francais/": "Français cycle 2 : contes et outils de lecture GS, CP, CE1",
    "/francais/cercle-conteur/": "Langage oral : contes pour le cercle conteur en GS et CP",
    "/francais/lecture/": "Jeux de lecture en ligne gratuits pour le CP et le CE1",
    "/post/le-chateau-des-detectives/": "Château des Détectives : compréhension de texte CP-CE1",
    "/post/la-bibliotheque-des-contes/": "Bibliothèque des contes : lecture-compréhension CP-CE2",
    "/post/la-machine-a-conjuguer/": "La machine à conjuguer : jeu de conjugaison du CE1 au CM2",
    "/post/la-fiole-de-la-grenouille/": "La fiole de la grenouille : lecture de mots en coopération",
    "/post/la-grande-roue-des-complements/": "La grande roue des compléments à 10 et à 100, CP-CE2",
    "/post/les-jumeaux-des-doubles/": "Les jumeaux des doubles : jeu sur les doubles au CP",
    "/post/le-crocodile-glouton/": "Le crocodile glouton : la bouche du crocodile < > en maths",
    "/post/l-atelier-des-barres/": "L'atelier des barres : additions et soustractions 10 et 100",
    "/post/le-bal-masque-des-nombres/": "Le bal masqué des nombres : écrire les nombres CP, CE1, CE2",
    "/post/le-saut-des-virelangues/": "Le saut des virelangues : jeu de langage oral, GS au CE2",
    "/post/les-nombres-farceurs/": "Les nombres farceurs : de onze à seize, de 70 à 99",
    "/post/le-pont-des-nombres/": "Le pont des nombres : bandes numériques CP, CE1, CE2",
    "/post/les-noisettes-de-l-ecureuil/": "Ranger du plus grand au plus petit, encadrer : CP au CE2",
    "/post/la-ferme-des-dix-oeufs/": "Dizaines, décomposer, calculer : jeu de maths GS, CP, CE1",
    "/post/la-chasse-au-tresor-des-nombres/": "Placer un nombre sur une ligne numérique : jeu CP au CE2",
    "/post/la-pizzeria-des-fractions/": "La pizzeria des fractions : jeu sur les fractions simples",
    "/post/le-dragon-qui-a-avale-les-sons/": "Le dragon qui a avalé les sons : jeu de lecture CP",
    "/post/les-lanternes-des-sons/": "Les lanternes des sons : lire vite les sons complexes (CP)",
    "/post/ma-premiere-bd/": "Écrire ses premières phrases au CP : jeu et fiches",
    "/post/le-moulin-a-lire/": "Combinatoire CP : syllabes et mots 100 % déchiffrables",
    "/post/le-petit-train-des-sons/": "Fusionner et segmenter les sons : jeu CP avec les lettres",
    "/post/la-fabrique-des-mots/": "La fabrique des mots : conscience phonémique en lettres",
    "/post/apprendre-a-lire-enfant-dyslexique/": "Apprendre à lire à un enfant dyslexique : guide du maître E",
    "/post/les-cristaux-de-la-planete-sonora/": "Les cristaux de Sonora : mémoriser les sons complexes (CP)",
    "/post/le-kiosque-des-mots/": "Le kiosque des mots : encoder des mots (CP, CE1)",
    "/post/le-jour-du-marche/": "Le jour du marché : jeu sur la monnaie, CP, CE1, CE2",
    "/post/ca-va-ou-ca-cloche/": "Ça va ou ça cloche ? Le sens des phrases, jeu CP et CE1",
    "/post/les-devinettes-de-la-foret/": "Devinettes de la forêt : « Qui suis-je ? » CP, CE1, CE2",
    "/maths/": "Maths cycle 2 : jeux de numération et de calcul gratuits",
    "/maths/numeration/": "Numération cycle 2 : jeux pour lire et dire les nombres",
    "/maths/calcul/": "Calcul mental cycle 2 : jeux en ligne gratuits CP-CE1",
    "/post/le-mistigri-des-attitudes/": "Le Mistigri des attitudes : métacognition à projeter",
    "/post/apprendre-a-apprendre-diaporama-memoire/": "Apprendre ! Diaporama sur la mémoire et l'erreur, CE1-CE2",
    "/post/le-chemin-de-la-lecture-dans-le-cerveau/": "Le chemin de la lecture dans le cerveau : diaporama GS-CE1",
    "/post/a-quoi-sert-un-maitre/": "À quoi sert une maîtresse ou un maître ? Diaporama CP-CE2",
    "/post/se-tromper-ca-sert-a-quoi/": "Se tromper, ça sert à quoi ? Diaporama sur l'erreur CP-CE2",
    "/divers/metacognition/": "Métacognition au cycle 2 : jeux pour apprendre à apprendre",
    "/post/les-explorateurs-du-cerveau/": "Explorateurs du cerveau : apprendre à apprendre CE1-CE2",
    "/divers/memorisation/": "Mémorisation : aider les élèves à apprendre leurs leçons",
    "/maths/problemes/": "Résolution de problèmes CP-CE1 : jeux en ligne gratuits",
    "/post/le-secret-de-la-pyramide/": "Le secret de la pyramide : résolution de problèmes CP-CE1",
    "/post/la-course-des-additions/": "La Course des Additions : tables d'addition en ligne CP-CE1",
    "/post/la-course-des-soustractions/": "La Course des Soustractions : soustraire en ligne CP-CE1",
    "/post/le-tape-taupe-des-additions/": "Le Tape-taupe : calcul mental additions, soustractions",
    "/post/la-course-des-multiplications/": "La Course des Multiplications : tables de multiplication",
    "/outils-pedagogiques/": "Outils pédagogiques gratuits pour le cycle 2 et l'ASH",
    "/qui-suis-je/": "Qui suis-je ? Enseignant spécialisé, ESADP",
    "/divers/": "Divers : maître E, évaluations, métacognition, mémorisation",
    "/evaluations/": "Évaluations cycle 2 : lecture, phonologie et maths GS-CE2",
    "/boite-aux-lettres/": "La boîte aux lettres : donnez votre avis sur le site",
    "/enseignants/": "Enseignants : mode d'emploi du site Toujours cap !",
    "/divers/evaluations/": "Évaluations cycle 2 : lecture, phonologie et maths",
    "/francais/evaluations/": "Évaluations de lecture et phonologie : GS, CP, CE1, CE2",
    "/maths/evaluations/": "Évaluations de maths cycle 2 : GS, CP, CE1, CE2",
    "/divers/maitre-e/": "Maître E : enseignant spécialisé à dominante pédagogique",
    "/divers/methode/": "Méthodes pour apprendre : modes d'emploi pour les élèves",
    "/francais/discrimination-visuelle/": "Discrimination visuelle : jeux b, d, p, q, GS-CP-CE1",
    "/francais/etude-langue/": "Étude de la langue : dictée, orthographe, conjugaison",
    "/francais/ecriture/": "Encodage, production d'écrits et copie au cycle 2",
    "/post/la-dictee-a-trous/": "Dictée à trous en ligne et à imprimer, du CP au CM",
    "/post/la-dictee-de-la-feuille-pliee/": "Prépare ta dictée ! Jeu de la feuille pliée, CP-CE2",
    "/post/redis-la-regle/": "Redis la règle : mémoriser les règles d'orthographe CP-CM2",
    "/post/la-phrase-en-desordre/": "La phrase en désordre : remettre les mots en ordre CP-CE1",
    "/post/qui-fait-quoi/": "Qui fait quoi ? Fonctions et nature des mots : jeu CE1-CM1",
    "/post/images-du-quotidien/": "Quelle phrase pour cette image ? Compréhension CP-CE1",
    "/post/la-tour-des-nombres/": "La tour des nombres : lecture rapide de nombres GS-CE1",
    "/post/le-puzzle-magique-des-additions/": "Puzzle magique des additions : jeu coopératif CP-CE1",
    "/post/le-puzzle-magique-des-multiplications/": "Puzzle magique des multiplications : jeu coopératif CE1-CE2",
    "/post/ce-que-le-site-propose-aux-enseignants/": "Jeux en classe : ce que le site propose aux enseignants",
}

# Descriptions pour Google quand l'extrait de l'article ressemble trop à celui d'un autre
SEO_DESCS = {
    "/post/le-radis-geant/": "Le radis géant, conte de randonnée russe illustré à raconter en cercle conteur en GS ou en CP : chacun tire à son tour, hisse et ho ! Images à projeter.",
    "/post/le-jackpot-des-contes/": "Une machine à histoires pour le cercle conteur en GS et CP : personnage, lieu et objet tirés au sort pour inventer un conte à l'oral, ensemble.",
    "/post/le-puzzle-magique-des-multiplications/": "Jeu coopératif sur les tables de multiplication (CE1, CE2) : chaque bonne réponse sur un écran d'élève pose une pièce du puzzle projeté au tableau.",
}


_DIMS = {}


def vignettes_webp(content):
    """Vignettes des listes (class="card-img") : WebP 800 px au lieu du JPG pleine taille (pages plus légères sur mobile).
    Le WebP est gardé dans assets/images/vignettes/ et refait seulement si l'image source a changé ; og:image et sitemap gardent le JPG."""
    from PIL import Image
    def f(m):
        rel = m.group(2)
        src = os.path.join(ROOT, "assets", "images", rel)
        cible = os.path.join("vignettes", os.path.splitext(rel)[0] + ".webp")
        cache = os.path.join(ROOT, "assets", "images", cible)
        if not os.path.exists(src):
            return m.group(0)
        if not os.path.exists(cache) or os.path.getmtime(cache) < os.path.getmtime(src):
            os.makedirs(os.path.dirname(cache), exist_ok=True)
            im = Image.open(src).convert("RGB")
            if im.width > 800:
                im = im.resize((800, round(im.height * 800 / im.width)), Image.LANCZOS)
            im.save(cache, "WEBP", quality=76, method=6)
        out = os.path.join(OUT, "images", cible)
        if not os.path.exists(out):
            os.makedirs(os.path.dirname(out), exist_ok=True)
            shutil.copy2(cache, out)
        return m.group(1) + "/images/" + cible.replace(os.sep, "/") + '"'
    return re.sub(r'(class="card-img">\s*<img src=")/images/([^"]+\.(?:jpe?g|png))"', f, content)


def images_webp(content):
    """Images des articles (hors vignettes) : WebP 1200 px max au lieu du JPG/PNG (≈ 40 % plus léger).
    Même principe que vignettes_webp : fichier gardé dans assets/images/webp/, refait seulement si la source change,
    donc aucun calcul d'image chez Cloudflare. og:image et sitemap gardent l'original."""
    from PIL import Image
    def f(m):
        rel = m.group(2)
        src = os.path.join(ROOT, "assets", "images", rel)
        cible = os.path.join("webp", os.path.splitext(rel)[0] + ".webp")
        cache = os.path.join(ROOT, "assets", "images", cible)
        if not os.path.exists(src):
            return m.group(0)
        if not os.path.exists(cache) or os.path.getmtime(cache) < os.path.getmtime(src):
            os.makedirs(os.path.dirname(cache), exist_ok=True)
            im = Image.open(src)
            im = im.convert("RGBA" if im.mode in ("RGBA", "LA", "P") else "RGB")
            if im.width > 1200:
                im = im.resize((1200, round(im.height * 1200 / im.width)), Image.LANCZOS)
            im.save(cache, "WEBP", quality=78, method=6)
            if os.path.getsize(cache) >= os.path.getsize(src):
                open(cache + ".garder", "w").close()  # WebP plus lourd : on garde l'original
        if os.path.exists(cache + ".garder"):
            return m.group(0)
        out = os.path.join(OUT, "images", cible)
        if not os.path.exists(out):
            os.makedirs(os.path.dirname(out), exist_ok=True)
            shutil.copy2(cache, out)
        return m.group(1) + "/images/" + cible.replace(os.sep, "/") + '"'
    return re.sub(r'(<img\b[^>]*?\ssrc=")/images/((?!vignettes/|webp/)[^"]+\.(?:jpe?g|png))"', f, content)


def dimensions(content):
    """Ajoute width/height aux images hébergées sur le site, pour que la page ne saute pas au chargement."""
    from PIL import Image
    def f(m):
        tag = m.group(0)
        if " width=" in tag:
            return tag
        src = re.search(r'src="(/[^"?#]+)', tag)
        if not src:
            return tag
        fic = os.path.join(OUT, src.group(1).lstrip("/"))
        if fic not in _DIMS:
            try:
                _DIMS[fic] = Image.open(fic).size
            except Exception:
                _DIMS[fic] = None
        if not _DIMS[fic]:
            return tag
        w, h = _DIMS[fic]
        return tag[:-1].rstrip("/").rstrip() + f' width="{w}" height="{h}">'
    return re.sub(r"<img\b[^>]*>", f, content)


# Texte de présentation en bas des pages d'onglet et de rubrique (référencement : pages trop courtes sinon)
TEXTES_PAGES = {
    "/francais/": ("Des jeux de français pour la GS, le CP et le CE1",
        ["Les ressources de français sont rangées par compétence. Le langage oral passe par les contes du cercle conteur, à raconter ensemble en GS et en CP. La lecture réunit les jeux pour lire des sons, des syllabes, des mots puis des phrases ; la compréhension, ceux pour comprendre ce qu'on lit ou ce qu'on entend. L'étude de la langue propose la dictée, les règles d'orthographe et la conjugaison. L'écriture réunit l'encodage des mots entendus, la copie et la production d'écrits. La discrimination visuelle aide les élèves qui confondent encore b, d, p et q.",
         "Sur chaque vignette, vous trouvez le niveau (GS, CP, CE1, CE2…), le nombre de joueurs et les supports : à l'écran, à projeter au tableau ou à imprimer. Tous les jeux sont gratuits, sans publicité et sans inscription, en classe comme à la maison."]),
    "/maths/": ("Des jeux de maths pour le cycle 2",
        ["Les ressources de mathématiques suivent les grands domaines du cycle 2. En numération, les élèves lisent, écrivent et comparent les nombres, et comprennent les dizaines et les unités. En calcul, ils automatisent les doubles, les compléments à 10, les tables d'addition et de multiplication, puis posent les opérations en colonne. En résolution de problèmes, ils apprennent à lire l'énoncé, à se représenter la situation et à choisir le bon calcul.",
         "La plupart des jeux se jouent seul sur une tablette, à plusieurs ou avec toute la classe au tableau. Une fiche d'exercices à imprimer, avec son corrigé, accompagne la plupart d'entre eux. Tout est gratuit, sans publicité et sans inscription."]),
    "/divers/": ("Apprendre à apprendre, aider les élèves en difficulté",
        ["Cet onglet réunit ce qui ne relève pas d'une seule matière. La métacognition et la mémorisation aident les élèves à comprendre comment ils apprennent : les attitudes qui aident, le rôle de l'erreur, la façon de retenir une leçon. La rubrique Méthode donne des modes d'emploi simples, à transmettre aux élèves et aux familles.",
         "La rubrique Maître E s'adresse aux enseignants spécialisés et à leurs collègues : synthèses de recherche, outils pour analyser la lecture d'un élève, pistes pour la prévention des difficultés. Les évaluations permettent de faire le point avec un élève, en lecture comme en maths."]),
    "/divers/memorisation/": ("Comprendre sa mémoire pour mieux apprendre",
        ["Beaucoup d'élèves pensent qu'apprendre une leçon, c'est la relire. Les ressources de cette rubrique leur montrent autre chose : le cerveau se muscle, l'attention compte, on retient mieux en se redisant la leçon de mémoire, en y revenant plusieurs jours de suite et en dormant bien. L'erreur fait partie de l'apprentissage.",
         "Le diaporama se projette en classe pour lancer la discussion, le jeu se fait ensuite seul à l'écran. Ces ressources conviennent surtout au CE1 et au CE2, et peuvent servir aux parents qui accompagnent les leçons à la maison."]),
    "/divers/methode/": ("Des méthodes simples pour apprendre",
        ["Savoir ce qu'il faut apprendre ne suffit pas : il faut aussi savoir comment s'y prendre. Cette rubrique propose des modes d'emploi courts, étape par étape, que l'élève peut suivre seul ou avec un adulte. Le premier explique comment préparer sa dictée avec une simple feuille pliée : copier, repérer les difficultés, cacher le modèle, écrire, corriger, recommencer.",
         "Ces méthodes s'impriment pour être collées dans le cahier ou données aux familles. Vous y trouverez aussi une présentation de tout ce que le site permet aux enseignants."]),
    "/divers/metacognition/": ("La métacognition au cycle 2",
        ["La métacognition, c'est la capacité à réfléchir à sa propre façon d'apprendre. Au cycle 2, cela commence par des questions simples : est-ce que j'ai bien lu la consigne ? Est-ce que j'ai vérifié ? Qu'est-ce qui m'aide à réussir ? Les jeux de cette rubrique aident les élèves à mettre des mots sur les attitudes qui aident à apprendre, et sur celles qui les freinent.",
         "Un jeu se projette au tableau pour en parler avec toute la classe. Un autre garde les résultats de chaque élève dans tous les jeux du site, pour qu'il voie ses progrès d'une séance à l'autre."]),
    "/divers/maitre-e/": ("Ressources pour l'aide pédagogique spécialisée",
        ["Cette rubrique s'adresse aux enseignants spécialisés à dominante pédagogique (maîtres E) des RASED, et à tous les collègues qui accompagnent des élèves en difficulté. Les articles résument ce que dit la recherche, en France et à l'étranger, et le traduisent en outils utilisables : une grille pour écouter un élève lire, une carte des différentes dimensions des difficultés d'apprentissage, des pistes de prévention."]),
    "/maths/problemes/": ("Apprendre à résoudre des problèmes au CP et au CE1",
        ["Résoudre un problème demande plusieurs étapes que les jeunes élèves mélangent souvent : lire l'énoncé, comprendre la situation, choisir l'opération, calculer, puis répondre à la question. Les jeux de cette rubrique décomposent ces étapes une par une, avec des images pour se représenter la situation.",
         "On y travaille aussi la monnaie à partir d'une situation de la vie quotidienne : lire les prix, payer, rendre la monnaie. Les jeux se font seul à l'écran ou avec toute la classe au tableau."]),
    "/francais/evaluations/": ("Faire le point sur la lecture d'un élève",
        ["L'évaluation de lecture se fait en tête-à-tête, entre un adulte et un élève, de la GS au CE2. Elle regarde les sons, les syllabes, les mots, la lecture d'un texte à voix haute (fluence), la discrimination de b, d, p, q et l'empan visuel. L'épreuve s'adapte au niveau de l'élève : s'il lit déjà bien, on passe directement à la suite.",
         "À la fin, un compte rendu écrit se télécharge. Aucun prénom n'est enregistré sur le site. Cette évaluation aide à repérer où en est l'élève ; elle n'a pas de valeur officielle."]),
    "/maths/evaluations/": ("Faire le point sur les maths d'un élève",
        ["L'évaluation de maths se fait en tête-à-tête avec un élève, avec une épreuve différente pour chaque niveau, de la fin de GS à la fin du CE2, d'après les attendus de fin d'année. Elle porte sur les nombres, le calcul, les problèmes, les mesures et la géométrie, avec des exercices de plus en plus difficiles.",
         "L'élève peut le faire en autonomie ou avec l'enseignant qui valide chaque réponse. Un compte rendu écrit se télécharge à la fin. Aucun prénom n'est enregistré sur le site ; cette évaluation n'a pas de valeur officielle."]),
    "/qui-suis-je/": ("Ce que vous trouverez sur ce site",
        ["Toujours cap ! rassemble des jeux et des outils pédagogiques pour les cycles 2 et 3 : lecture, contes, orthographe, numération, calcul, résolution de problèmes, mémorisation et métacognition. Ils sont pensés d'abord pour la classe et l'aide spécialisée, et peuvent aussi servir aux parents pour les devoirs à la maison.",
         "Tout est gratuit, sans publicité et sans inscription. Les ressources sont partagées sous licence Creative Commons BY-NC-SA : vous pouvez les utiliser et les adapter pour un usage non commercial."]),
}


def texte_page(path):
    t = TEXTES_PAGES.get(path)
    if not t:
        return ""
    paras = "".join(f"<p>{esc(x)}</p>" for x in t[1])
    return f'<section class="wrap narrow prose texte-page">\n  <h2>{esc(t[0])}</h2>\n  {paras}\n</section>\n'


def ld_collection(path, content):
    """Pages d'onglet et de rubrique : CollectionPage + liste des jeux (ItemList), lisibles par Google."""
    if path.endswith(".html") or path.startswith("/post/") or "CollectionPage" in content or "<h1" not in content:
        return content
    titre = re.search(r"<title>(.*?)</title>", content)
    desc = re.search(r'<meta name="description" content="([^"]*)"', content)
    nom = html.unescape(titre.group(1)) if titre else SITE_NAME
    if path == "/qui-suis-je/":
        ld = {"@context": "https://schema.org", "@type": "AboutPage", "name": nom, "url": SITE + path, "inLanguage": "fr-FR",
              "about": AUTEUR, "isPartOf": {"@type": "WebSite", "name": SITE_NAME, "url": SITE + "/"}}
    elif path in ("/", "/confidentialite/", "/404.html"):
        return content
    else:
        liens = []
        motif = r'href="(/(?:post/[a-z0-9-]+|(?:francais|maths|divers)/[a-z0-9-]+)/)"' if path in ("/francais/", "/maths/", "/divers/") else r'href="(/post/[a-z0-9-]+/)"'
        main_ = content.split("<main", 1)[-1].split("</main>", 1)[0] if "<main" in content else content
        for h in re.findall(motif, main_):
            if h not in liens:
                liens.append(h)
        if not liens:
            return content
        ld = {"@context": "https://schema.org", "@type": "CollectionPage", "name": nom, "url": SITE + path, "inLanguage": "fr-FR",
              **({"description": html.unescape(desc.group(1))} if desc else {}),
              "isPartOf": {"@type": "WebSite", "name": SITE_NAME, "url": SITE + "/"},
              "mainEntity": {"@type": "ItemList", "numberOfItems": len(liens), "itemListElement": [
                  {"@type": "ListItem", "position": i + 1, "url": SITE + h} for i, h in enumerate(liens)]}}
    return content.replace('<link rel="icon"', f'<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>\n<link rel="icon"', 1)


def write(path, content, canonical=None, lastmod=None, sitemap=True):
    """Écrit une page ; `canonical` désigne la page de référence si le contenu est dupliqué ailleurs."""
    content = content.replace("__CANONICAL__", SITE + (canonical or path))
    if sitemap and not canonical and not path.endswith(".html"):
        img = re.search(r'<meta property="og:image" content="([^"]+)"', content)
        img = html.unescape(img.group(1)) if img else ""
        SITEMAP.append((path, lastmod, img if img.startswith(SITE) and img != SITE + DEFAULT_IMAGE.removeprefix(SITE) else ""))
    m = re.search(r"<title>(.*?)</title>", content)
    if m and not path.endswith(".html"):
        TITRES[path] = html.unescape(m.group(1)).replace(" | Toujours cap !", "")
    base = SEO_TITRES.get(path) or (TITRES.get(path) if m and " | Toujours cap !" in m.group(1) else None)
    if base:
        t = esc(base + " | Toujours cap !" if len(base) <= 43 else base)
        content = re.sub(r"<title>.*?</title>", f"<title>{t}</title>", content, count=1)
        content = re.sub(r'(<meta property="og:title" content=")[^"]*', lambda m: m.group(1) + t, content, count=1)
    if path in SEO_DESCS:
        d = esc(meta_desc(SEO_DESCS[path]))
        content = re.sub(r'(<meta name="description" content=")[^"]*', lambda m: m.group(1) + d, content, count=1)
        content = re.sub(r'(<meta property="og:description" content=")[^"]*', lambda m: m.group(1) + d, content, count=1)
    # Rubriques (/francais/x/, /maths/x/, /divers/x/) : fil d'Ariane lisible par Google
    rub = re.fullmatch(r"/(francais|maths|divers)/([^/]+)/", path)
    h1 = re.search(r"<h1>(.*?)</h1>", content)
    if rub and h1 and "BreadcrumbList" not in content:
        nom = html.unescape(re.sub(r"<[^>]+>", "", h1.group(1)))
        ld = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": DOM_NOMS[rub.group(1)], "item": f"{SITE}/{rub.group(1)}/"},
            {"@type": "ListItem", "position": 2, "name": nom, "item": SITE + path}]}
        content = content.replace("<link rel=\"icon\"", f'<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False)}</script>\n<link rel="icon"', 1)
    if path in TEXTES_PAGES and "texte-page" not in content:
        content = content.replace("\n</main>", "\n" + texte_page(path) + "</main>", 1)
    content = ld_collection(path, content)
    # Jeux en iframe : adresse finale sans .html (Cloudflare redirige sinon → « Page avec redirection » dans la Search Console)
    content = re.sub(r'((?:src|href)="/outils/[^"?#]+)\.html(?=[?#"])', r"\1", content)
    content = vignettes_webp(content)
    content = images_webp(content)
    content = dimensions(content)
    full = os.path.join(OUT, path.strip("/"), "index.html") if not path.endswith(".html") else os.path.join(OUT, path.strip("/"))
    os.makedirs(os.path.dirname(full), exist_ok=True)
    with open(full, "w") as f:
        f.write(content)


def main():
    if os.path.exists(OUT):
        shutil.rmtree(OUT)
    os.makedirs(os.path.join(OUT, "outils"))
    shutil.copy(os.path.join(ROOT, "assets", "style.css"), OUT)
    shutil.copy(os.path.join(ROOT, "assets", "favicon.svg"), OUT)
    shutil.copy(os.path.join(ROOT, "assets", "logo.svg"), OUT)
    shutil.copy(os.path.join(ROOT, "assets", "logo.png"), OUT)  # logo pour Google et les écrans d'accueil
    shutil.copy(os.path.join(ROOT, "assets", "BingSiteAuth.xml"), OUT)  # vérification Bing Webmaster Tools
    shutil.copy(os.path.join(ROOT, "assets", "commentaires.js"), OUT)
    shutil.copytree(os.path.join(ROOT, "assets", "images"), os.path.join(OUT, "images"))
    shutil.copytree(os.path.join(ROOT, "assets", "fichiers"), os.path.join(OUT, "fichiers"))  # PDF à télécharger
    shutil.copytree(os.path.join(ROOT, "assets", "audio"), os.path.join(OUT, "audio"))  # voix enregistrées des jeux
    shutil.copytree(os.path.join(ROOT, "assets", "fonts"), os.path.join(OUT, "fonts"))  # polices hébergées sur le site (pas de Google Fonts)
    for outil in ("le-petit-train-des-sons.html", "le-moulin-a-lire.html", "ma-premiere-bd.html", "sons-vus.js", "la-phrase-en-desordre.html", "qui-fait-quoi.html", "le-jackpot-des-contes.html", "lecture-rapide-de-mots-avec-le-tachitoscope.html", "teleprompteur-de-lecture.html", "teleprompteur-a-l-ecoute.html", "les-formules-du-sorcier.html", "ca-va-ou-ca-cloche.html", "puissance-4-syllabique.html", "tour-des-nombres.html", "la-course-des-additions.html", "la-course-des-soustractions.html", "la-course-des-multiplications.html", "le-chateau-des-nombres.html", "le-puzzle-du-chateau.html", "la-minute-des-syllabes.html", "les-lanternes-des-sons.html", "le-dragon-qui-a-avale-les-sons.html", "la-fabrique-des-mots.html", "la-maison-de-briques.html", "le-tape-taupe-des-additions.html", "images-du-quotidien.html", "le-chemin-des-sons.html", "le-chateau-des-detectives.html", "les-fusees-des-syllabes.html", "le-secret-de-la-pyramide.html", "le-mistigri-des-attitudes.html", "les-lunettes-du-savant.html", "les-explorateurs-du-cerveau.html", "le-chemin-de-la-lecture.html", "a-quoi-sert-un-maitre.html", "se-tromper-ca-sert-a-quoi.html", "la-dictee-de-la-feuille-pliee.html", "redis-la-regle.html", "la-bibliotheque-des-contes.html", "la-roue-du-magicien.html", "le-sous-marin-des-syllabes.html", "le-papillon-et-l-abeille.html", "les-fleches-de-robin.html", "la-tour-de-controle.html", "les-devinettes-de-la-foret.html", "le-puzzle-magique-des-additions.html", "la-machine-a-conjuguer.html", "la-fiole-de-la-grenouille.html", "la-grande-roue-des-complements.html", "les-jumeaux-des-doubles.html", "le-crocodile-glouton.html", "la-pizzeria-des-fractions.html", "l-atelier-des-barres.html", "les-additions-en-colonne.html", "les-soustractions-en-colonne.html", "les-multiplications-en-colonne.html", "le-bal-masque-des-nombres.html", "le-saut-des-virelangues.html", "les-nombres-farceurs.html", "le-pont-des-nombres.html", "les-noisettes-de-l-ecureuil.html", "la-chasse-au-tresor-des-nombres.html", "la-ferme-des-dix-oeufs.html", "la-dictee-a-trous.html", "le-jour-du-marche.html", "le-jour-du-marche-a-imprimer.html", "le-kiosque-des-mots.html", "les-cristaux-de-la-planete-sonora.html", "bilan-de-lecture.html", "bilan-de-lecture-documents.html", "bilan-de-maths.html", "bilan-de-phonologie.html", "bilan-approfondi-numeration-calcul.html", "tour-de-controle.js", "voix.js", "document-ecrit.js", "compte-rendu-ia.js", "mesure.js", "course-equipes.js", "test-niveau.js"):
        shutil.copy(os.path.join(ROOT, "assets", outil), os.path.join(OUT, "outils"))
    for copie, source in COPIES.items():
        shutil.copy(os.path.join(ROOT, "assets", source), os.path.join(OUT, "outils", copie))

    data = json.load(open(os.path.join(ROOT, "posts.json")))
    posts = []
    for p in data["posts"]:
        slug = ascii_slug(p["slug"])
        cat = p.get("cat") or next((CAT_IDS[c] for c in p.get("categoryIds", []) if c in CAT_IDS), None) or "lecture"
        nodes = p["richContent"]["nodes"]
        cover = (p.get("media") or {}).get("wixMedia", {}).get("image", {}).get("url", "")
        if not cover:
            first = next((n for n in nodes if n.get("type") == "IMAGE"), None)
            if first:
                cover = first["imageData"]["image"]["src"]["id"]
        cover = img_url(cover) if cover else ""
        if os.path.exists(os.path.join(ROOT, "assets", "images", "contes", slug + ".jpg")):
            cover = f"/images/contes/{slug}.jpg"  # illustration dessinée pour le conte
        elif os.path.exists(os.path.join(ROOT, "assets", "images", "jeux", slug + ".jpg")):
            cover = f"/images/jeux/{slug}.jpg"  # plateau du jeu
        jeu = p.get("jeu")
        if jeu:
            plus = [k for k in supports_auto(nodes) if k not in jeu.get("supports", [])]
            if plus:
                jeu = dict(jeu, supports=jeu.get("supports", []) + plus)
        q = {"slug": slug, "title": p["title"][:1].upper() + p["title"][1:], "excerpt": p.get("excerpt", ""), "date": p["date"],
             "date_fr": fr_date(p["date"]), "cat": cat, "nodes": nodes, "cover": cover, "jeu": jeu,
             "epingle": p.get("epingle", False), "aussi": p.get("aussi", []), "competences": p.get("competences", "")}
        q["imprimer"] = imprimables(q)
        if q["imprimer"] and jeu and "imprimable" not in jeu.get("supports", []):
            q["jeu"] = dict(jeu, supports=jeu.get("supports", []) + ["imprimable"])  # vignette : 🖨️ À imprimer
        posts.append(q)
    posts.sort(key=lambda x: x["date"], reverse=True)
    # Articles épinglés ("epingle": true dans posts.json) : toujours en tête de leur rubrique
    epingles_d_abord = lambda lst: sorted(lst, key=lambda q: not q["epingle"])

    # Articles
    for i, p in enumerate(posts):
        ctx = {"slug": p["slug"], "excerpt": p["excerpt"], "title": p["title"]}
        if p["cat"] == "cercle-conteur":
            parts = []
            for n in p["nodes"]:
                if n.get("type") == "HEADING":
                    h = texte_brut(n).strip()
                    ctx["lire"] = "formule" if h.startswith("La formule") else ("etapes" if re.match(r"Le conte en \d", h) else "texte") if h.startswith("Le conte") else None
                    parts.append(render(n, ctx))
                    if ctx["lire"] and ctx["lire"] != "formule" and not ctx.get("lecteur"):
                        ctx["lecteur"] = True
                        parts.append(LECTEUR_CONTE)
                else:
                    parts.append(render(n, ctx))
            ctx["lire"] = None
            content = "".join(parts)
            if ctx.get("lus"):
                CONTES_VOIX.append({"slug": p["slug"], "titre": p["title"], "textes": ctx["lus"]})
        else:
            content = "".join(render(n, ctx) for n in p["nodes"])
        # Date de mise à jour : dernier changement du jeu ou du texte de l'article (historique git)
        fics = [f"assets/{COPIES.get(os.path.basename(t), os.path.basename(t))}" for t in ctx.get("tools", []) if t.startswith("/outils/")]
        fics += [f"assets/articles/{n['file']}" for n in p["nodes"] if n.get("type") == "RAW_HTML"]
        maj = max([d for d in (date_git(f) for f in fics) if d] + [p.get("updated") or p["date"]])
        if maj[:10] > p["date"][:10]:
            p["updated"] = maj
        cat = CATS[p["cat"]]
        dom = cat["domain"]  # onglet du menu (Français, Maths, Divers) auquel appartient l'article
        # « À lire aussi » : voisins dans la rubrique (en boucle, pour que chaque article reçoive des liens)
        # + 2 articles d'autres rubriques du même onglet (maillage interne pour Google)
        meme = [q for q in posts if q["cat"] == p["cat"]]
        k = meme.index(p)
        recent = [meme[(k + j) % len(meme)] for j in range(1, len(meme))][:4]
        autres = [q for q in posts if q["cat"] != p["cat"] and CATS[q["cat"]]["domain"] == dom] or [q for q in posts if q["cat"] != p["cat"]]
        if autres:
            recent += [autres[(i * 2 + j) % len(autres)] for j in range(2) if autres[(i * 2 + j) % len(autres)] not in recent][:6 - len(recent)]
        body = f"""<article class="wrap narrow post">
  <nav class="crumbs"><a href="/{dom}/">{DOM_NOMS[dom]}</a> › <a href="/{dom}/{p['cat']}/">{cat['name']}</a></nav>
  <h1>{esc(p['title'])}</h1>
  <p class="meta">{p['date_fr']} · <span class="chip">{cat['name']}</span></p>
  {reperes(p)}
  <div class="prose">{content}</div>
</article>
{comments(p)}
<section class="wrap related">
  <h2>À lire aussi</h2>
  {grid(recent)}
</section>"""
        url = f"{SITE}/post/{p['slug']}/"
        crumbs = [(DOM_NOMS[dom], f"/{dom}/"), (cat["name"], f"/{dom}/{p['cat']}/"), (p["title"], f"/post/{p['slug']}/")]
        ld = [{"@context": "https://schema.org", "@type": "BlogPosting", "headline": p["title"],
               "description": p["excerpt"], "datePublished": p["date"], "inLanguage": "fr-FR",
               "mainEntityOfPage": url, "url": url, "articleSection": cat["name"],
               **({"image": SITE + p["cover"] if p["cover"].startswith("/") else p["cover"]} if p["cover"] else {}),
               "dateModified": p.get("updated") or p["date"], "isAccessibleForFree": True,
               "audience": [{"@type": "EducationalAudience", "educationalRole": "teacher"}]
                   + ([{"@type": "EducationalAudience", "educationalRole": "parent"}] if p["slug"] in SLUGS_PARENTS else []),
               **({"learningResourceType": "Jeu éducatif en ligne"} if p.get("jeu") else {}),
               **({"educationalLevel": (p.get("jeu") or {}).get("niveaux")} if (p.get("jeu") or {}).get("niveaux") else {}),
               "author": AUTEUR,
               "publisher": {"@type": "Organization", "name": SITE_NAME, "url": SITE + "/", "logo": SITE + "/logo.png"}},
              {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
                  {"@type": "ListItem", "position": i + 1, "name": n, "item": SITE + h} for i, (n, h) in enumerate(crumbs)]}]
        write(f"/post/{p['slug']}/", page(p["title"], body, "/evaluations/" if "evaluations" in p["aussi"] else f"/{dom}/", p["excerpt"], p["cover"], "article", ld),
              lastmod=(p.get("updated") or p["date"])[:10])

    # Domaines
    fr = [p for p in posts if CATS[p["cat"]]["domain"] == "francais"]
    cc = epingles_d_abord([p for p in fr if p["cat"] == "cercle-conteur"])
    lec = [p for p in fr if p["cat"] == "lecture"]
    compr = epingles_d_abord([p for p in fr if p["cat"] == "comprehension" or "comprehension" in p["aussi"]])  # « aussi » : jeu rangé dans les deux rubriques
    edl = epingles_d_abord([p for p in fr if p["cat"] == "etude-langue" or "etude-langue" in p["aussi"]])
    ecr = epingles_d_abord([p for p in fr if p["cat"] == "ecriture" or "ecriture" in p["aussi"]])
    def cover_of(lst):
        return next((q["cover"] for q in lst if q["cover"]), "")
    subs = [("cercle-conteur", "Langage oral", "Des contes à raconter ensemble en GS et en CP, avec leurs formules à dire en chœur et des outils pour inventer des histoires.", cc),
            ("lecture", CATS["lecture"]["name"], CATS["lecture"]["desc"], lec),
            ("comprehension", CATS["comprehension"]["name"], CATS["comprehension"]["desc"], compr),
            ("etude-langue", "Étude de la langue", CATS["etude-langue"]["desc"], edl),
            ("ecriture", CATS["ecriture"]["name"], CATS["ecriture"]["desc"], ecr),
            # Raccourci vers les jeux de discrimination visuelle (ils restent aussi dans Lecture)
            ("discrimination-visuelle", "Discrimination visuelle", "Jeux pour bien regarder les lettres et ne plus les confondre (b, d, p, q, m, n, u…) et pour garder plusieurs lettres en tête d'un seul coup d'œil.",
             sorted([q for q in lec if "discrimination-visuelle" in comps(q)], key=lambda q: q["date"], reverse=True)),
            # Rubrique « Évaluations » de Français : les évaluations de français (aussi rangées dans Divers › Évaluations)
            ("evaluations", "Évaluations", "Des évaluations de lecture et de phonologie à faire passer à un élève de la GS au CE2, avec l'enseignant ou en autonomie, avec un compte rendu écrit et des documents papier.",
             epingles_d_abord([q for q in fr if "evaluations" in q["aussi"]]))]
    # Lecture : vignette prise sur un jeu qui n'est pas de discrimination visuelle (ceux-ci ont leur propre vignette)
    vimg_fr = lambda k, lst: (cover_of([q for q in lst if "discrimination-visuelle" not in comps(q)]) if k == "lecture"
                              else cover_of([q for q in lst if q["slug"] == "le-kiosque-des-mots"] + lst) if k == "ecriture" else cover_of(lst))
    vignettes = '<div class="grid quatre">' + "".join(f"""<a class="card" href="/francais/{k}/">
  <div class="card-img">{f'<img src="{esc(vimg_fr(k, lst))}" alt="{esc(t)}" loading="lazy">' if vimg_fr(k, lst) else f'<div class="card-ph">{t[:1]}</div>'}</div>
  <div class="card-body"><span class="chip">{len(lst)} article{'s' if len(lst) > 1 else ''}</span><h3>{t}</h3><p>{d}</p><span class="link">Découvrir →</span></div>
</a>""" for k, t, d, lst in subs) + "</div>"
    write("/francais/", page("Français", f"""<section class="wrap">
  <h1>Français</h1>
  {vignettes}
</section>""", "/francais/", "Français au cycle 2 : contes à raconter en cercle conteur, outils de lecture (tachistoscope, téléprompteurs, jeux de déchiffrage) et jeux de compréhension pour la GS, le CP et le CE1."))
    for k, t, d, lst in subs:
        filtres = ""
        if k == "lecture":
            lst = sorted(lst, key=lambda q: (list(COMPETENCES).index((comps(q) or ["fluence"])[0]), q["title"]))
            # Les trois filtres « Lecture de… » sont toujours affichés, même sans jeu pour l'instant
            toujours = ("sons", "sons-syllabes", "mots", "phrases-textes")
            presentes = [c for c in COMPETENCES if c in toujours or any(c in comps(q) for q in lst)]
            if len(presentes) > 1:
                filtres = ('<div class="chips filtres" role="group" aria-label="Trier par compétence">'
                           '<span class="filtres-label">Trier par :</span>'
                           '<button class="chip active" data-f="" aria-pressed="true">Tout</button>'
                           + "".join(f'<button class="chip" data-f="{c}" aria-pressed="false">{COMPETENCES[c]}</button>' for c in presentes)
                           + '</div><p class="muted filtres-vide" hidden>Les jeux arrivent bientôt&nbsp;!</p>' + FILTRES_JS)
        write(f"/francais/{k}/", page(t, f"""<section class="wrap">
  <nav class="crumbs"><a href="/francais/">Français</a> › {t}</nav>
  <h1>{t}</h1>
  <p class="lead">{d}</p>
  {NOTE_CC if k == "cercle-conteur" else NOTE_LECTURE if k == "lecture" else ""}
  {filtres}
  {grid(ordre_niveaux(lst))}
</section>""", "/francais/", d))
    msubs = [(k, CATS[k]["name"], CATS[k]["desc"], epingles_d_abord([p for p in posts if p["cat"] == k])) for k in ("numeration", "calcul", "problemes")]
    # Rubrique « Évaluations » de Maths : les évaluations de maths (aussi rangées dans Divers › Évaluations)
    msubs.append(("evaluations", "Évaluations", "Des évaluations de maths à faire passer à un élève du cycle 2, avec l'enseignant ou en autonomie, avec un compte rendu écrit à télécharger à la fin.",
                  epingles_d_abord([p for p in posts if "evaluations" in p["aussi"] and CATS.get(p["cat"], {}).get("domain") == "maths"])))
    # Image choisie pour une vignette de sous-rubrique (sinon : couverture du premier article)
    VIGNETTES = {"calcul": "/images/domaines/calcul.jpg", "problemes": "/images/domaines/problemes.jpg", "evaluations": "/images/jeux/bilan-de-maths.jpg"}
    vimg = lambda k, lst: VIGNETTES.get(k) or cover_of(lst)
    mvignettes = '<div class="grid">' + "".join(f"""<a class="card" href="/maths/{k}/">
  <div class="card-img">{f'<img src="{esc(vimg(k, lst))}" alt="{esc(t)}" loading="lazy">' if vimg(k, lst) else f'<div class="card-ph">{t[:1]}</div>'}</div>
  <div class="card-body"><span class="chip">{len(lst)} article{'s' if len(lst) > 1 else ''}</span><h3>{t}</h3><p>{d}</p><span class="link">Découvrir →</span></div>
</a>""" for k, t, d, lst in msubs) + "</div>"
    write("/maths/", page("Maths", f"""<section class="wrap">
  <h1>Maths</h1>
  <p class="lead">Des activités stimulantes pour booster la réussite de vos élèves en mathématiques.</p>
  {NOTE_LECTURE}
  {mvignettes}
</section>""", "/maths/", "Maths au cycle 2 : jeux et outils de numération, de calcul mental et de résolution de problèmes pour la GS, le CP et le CE1."))
    for k, t, d, lst in msubs:
        presentes = [c for c in COMPETENCES if any(c in comps(q) for q in lst)]
        filtres = ""
        if len(presentes) > 1:  # onglets (ex. Addition / Multiplication sur la page Calcul)
            lst = sorted(lst, key=lambda q: (list(COMPETENCES).index((comps(q) or presentes)[0]), q["title"]))
            filtres = ('<div class="chips filtres" role="group" aria-label="Trier par opération">'
                       '<span class="filtres-label">Trier par :</span>'
                       '<button class="chip active" data-f="" aria-pressed="true">Tout</button>'
                       + "".join(f'<button class="chip" data-f="{c}" aria-pressed="false">{COMPETENCES[c]}</button>' for c in presentes)
                       + '</div>' + FILTRES_JS)
        write(f"/maths/{k}/", page(t, f"""<section class="wrap">
  <nav class="crumbs"><a href="/maths/">Maths</a> › {t}</nav>
  <h1>{t}</h1>
  <p class="lead">{d}</p>
  {filtres}
  {grid(ordre_niveaux(lst)) if lst else '<div class="empty">Les premières ressources arrivent bientôt.</div>'}
</section>""", "/maths/", d))
    dsubs = [(k, CATS[k]["name"], CATS[k]["desc"], epingles_d_abord([p for p in posts if p["cat"] == k or k in p["aussi"]])) for k in ("maitre-e", "evaluations", "metacognition", "memorisation", "methode")]
    DVIGNETTES = {"maitre-e": "/images/domaines/divers.jpg", "evaluations": "/images/jeux/bilan-de-lecture.jpg", "metacognition": "/images/domaines/metacognition.jpg", "memorisation": "/images/domaines/memorisation-2.jpg", "methode": "/images/domaines/methode.jpg"}
    dvignettes = '<div class="grid">' + "".join(f"""<a class="card" href="/divers/{k}/">
  <div class="card-img"><img src="{DVIGNETTES[k]}" alt="{esc(t)}" loading="lazy"></div>
  <div class="card-body"><span class="chip">{len(lst)} article{'s' if len(lst) > 1 else ''}</span><h3>{esc(t)}</h3><p>{d}</p><span class="link">Découvrir →</span></div>
</a>""" for k, t, d, lst in dsubs) + "</div>"
    write("/divers/", page("Divers", f"""<section class="wrap">
  <h1>Divers</h1>
  <p class="lead">Des pistes variées pour stimuler la motivation, la métacognition et la mémorisation, et des méthodes pour apprendre.</p>
  {dvignettes}
</section>""", "/divers/", "Pistes variées pour les enseignants du cycle 2 : aide pédagogique spécialisée (maître E, RASED), évaluations, motivation et métacognition."))
    for k, t, d, lst in dsubs:
        write(f"/divers/{k}/", page(t, f"""<section class="wrap">
  <nav class="crumbs"><a href="/divers/">Divers</a> › {esc(t)}</nav>
  <h1>{esc(t)}</h1>
  <p class="lead">{d}</p>
  {grid(ordre_niveaux(lst))}
</section>""", "/divers/", d))

    evals = epingles_d_abord([p for p in posts if p["cat"] == "evaluations" or "evaluations" in p["aussi"]])
    write("/evaluations/", page("Évaluations", f"""<section class="wrap">
  <h1>Évaluations</h1>
  <p class="lead">Des évaluations de lecture, de phonologie et de maths, de la GS au CE2, à faire passer à un élève avec l'enseignant ou en autonomie. Une évaluation différente par niveau, appuyée sur les attendus officiels, avec un compte rendu écrit et un document à imprimer à la fin.</p>
  {grid(ordre_niveaux(evals)) if evals else '<div class="empty">Les premières évaluations arrivent bientôt.</div>'}
  <div class="prose">
    <h2>Comment ça marche&nbsp;?</h2>
    <ul>
      <li><strong>Deux réglages seulement</strong>&nbsp;: le niveau de l'élève et le moment de l'année (début, milieu ou fin).</li>
      <li><strong>Deux modes</strong>&nbsp;: tout validé par l'enseignant, ou élève en autonomie.</li>
      <li><strong>Aucun prénom enregistré</strong>&nbsp;: le prénom sert seulement au document téléchargé à la fin.</li>
      <li><strong>Un document à imprimer</strong> pour garder une trace écrite.</li>
    </ul>
    <p class="muted">Ces évaluations sont de simples outils d'observation&nbsp;: elles n'ont aucune valeur officielle et ne remplacent ni les évaluations nationales ni le regard de l'enseignant.</p>
  </div>
</section>""", "/evaluations/", "Évaluations de lecture et de maths gratuites pour le cycle 2 (GS, CP, CE1, CE2) : une évaluation par niveau, avec l'enseignant ou en autonomie, et un document à imprimer."))

    write("/enseignants/", page("Enseignants", """<section class="wrap narrow prose">
  <h1>Enseignants&nbsp;: comment utiliser le site</h1>
  <p class="lead">Tout est gratuit, sans publicité et sans inscription. Vos élèves n'ont besoin d'aucun compte&nbsp;: un navigateur suffit, sur ordinateur, tablette, téléphone ou TBI.</p>

  <h2>🔎 1. Trouver un jeu</h2>
  <ul>
    <li><strong>Par matière</strong>&nbsp;: les onglets <a href="/francais/">Français</a>, <a href="/maths/">Maths</a> et <a href="/divers/">Divers</a> rangent les jeux par compétence (sons, syllabes, mots, phrases, numération, calcul…).</li>
    <li><strong>Par niveau ou par support</strong>&nbsp;: le <a href="/outils-pedagogiques/#tri">catalogue</a> trie tous les jeux par classe, de la GS au CM2.</li>
    <li><strong>Sur chaque vignette</strong>&nbsp;: la classe, le nombre de joueurs et les supports&nbsp;: 🖥️ à l'écran, 📽️ projetable, 🖨️ à imprimer, 📱 sur plusieurs écrans, 🎤 avec le micro.</li>
  </ul>

  <h2>▶️ 2. Lancer une partie</h2>
  <ul>
    <li><strong>Plein écran</strong>&nbsp;: le bouton au-dessus du jeu le fixe à l'écran. Seul «&nbsp;✕ Quitter le jeu&nbsp;» le referme, même si un élève glisse le doigt ou appuie sur retour.</li>
    <li><strong>Test rapide de niveau</strong>&nbsp;: au début de nombreux jeux, quelques questions choisissent le bon niveau. Vous pouvez aussi le choisir vous-même.</li>
    <li><strong>Au tableau</strong>&nbsp;: les jeux 📽️ se projettent pour un travail collectif.</li>
    <li><strong>Sur plusieurs écrans</strong>&nbsp;: votre écran crée la partie et affiche un code de 4 lettres&nbsp;; chaque tablette tape ce code et un nom d'équipe.</li>
    <li><strong>Avec le micro</strong>&nbsp;: les jeux 🎤 écoutent l'élève lire. Ouvrez-les avec Chrome, Edge ou Firefox.</li>
    <li><strong>Vos propres mots</strong>&nbsp;: plusieurs jeux acceptent votre liste de mots, votre dictée de la semaine ou votre texte de fluence.</li>
  </ul>

  <h2>🖨️ 3. Imprimer</h2>
  <p>Beaucoup de jeux proposent un jeu de cartes ou une fiche avec son corrigé. Le tableau <a href="/outils-a-imprimer/">Outils à imprimer</a> les rassemble tous, avec les compétences travaillées.</p>

  <h2>🛫 4. Suivre vos élèves</h2>
  <ul>
    <li><strong><a href="/post/la-tour-de-controle/">La tour de contrôle</a></strong>&nbsp;: l'élève y écrit son prénom, puis ses résultats dans tous les jeux s'enregistrent sur l'appareil. Le bouton «&nbsp;Enseignant&nbsp;» montre le carnet de chaque élève et copie son bilan. Rien n'est envoyé sur Internet.</li>
    <li><strong>L'<a href="/enseignant">espace enseignant</a></strong>&nbsp;: pour retrouver vos élèves sur tous les appareils, créez votre classe (un pseudo et un mot de passe, sans e-mail). Chaque élève choisit un animal avec le code de classe&nbsp;: aucun prénom n'est en ligne. La page «&nbsp;Ma classe&nbsp;» montre les résultats et la liste «&nbsp;à revoir&nbsp;» de chacun.</li>
    <li><strong>Ce qui est raté revient</strong>&nbsp;: un calcul ou un mot raté est reproposé à la partie suivante, puis le lendemain, 3 jours et 7 jours plus tard, jusqu'à ce qu'il soit su.</li>
  </ul>

  <h2>📝 5. Évaluer</h2>
  <ul>
    <li><strong>Les <a href="/evaluations/">évaluations</a></strong> de lecture, de phonologie et de maths (GS au CE2) se font avec vous ou en autonomie, et donnent un document à imprimer.</li>
    <li><strong>Un compte rendu tout prêt</strong>, pour l'équipe pédagogique ou pour les parents&nbsp;: rédigé sur l'appareil, ou par l'IA si vous le souhaitez (compte sans e-mail). Le prénom n'est jamais envoyé.</li>
    <li><strong>En lecture</strong>, chaque son est classé (automatisé, hésitant, non acquis) et un parcours de remédiation est proposé.</li>
  </ul>
  <p class="muted">Ce sont de simples outils d'observation, sans valeur officielle.</p>

  <h2>🧭 6. Aider un élève en difficulté</h2>
  <p>La rubrique <a href="/divers/maitre-e/">Maître E</a> propose des synthèses courtes et <a href="/post/seances-lecture-enfant-dyslexique/">24 séances de lecture</a> pour un enfant dyslexique, avec leur document élève à imprimer.</p>

  <h2>📮 7. Me dire ce qui vous manque</h2>
  <p>Une idée, un bug, un besoin pour votre classe&nbsp;? Écrivez dans <a href="/boite-aux-lettres/">la boîte aux lettres</a>&nbsp;: c'est anonyme et ça prend une minute.</p>
  <p class="muted">Le détail, jeu par jeu&nbsp;: <a href="/post/ce-que-le-site-propose-aux-enseignants/">ce que le site propose aux enseignants</a>.</p>
</section>""", "/enseignants/", "Mode d'emploi de Toujours cap ! pour les enseignants : trouver un jeu par niveau, le lancer en plein écran ou sur plusieurs tablettes, imprimer, suivre ses élèves et les évaluer.",
        jsonld=[{"@context": "https://schema.org", "@type": "WebPage", "name": "Enseignants : comment utiliser le site", "url": SITE + "/enseignants/", "inLanguage": "fr-FR",
                 "audience": {"@type": "EducationalAudience", "educationalRole": "teacher"}}]))

    write("/qui-suis-je/", page("Qui suis-je ?", """<section class="wrap narrow prose">
  <h1>Qui suis-je&nbsp;?</h1>
  <p class="lead">Bienvenue sur ce site&nbsp;!</p>
  <p>Je suis enseignant spécialisé et j'occupe la fonction d'ESADP depuis quelques années.</p>
  <p>Je vous propose sur ce site minimaliste les outils que j'utilise au quotidien.</p>
  <p>Si j'ai choisi «&nbsp;Toujours cap&nbsp;!&nbsp;», c'est que je suis profondément convaincu que la première attitude à avoir en tant qu'enseignant, c'est de <strong>croire en nos élèves</strong>&nbsp;!</p>
  <p>Ce site a été construit à l'aide de l'IA. N'ayant pas de compétences pour coder en HTML&nbsp;🙂, j'ai enfin pu mettre en images et en textes ce que je souhaitais partager depuis longtemps.</p>
  <p>N'hésitez pas à m'envoyer vos commentaires, ou à glisser un mot dans la <a href="/boite-aux-lettres/">boîte aux lettres</a>&nbsp;📮.</p>
""" + (KOFI_HTML if KOFI_ACTIF else "") + """  <p><a class="btn" href="/outils-pedagogiques/">Découvrir les outils</a></p>
""" + (f"""  <aside class="don">
    <span class="don-tasse" aria-hidden="true">☕</span>
    <div>
      <h2>Un café pour soutenir le site&nbsp;?</h2>
      <p>Tout est gratuit ici. Si ces outils vous rendent service, vous pouvez participer aux frais (hébergement, nom de domaine) en m'offrant un café à 1&nbsp;€.</p>
      <a class="btn btn-don" href="{DON_URL}" target="_blank" rel="noopener">Offrir un café — 1&nbsp;€</a>
    </div>
  </aside>
""" if DON_URL else "") + """</section>""", "/qui-suis-je/", "Présentation de l'auteur du site : enseignant spécialisé, ESADP, qui partage ses outils pédagogiques du quotidien."))
    write("/boite-aux-lettres/", page("La boîte aux lettres", BAL_HTML.replace("__BESOINS__", json.dumps(BAL_BESOINS, ensure_ascii=False)).replace("__PROFILS__", json.dumps(BAL_PROFILS, ensure_ascii=False)),
        "/boite-aux-lettres/", "Donnez votre avis sur Toujours cap ! : une note de 1 à 10 et vos besoins (jeux, évaluations, fiches). Anonyme, sans nom ni e-mail."))
    write("/confidentialite/", page("Confidentialité et mentions légales", """<section class="wrap narrow prose">
  <h1>Confidentialité et mentions légales</h1>
  <p class="lead">Ce site ne vend rien, n'affiche aucune publicité et ne vous suit pas d'un site à l'autre.</p>

  <h2>Éditeur et hébergeur</h2>
  <p>Toujours cap&nbsp;! est un site personnel et non commercial, édité par un enseignant à titre non professionnel. Conformément à l'article 6-III-2 de la loi n°&nbsp;2004-575 du 21 juin 2004 (LCEN), l'éditeur a choisi de rester anonyme&nbsp;: ses coordonnées ont été communiquées à l'hébergeur.</p>
  <p><strong>Hébergeur</strong>&nbsp;: Cloudflare, Inc., 101 Townsend St, San Francisco, CA 94107, États-Unis — +1 (650) 319-8930 — cloudflare.com.</p>
  <p>Contenus sous licence <a href="https://creativecommons.org/licenses/by-nc-sa/4.0/deed.fr" rel="license noopener" target="_blank">CC BY-NC-SA 4.0</a>, sauf les éléments ci-dessous.</p>
  <h2 id="credits">Crédits des images et des polices</h2>
  <p>Ces éléments ne sont pas couverts par la licence CC du site : ils restent soumis à leur propre licence.</p>
  <ul>
    <li>Photos d'animaux du puzzle magique (<a href="https://unsplash.com/license" rel="noopener" target="_blank">licence Unsplash</a>) : renard Nathan Anderson ; éléphants Photos By Beks ; baleine Todd Cravens ; tigre Srivenkata Subramanian ; caméléon Pierre Bamin ; tortue Oleksandr Sushko.</li>
    <li>Photos de « La phrase en désordre » et de « Qui fait quoi ? » (<a href="https://unsplash.com/license" rel="noopener" target="_blank">licence Unsplash</a>) : Vitalii Khodzinskyi, Vantage Point Photographers, Michał Parzuchowski, DOKYUNG KIM, Markus Spiske, Dave Kim, Vika Fleysher, Jerry Wang, WONSUNG JANG, Jonathan Borba, Sergej, Nathan Hanna, Stephen Andrews, Xavi Cabrera, Shalev Cohen, Christian Bowen, MI PHAM, Myles Tan, Aarón Blanco Tejedor.</li>
    <li>Photos des niveaux 4 à 6 de « Quelle phrase pour cette image ? » (<a href="https://unsplash.com/license" rel="noopener" target="_blank">licence Unsplash</a>) : Egor Litvinov, Oli Zubenko, Anastasiya Romanova, Priscilla Du Preez, Michael Oxendine, Alvan Nee, Andrew S, Richard Stachmann, Jari Hytönen, Lavish Malar, Tanner Yould, Kyle Hinkson, Hamed darzi, Patrick Fore, Paige Cody, Nathan Dumlao, Renaud Confavreux, Kuanish Reymbaev, Thandy Yung, Chris McIntosh, Markus Spiske, Phillip Flores, Ihnatsi Yfull.</li>
    <li>Photos du diaporama « Se tromper, ça sert à quoi ? » (<a href="https://unsplash.com/license" rel="noopener" target="_blank">licence Unsplash</a>) : Annie Spratt, Christian Agbede, Caleb Woods, et une photo Unsplash dont l'auteur reste à préciser.</li>
    <li>Illustrations marquées « Canva » : réalisées avec Canva, selon les conditions d'utilisation de Canva.</li>
    <li>Police cursive <a href="https://marelle.forge.apps.education.fr/" rel="noopener" target="_blank">Marelle</a> (Ministère de l'Éducation nationale, L. Bourcellier, J. Fabreguettes, R. Wagner) : <a href="/fonts/Marelle-OFL.txt">SIL Open Font License 1.1</a>.</li>
  </ul>

  <h2>Ce qui n'est jamais fait</h2>
  <ul>
    <li>Aucun cookie publicitaire ni outil de suivi externe (pas de Google Analytics, pas de pixel Facebook).</li>
    <li>Aucune adresse IP enregistrée.</li>
    <li>Les polices de caractères sont hébergées sur le site lui-même&nbsp;: votre navigateur ne contacte pas Google pour les afficher.</li>
    <li>Aucun prénom d'élève n'est enregistré sur le site.</li>
  </ul>

  <h2>Ce qui est enregistré, et pourquoi</h2>
  <ul>
    <li><strong>Mesure d'audience maison</strong>&nbsp;: page vue, temps passé, provenance (site d'origine), pays et région, utilisation des jeux. Un visiteur n'est reconnu que le temps d'une journée, par une empreinte chiffrée qui ne contient pas son adresse IP. Un simple repère «&nbsp;déjà venu&nbsp;» (sans identifiant) est gardé dans votre navigateur.</li>
    <li><strong>Commentaires</strong>&nbsp;: le nom ou pseudo que vous choisissez et votre message, lus avant publication. Une alerte de nouveau commentaire est transmise par le service d'e-mail Resend. Mettez un pseudo si vous ne voulez pas apparaître sous votre nom.</li>
    <li><strong>Boîte aux lettres</strong>&nbsp;: la note, ce qui vous a plu, les besoins cochés, votre message et, si vous le choisissez, votre profil (enseignant, parent…), sans nom ni e-mail. Pour limiter les abus, le nombre de lettres du jour est compté par connexion internet, au moyen d'une empreinte chiffrée valable une journée qui ne contient pas l'adresse IP.</li>
    <li><strong>Évaluations de lecture et de maths</strong>&nbsp;: seulement le niveau, le moment de l'année et les résultats, pour calculer les moyennes du site. Le prénom éventuel ne sert qu'au document téléchargé et reste sur votre appareil.</li>
    <li><strong>Suivi des élèves par l'enseignant</strong>&nbsp;: des pseudos d'animaux et les résultats des jeux, effacés au plus tard au bout de 400 jours. Les vrais prénoms restent sur l'appareil de l'enseignant.</li>
    <li><strong>Jeux à plusieurs écrans</strong>&nbsp;: le nom d'équipe ou de joueur saisi et les scores, effacés après 24&nbsp;heures.</li>
    <li><strong>Comptes</strong>&nbsp;: pour le compte rendu rédigé par IA des évaluations, un pseudo et un mot de passe (chiffré, jamais lisible), sans e-mail, et le nombre de comptes rendus du jour. Pour limiter les abus, le nombre de comptes créés et de comptes rendus du jour est aussi compté par connexion internet, au moyen d'une empreinte chiffrée valable une journée qui ne contient pas l'adresse IP. Si vous faites une demande écrite pour en avoir davantage, son texte est gardé avec votre pseudo ; l'e-mail, facultatif, n'est vu que par l'administrateur et il est effacé dès que la demande a reçu une réponse. Vous pouvez supprimer votre compte (et vos demandes) à tout moment, depuis la fin d'une évaluation.</li>
    <li><strong>Préférences</strong>&nbsp;: certains jeux gardent vos réglages et vos résultats dans votre navigateur (stockage local). Ils ne quittent pas votre appareil&nbsp;; vous pouvez les effacer en supprimant les données du site dans votre navigateur.</li>
  </ul>

  <h2>Services extérieurs utilisés par certains jeux</h2>
  <ul>
    <li><strong>Micro et dictée vocale</strong>&nbsp;: quand un jeu propose de parler, la transcription est faite par votre navigateur (dans Chrome, par les serveurs de Google). Aucun enregistrement de voix d'élève n'est conservé par le site.</li>
    <li><strong>Correction par IA</strong>&nbsp;: dans les jeux qui la proposent, la phrase de l'élève (texte seulement, sans nom) est envoyée à Anthropic (Claude) pour être corrigée. Ne faites pas écrire de prénom ou d'information personnelle dans ces phrases.</li>
    <li><strong>Compte rendu rédigé par IA</strong>&nbsp;: les résultats de l'évaluation et vos observations, sans prénom (il est remplacé par «&nbsp;l'élève&nbsp;» avant l'envoi), sont envoyés à Anthropic (Claude) pour rédiger le texte. Le site ne garde pas le compte rendu. N'écrivez pas d'autre information personnelle dans les observations.</li>
    <li><strong>Anti-robot</strong>&nbsp;: Cloudflare Turnstile peut vérifier que vous n'êtes pas un robot.</li>
    <li><strong>Dons</strong>&nbsp;: le bouton «&nbsp;Offrir un café&nbsp;» de la page Qui suis-je&nbsp;? est fourni par Ko-fi, qui traite seul les paiements.</li>
  </ul>

  <h2>Vos droits</h2>
  <p>Vous pouvez demander à consulter, corriger ou supprimer un commentaire ou toute donnée vous concernant&nbsp;: laissez un commentaire en précisant «&nbsp;à ne pas publier&nbsp;» (il est lu avant toute publication). Vous pouvez aussi saisir la <a href="https://www.cnil.fr/fr/plaintes" target="_blank" rel="noopener">CNIL</a>.</p>
  <p class="muted">Mise à jour : novembre 2026.</p>
</section>""", "", "Confidentialité et mentions légales du site Toujours cap ! : données enregistrées, services utilisés, hébergeur, vos droits."))

    domains = [
        ("/francais/", "Lecture · Compréhension · Langage oral · Étude de la langue", "Français", "Découvrez des activités ludiques testées et validées par nos petits écoliers.", "/images/domaines/lettrine.jpg"),
        ("/maths/", "Numération · Calcul", "Maths", "Des activités stimulantes pour booster la réussite de vos élèves en mathématiques.", "/images/domaines/maths.jpg"),
        ("/divers/", "Motivation · Métacognition", "Divers", "Découvrez des pistes variées pour stimuler la motivation et la métacognition.", "/images/domaines/divers.jpg"),
    ]
    dcards = '<div class="grid">' + "".join(f"""<a class="card" href="{h}">
  <div class="card-img"><img src="{img}" alt="{esc(t)}" loading="lazy"></div>
  <div class="card-body"><span class="chip">{tag}</span><h3>{t}</h3><p>{d}</p><span class="link">Découvrir →</span></div>
</a>""" for h, tag, t, d, img in domains) + "</div>"
    timp, nimp = tableau_imprimer(posts)
    write("/outils-a-imprimer/", page("Outils à imprimer", f"""<section class="wrap">
  <nav class="crumbs"><a href="/outils-pedagogiques/">Outils pédagogiques</a> › Outils à imprimer</nav>
  <h1>Tous les outils à imprimer</h1>
  <p class="lead">{nimp} outils du site proposent une version papier&nbsp;: jeux de cartes, fiches d'exercices, bilans de partie, documents d'évaluation… Le document se prépare dans l'outil (bouton 🖨️), puis s'imprime ou se télécharge. Ce tableau se met à jour tout seul à chaque nouvel outil.</p>
  {timp}
</section>""", "/outils-pedagogiques/", f"{nimp} outils pédagogiques gratuits à imprimer pour le cycle 2 : jeux de cartes, fiches d'exercices avec corrigé, bilans et documents d'évaluation, de la GS au CE2."))

    write("/outils-pedagogiques/", page("Outils pédagogiques", f"""<section class="wrap sur-fond">
  <h1>Notre catalogue d'outils</h1>
  <p class="lead">Des ressources prêtes à l'emploi pour votre classe, à destination de tous mais particulièrement des élèves à besoin éducatif particulier.</p>
  <p><a class="btn" href="/outils-a-imprimer/">🖨️ Tous les outils à imprimer, en un tableau</a></p>
  {arbre(posts)}
  {dcards}
</section>""", "/outils-pedagogiques/", "Catalogue d'outils pédagogiques gratuits pour le cycle 2 et l'enseignement spécialisé : lecture, contes, numération, prêts à utiliser en classe."))

    # Accueil
    njeux = sum(1 for p in posts if p["jeu"])
    jeux, articles = [p for p in posts if p["jeu"]][:6], [p for p in posts if not p["jeu"]][:3]
    PORTES = [("/francais/lecture/", "📖", "Lecture", "Sons, syllabes, mots, phrases"),
              ("/maths/", "🔢", "Maths", "Nombres, calcul, problèmes"),
              ("/evaluations/", "📝", "Évaluations", "Faire le point sur un élève"),
              ("/outils-a-imprimer/", "🖨️", "À imprimer", "Cartes, fiches, plateaux"),
              ("/enseignants/", "🧑‍🏫", "Enseignants", "Comment utiliser le site"),
              ("/divers/maitre-e/", "🧭", "Maître E", "Élèves en difficulté, dyslexie")]
    portes = '<nav class="portes" aria-label="Accès rapide">' + "".join(
        f'<a class="porte" href="{h}" style="--p:{c}"><span class="porte-ic" aria-hidden="true">{ic}</span><strong>{t}</strong><span>{d}</span></a>' for (h, ic, t, d), c in zip(PORTES, ("#fde7d9", "#e3f0ec", "#fff1c9", "#e8e4f6", "#fde2e7", "#dff0f7"))) + "</nav>"
    write("/", page("Toujours cap !", f"""<section class="hero">
  <div class="wrap hero-inner">
    <div>
      <h1 class="bienvenue">Bonjour et bienvenue&nbsp;!&nbsp;<span aria-hidden="true">👋</span></h1>
      <p class="sous-titre">Apprendre en jouant&nbsp;!</p>
      <p class="lead">Ici, on apprend à lire et à compter en jouant. Je partage avec vous {njeux} jeux et outils, de la GS au CE2 surtout&nbsp;: gratuits, sans publicité et sans inscription, pour la classe comme pour la maison.</p>
      <p class="note-accueil">À l'écran, projetés au tableau, sur plusieurs écrans à la fois, au micro ou imprimés.<br>Apprendre, c'est s'élancer, sauter, oser, changer, bousculer son point de vue&nbsp;!</p>
      <p><a class="btn" href="/outils-pedagogiques/">Découvrir les {njeux} jeux et les {len(posts) - njeux} articles</a></p>
    </div>
    <figure class="hero-cadre">
      <img class="hero-img" fetchpriority="high" src="/images/accueil/saut-toujours-cap-titre.jpg" alt="Toujours cap ! Un enfant saute d'un ponton dans la mer, bras et jambes écartés" width="1170" height="780">
    </figure>
  </div>
</section>
<section class="wrap" style="padding-top:24px">
  <h2 style="margin-top:0">Par où commencer&nbsp;?</h2>
  {portes}
</section>
<section class="wrap" style="padding-top:24px">
  <h2 style="margin-top:0">Derniers jeux</h2>
  {grid(jeux)}
  <p><a class="btn" href="/outils-pedagogiques/">Tous les jeux</a></p>
</section>
<section class="wrap" style="padding-top:24px">
  <h2 style="margin-top:0">Derniers articles pour les enseignants</h2>
  {grid(articles)}
  <p><a class="btn" href="/divers/maitre-e/">Tous les articles</a></p>
</section>""", "/", jsonld=[
        {"@context": "https://schema.org", "@type": "WebSite", "name": SITE_NAME, "url": SITE + "/", "inLanguage": "fr-FR",
         "description": "Jeux et outils pédagogiques gratuits pour les cycles 2 et 3, en classe ou à la maison : lecture, contes du cercle conteur, numération, calcul, évaluations."},
        {"@context": "https://schema.org", "@type": "Organization", "name": SITE_NAME, "url": SITE + "/", "logo": SITE + "/logo.png"}]),
        lastmod=max(p["date"] for p in posts)[:10])

    # Outils autonomes (affichés en iframe) : description et page de référence pour Google
    for src, (canon, d) in TOOL_CANON.items():
        path = os.path.join(OUT, src.strip("/"))
        if not src.startswith("/outils/") or not os.path.exists(path):
            continue
        with open(path) as f:
            h = f.read()
        if 'rel="canonical"' not in h:
            tags = f'<link rel="canonical" href="{SITE}{canon}">' + (f'<meta name="description" content="{esc(meta_desc(d))}">' if d else "")
            h = h.replace("</title>", "</title>" + tags, 1) if "</title>" in h else h.replace("<head>", "<head>" + tags, 1)
            with open(path, "w") as f:
                f.write(h)

    # 404 + redirections Cloudflare
    write("/404.html", page("Page introuvable", """<section class="wrap narrow"><h1>Page introuvable</h1>
<p class="lead">Cette page n'existe pas ou a déménagé.</p><p><a class="btn" href="/">Retour à l'accueil</a></p></section>""", noindex=True),
          sitemap=False)
    redirects = ["/langue-francaise /francais/ 301",
                 "/langue-francaise-1 /maths/ 301", "/langue-francaise-2 /divers/ 301",
                 "/blog/categories/cercle-conteur /francais/cercle-conteur/ 301",
                 "/blog/categories/num%C3%A9ration /maths/numeration/ 301",
                 "/blog/categories/fran%C3%A7ais /francais/ 301"]
    for p in data["posts"]:
        if p["slug"] != ascii_slug(p["slug"]):
            from urllib.parse import quote
            redirects.append(f"/post/{quote(p['slug'])} /post/{ascii_slug(p['slug'])}/ 301")
    # ancien article « Lecture rapide, fluence » : ses trois outils sont devenus des articles
    redirects += ["/post/lecture-rapide-de-mots-avec-le-tachitoscope/ /francais/lecture/ 301",
                  "/francais/lecture/tachistoscope/ /post/lecture-rapide-de-mots-tachistoscope/ 301",
                  "/francais/lecture/teleprompteur-de-lecture/ /post/teleprompteur-de-lecture/ 301",
                  "/francais/lecture/teleprompteur-a-l-ecoute/ /post/teleprompteur-a-l-ecoute/ 301",
                  "/parents/ /outils-pedagogiques/ 301", "/parents /outils-pedagogiques/ 301"]
    # ancien blog : la liste de toutes les ressources est sur /outils-pedagogiques/, les catégories dans leurs onglets
    redirects += ["/post/dix-seances-lecture-enfant-dyslexique/ /post/seances-lecture-enfant-dyslexique/ 301"]  # article passé de 10 à 24 séances
    redirects += ["/blog/ /outils-pedagogiques/ 301", "/blog /outils-pedagogiques/ 301"]
    redirects += [f"/blog/{k}/ /{v['domain']}/{k}/ 301" for k, v in CATS.items()]
    # dossiers d'images repérés par Google dans le code des jeux (ce ne sont pas des pages) : vers l'article du jeu
    redirects += ["/images/fusees-syllabes/ /post/les-fusees-des-syllabes/ 301",
                  "/images/fusees-syllabes/mots/ /post/les-fusees-des-syllabes/ 301",
                  "/images/mistigri/ /post/le-mistigri-des-attitudes/ 301",
                  "/images/kiosque/mots/ /post/le-kiosque-des-mots/ 301"]
    with open(os.path.join(OUT, "_headers"), "w") as f:  # jeux : toujours la dernière version
        f.write("/outils/*\n  Cache-Control: no-cache\n"
                # polices : ne changent jamais ; images : revérifiées au plus une fois par semaine (moins de requêtes, pages plus rapides)
                "/fonts/*\n  Cache-Control: public, max-age=31536000, immutable\n"
                "/images/*\n  Cache-Control: public, max-age=604800, stale-while-revalidate=86400\n")
    with open(os.path.join(OUT, "_redirects"), "w") as f:
        f.write("\n".join(redirects) + "\n")
    with open(os.path.join(OUT, "titres.json"), "w") as f:  # titres des pages, pour /admin/stats
        json.dump(TITRES, f, ensure_ascii=False)
    with open(os.path.join(OUT, "robots.txt"), "w") as f:
        f.write(f"User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /api/\n\nSitemap: {SITE}/sitemap.xml\n")
    defaut = max(p["date"] for p in posts)[:10]
    urls = "".join(f"  <url><loc>{SITE}{path}</loc><lastmod>{lm or defaut}</lastmod>"
                   + (f"<image:image><image:loc>{esc(img)}</image:loc></image:image>" if img else "") + "</url>\n"
                   for path, lm, img in sorted(SITEMAP, key=lambda x: (x[0] != "/", x[0])))
    with open(os.path.join(OUT, "sitemap.xml"), "w") as f:
        f.write(f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n{urls}</urlset>\n')
    # Mesure d'audience des jeux (parties, temps de jeu, documents) : mesure.js chargé en premier dans chaque jeu.
    for nom in os.listdir(os.path.join(OUT, "outils")):
        if nom.endswith(".html"):
            chemin = os.path.join(OUT, "outils", nom)
            txt = open(chemin).read()
            if "mesure.js" not in txt:
                motif = r"(<meta charset[^>]*>)" if re.search(r"<meta charset", txt, re.I) else r"(<head[^>]*>)"
                txt = re.sub(motif, r'\1\n<script src="/outils/mesure.js"></script>', txt, count=1, flags=re.I)
                open(chemin, "w").write(txt)
    # Jeux → article qui les contient (pour /admin/stats).
    jeux = {}
    for d in sorted(os.listdir(os.path.join(OUT, "post"))):
        f = os.path.join(OUT, "post", d, "index.html")
        if not os.path.exists(f):
            continue
        txt = open(f).read()
        h1 = re.search(r"<h1[^>]*>(.*?)</h1>", txt, re.S)
        titre = html.unescape(re.sub(r"<[^>]+>", "", h1.group(1))).strip() if h1 else d
        for j in re.findall(r'<iframe[^>]+src="/outils/([a-z0-9-]+)', txt):
            jeux.setdefault(j, {"titre": titre, "article": f"/post/{d}/"})
    # Versions à imprimer ouvertes depuis un jeu (ex. le-jour-du-marche-a-imprimer) : titre du jeu.
    for j in [x for x in jeux if f"{x}-a-imprimer" not in jeux and os.path.exists(os.path.join(OUT, "outils", f"{x}-a-imprimer.html"))]:
        jeux[f"{j}-a-imprimer"] = {"titre": f"{jeux[j]['titre']} (version à imprimer)", "article": jeux[j]["article"]}
    with open(os.path.join(OUT, "outils", "contes-voix.json"), "w") as f:  # liste du studio (contes du cercle conteur)
        json.dump(CONTES_VOIX, f, ensure_ascii=False)
    with open(os.path.join(OUT, "jeux.json"), "w") as f:
        json.dump(jeux, f, ensure_ascii=False)
    print(f"OK : {len(posts)} articles, {len(SITEMAP)} pages dans le sitemap")


if __name__ == "__main__":
    main()
