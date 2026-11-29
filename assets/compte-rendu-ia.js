/* Toujours cap ! — Compte rendu des évaluations, commun à toutes les évaluations.
   Deux versions : SANS IA (construite sur l'appareil à partir des résultats, sans compte ni limite, rien n'est envoyé)
   et AVEC IA (facultative, rédigée par Claude, Anthropic).
   Utilisation, à la fin d'une évaluation :
     CompteRenduIA.monter(element, { outil:"lecture", titre:"Évaluation de lecture",
       donnees:()=>texte anonyme des résultats, prenom:()=>prénom saisi (jamais envoyé),
       contexte:()=>[lignes de contexte], items:()=>[{groupe,titre,score,cl:'p-a'|'p-e'|'p-n',detTxt}],
       obs:()=>observations de l'adulte });
   Version IA :
   Inscription obligatoire (pseudo + mot de passe, sans e-mail), 3 comptes rendus par jour et par compte
   et 3 par connexion internet ; au-delà, demande écrite (lue sur /admin/comptes).
   L'administrateur (pseudo « admin ») n'a pas de limite. Le prénom n'est jamais envoyé :
   il est remplacé par « l'élève » avant l'envoi et ajouté seulement dans le document Word. */
(function(){
  const API='/api/compte-rendu',API_C='/api/compte',KOFI='https://ko-fi.com/Z5K629G818',CLE='tc_jeton';
  const CSS=`
  .cria{background:#fff;border:2px solid #b9a6e0;border-radius:16px;padding:16px 18px;margin:16px 0;font-family:inherit;color:#2c3440}
  .cria h3{margin:0 0 6px;color:#5b3fa0;font-size:1.15rem}
  .cria .cria-cout{background:#f5f0ff;border-radius:12px;padding:10px 12px;font-size:.92rem;line-height:1.45;margin:6px 0 12px}
  .cria .cria-cout a{color:#5b3fa0;font-weight:700}
  .cria label{display:inline-block;margin:4px 14px 4px 0;cursor:pointer}
  .cria input[type=text],.cria input[type=password]{font:inherit;padding:7px 10px;border:1px solid #cfc6b4;border-radius:8px;width:min(100%,230px)}
  .cria button{font:inherit;border:0;border-radius:12px;padding:9px 15px;cursor:pointer;background:#ece6f8;color:#3b2a6b;font-weight:700;margin:4px 6px 4px 0}
  .cria button.cria-prim{background:#6b4fbb;color:#fff}
  .cria button:disabled{opacity:.5;cursor:not-allowed}
  .cria button.cria-lien{background:none;padding:2px 4px;color:#6b7280;font-weight:400;text-decoration:underline;font-size:.88rem}
  .cria .cria-etat{font-size:.92rem;color:#4b5563;margin:4px 0 8px}
  .cria .cria-msg{font-size:.9rem;color:#a35a00;min-height:1.2em;margin:6px 0}
  .cria .cria-texte{border:1px dashed #b9a6e0;border-radius:12px;padding:10px 14px;margin:10px 0;line-height:1.5;outline:none;background:#fdfcff}
  .cria .cria-texte:focus{border-style:solid}
  .cria .cria-texte h4{margin:.8em 0 .3em;color:#5b3fa0;font-size:1rem}
  .cria .cria-texte h4:first-child{margin-top:0}
  .cria .cria-texte p{margin:.3em 0}.cria .cria-texte ul{margin:.3em 0;padding-left:0;list-style:none}
  .cria .cria-note{font-size:.82rem;color:#6b7280}
  .cria .cria-dem{background:#f7f5ee;border-radius:12px;padding:10px 12px;margin:8px 0;font-size:.92rem}
  .cria .cria-ia{border-top:1px solid #e4dcf3;margin-top:14px;padding-top:10px}
  .cria .cria-dem textarea{font:inherit;width:100%;box-sizing:border-box;min-height:80px;padding:8px 10px;border:1px solid #cfc6b4;border-radius:8px;margin:6px 0}
  @media print{.cria .cria-cout,.cria .cria-barre,.cria .cria-form,.cria .cria-etat,.cria .cria-msg,.cria .cria-note,.cria .cria-dem,.cria .cria-ia,.cria>h3{display:none!important}.cria{border:0;padding:0}}`;
  const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const jeton=()=>{try{return localStorage.getItem(CLE)||''}catch(e){return ''}};
  const garder=t=>{try{t?localStorage.setItem(CLE,t):localStorage.removeItem(CLE)}catch(e){}};
  // Réponse du serveur lue sans planter : une page d'erreur (Cloudflare…) donne un message clair au lieu de « JSON.parse ».
  const lireJson=async(r)=>{const t=await r.text();try{return JSON.parse(t)}catch(e){return {erreur:`Le serveur n'a pas pu répondre (erreur ${r.status}). Réessayez dans un moment.`}}};
  const entetes=()=>{const h={'content-type':'application/json'},t=jeton();if(t)h.authorization='Bearer '+t;return h};
  const echapRe=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  // Le prénom ne quitte jamais l'appareil.
  function anonymiser(txt,prenom){prenom=String(prenom||'').trim();if(prenom.length<2)return txt;
    return txt.replace(new RegExp('(^|[^\\p{L}])'+echapRe(prenom)+'(?![\\p{L}])','giu'),"$1l'élève")}
  function versHtml(t){const out=[];let liste=false;
    String(t).split(/\r?\n/).forEach(l=>{l=l.trim();const ferme=()=>{if(liste){out.push('</ul>');liste=false}};
      if(!l){ferme();return}
      const m=l.match(/^#{1,4}\s*(.+)$/);if(m){ferme();const t=m[1].replace(/\*\*/g,''),c=/non encore|non acquis|difficult|effort|erreur/i.test(t)?'#b3261e':/appui|réussit|acquis/i.test(t)?'#1d6b40':/priorit|hypoth|objectif/i.test(t)?'#a35a00':'#24527a';
        out.push(`<h4 style="color:${c}">${esc(t)}</h4>`);return}
      const li=l.match(/^[-•*]\s+(.+)$/)||l.match(/^((?:🟢|🟠|🔴).+)$/u);if(li){if(!liste){out.push('<ul style="list-style:none;padding-left:0;margin:4px 0">');liste=true}
        const t=li[1].replace(/\*\*/g,''),k=t.startsWith('🟢')?['#2f9e62','#eaf6ef']:t.startsWith('🟠')?['#e8912d','#fff5e8']:t.startsWith('🔴')?['#d64545','#fdeeee']:['#8fb0d6','#f2f6fb'];
        out.push(`<li style="border-left:5px solid ${k[0]};background:${k[1]};border-radius:6px;padding:5px 10px;margin:4px 0">${esc(t)}</li>`);return}
      ferme();out.push('<p>'+esc(l.replace(/\*\*/g,''))+'</p>')});
    if(liste)out.push('</ul>');return out.join('')}
  function texteDe(el){const c=el.cloneNode(true);c.querySelectorAll('h4').forEach(h=>h.textContent=h.textContent.toUpperCase());
    c.querySelectorAll('li').forEach(li=>{if(!/^(🟢|🟠|🔴)/u.test(li.textContent))li.textContent='- '+li.textContent});
    c.querySelectorAll('h4,p,li,ul,div').forEach(x=>x.append('\n'));return c.textContent.replace(/\n{3,}/g,'\n\n').trim()}
  // Compte rendu SANS IA : uniquement les résultats, mis en forme (aucune interprétation).
  const sansBalise=t=>String(t==null?'':t).replace(/<[^>]*>/g,'').replace(/\s+/g,' ').trim();
  function sansIA(o,pour){
    const its=(o.items&&o.items()||[]).filter(Boolean),par=pour==='parents',L=[];
    const nom=it=>sansBalise((it.groupe&&it.groupe!==it.titre?it.groupe+' — ':'')+it.titre);
    const ok=its.filter(i=>i.cl==='p-a'),enc=its.filter(i=>i.cl==='p-e'),non=its.filter(i=>i.cl==='p-n');
    const ctx=(o.contexte&&o.contexte()||[]).map(sansBalise).filter(Boolean);
    if(!par){L.push("## Contexte de l'évaluation");ctx.forEach(c=>L.push(c));L.push(`${its.length} épreuve${its.length>1?'s':''} passée${its.length>1?'s':''}.`,'')}
    else if(ctx.length){L.push(ctx[0],'')}
    L.push(par?'## Ce que votre enfant réussit':'## Résultats acquis');
    ok.length?ok.forEach(i=>L.push(`🟢 ${nom(i)} : ${sansBalise(i.score)}.`)):L.push(par?'- Aucune épreuve réussie à 80 % ou plus pour le moment.':'- Aucune épreuve réussie à 80 % ou plus.');
    L.push('',par?'## Ce qui lui demande encore des efforts':'## Résultats non encore acquis');
    const diff=[...non,...enc];
    diff.length?diff.forEach(i=>L.push(`${i.cl==='p-n'?'🔴':'🟠'} ${nom(i)} : ${sansBalise(i.score)}.${!par&&i.detTxt?' '+sansBalise(i.detTxt):''}`)):L.push('- Toutes les épreuves passées sont acquises.');
    const ob=sansBalise(o.obs&&o.obs());
    if(!par&&ob)L.push('',"## Observations de l'adulte",ob);
    const pc=i=>{const m=sansBalise(i.score).match(/(\d+)\s*%/);return m?+m[1]:(i.cl==='p-n'?40:65)};
    const prio=[...non.sort((x,y)=>pc(x)-pc(y)),...enc.sort((x,y)=>pc(x)-pc(y))].slice(0,3);
    if(prio.length){L.push('',par?'## Les points à travailler en priorité':'## Points à travailler en priorité');prio.forEach(i=>L.push('- '+nom(i)))}
    L.push('',par?"Une épreuve est réussie à partir de 80 % de bonnes réponses ; de 50 à 79 %, elle est en cours d'acquisition.":"Niveaux : attendu atteint à partir de 80 %, en cours d'acquisition de 50 à 79 %, pas encore atteint en dessous de 50 %.");
    return L.join('\n');
  }
  let css=false,ts=null;
  function chargerTurnstile(cb){if(window.turnstile)return cb();if(ts){ts.push(cb);return}ts=[cb];
    window.criaTs=()=>{const l=ts;ts=null;l.forEach(f=>f())};
    const s=document.createElement('script');s.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=criaTs';s.async=true;document.head.appendChild(s)}

  async function monter(el,o){
    if(!el)return;el.innerHTML='';
    if(!css){const st=document.createElement('style');st.textContent=CSS;document.head.appendChild(st);css=true}
    const etat={pour:'equipe',token:null,widget:null,supp:false};
    const Z=document.createElement('div');Z.className='cria';el.appendChild(Z);
    Z.innerHTML=`<h3>📝 Compte rendu de l'évaluation</h3>
      <div class="cria-barre"><span>Pour :</span> <label><input type="radio" name="criaPour" value="equipe" checked> l'équipe pédagogique</label><label><input type="radio" name="criaPour" value="parents"> les parents</label>
      ${o.items?`<br><button class="cria-prim" id="criaSans">📝 Rédiger le compte rendu sans IA</button>`:''}</div>
      ${o.items?`<p class="cria-note">Sans IA : le texte reprend seulement les résultats et vos observations, sans interprétation. Il est construit sur cet appareil : rien n'est envoyé, sans compte ni limite.</p>`:''}
      <p class="cria-msg" id="criaMsgS"></p><div class="cria-ia" style="display:none"></div><div id="criaRes"></div>`;
    Z.querySelectorAll('[name=criaPour]').forEach(r=>r.onchange=()=>etat.pour=r.value);
    const sb0=Z.querySelector('#criaSans');
    if(sb0)sb0.onclick=()=>{const its=o.items()||[];const m=Z.querySelector('#criaMsgS');
      if(!its.length){m.textContent="L'évaluation est vide : faites passer au moins une épreuve.";return}
      m.textContent='';resultat(sansIA(o,etat.pour),false);try{TCStats.doc('cr')}catch(e){}};
    const z=Z.querySelector('.cria-ia');
    const msg=t=>{const m=z.querySelector('.cria-msg');if(m)m.textContent=t||''};
    let info;
    try{info=await lireJson(await fetch(API,{headers:entetes(),cache:'no-store'}))}catch(e){info=null}
    if(!o.items&&(!info||!info.actif)){el.innerHTML='';return}
    if(!info||!info.actif||(info.outils&&!info.outils.includes(o.outil)))return;
    if(jeton()&&!info.pseudo)garder('');
    z.style.display='';
    const cout=`<div class="cria-cout">💡 L'IA rédige un premier jet de compte rendu, factuel, à partir des résultats ci-dessus (envoyés sans prénom à Anthropic, Claude). <b>Ce service a un coût</b> pour le site : chacun participe librement, selon ses moyens, en <a href="${KOFI}" target="_blank" rel="noopener">offrant un café sur Ko-fi ☕</a>. Pour éviter les abus, il faut un compte (un pseudo et un mot de passe, sans e-mail) ; ${info.max} comptes rendus par jour au maximum (davantage sur demande écrite).</div>`;

    function formulaire(){
      z.innerHTML=`<h3>✨ Avec l'IA (facultatif)</h3>${cout}
      <div class="cria-form"><label>Pseudo<br><input type="text" id="criaP" maxlength="24" autocomplete="username"></label>
      <label>Mot de passe<br><input type="password" id="criaM" maxlength="128" autocomplete="current-password" placeholder="8 caractères au moins"></label>
      <div id="criaTs"></div>
      <div><button class="cria-prim" data-a="connexion">Se connecter</button><button data-a="inscription">Créer mon compte</button></div>
      <p class="cria-note">Pas d'e-mail : notez bien votre mot de passe, il ne peut pas être récupéré. Vous pouvez supprimer votre compte à tout moment.</p></div>
      <p class="cria-msg"></p>`;
      if(info.turnstile)chargerTurnstile(()=>{const b=z.querySelector('#criaTs');if(!b)return;
        etat.widget=turnstile.render(b,{sitekey:info.turnstile,size:'flexible',callback:t=>etat.token=t,'expired-callback':()=>etat.token=null})});
      z.querySelectorAll('[data-a]').forEach(b=>b.onclick=async()=>{
        const pseudo=z.querySelector('#criaP').value.trim(),mdp=z.querySelector('#criaM').value;
        if(pseudo.length<3)return msg('Choisissez un pseudo de 3 caractères au moins.');
        if(mdp.length<8)return msg('Le mot de passe doit faire 8 caractères au moins.');
        if(info.turnstile&&!etat.token)return msg('Patientez : vérification anti-robot en cours.');
        z.querySelectorAll('[data-a]').forEach(x=>x.disabled=true);msg('…');
        try{const r=await fetch(API_C,{method:'POST',headers:entetes(),body:JSON.stringify({action:b.dataset.a,pseudo,mdp,token:etat.token})});const j=await lireJson(r);
          if(!r.ok)throw new Error(j.erreur||'Erreur');
          garder(j.jeton);info.pseudo=j.pseudo;info.admin=j.admin;
          const g=await lireJson(await fetch(API,{headers:entetes(),cache:'no-store'}));info.restant=g.restant;connecte()}
        catch(e){msg(e.message);z.querySelectorAll('[data-a]').forEach(x=>x.disabled=false);if(etat.widget!==null&&window.turnstile){etat.token=null;turnstile.reset(etat.widget)}}});
    }

    function connecte(){
      const lim=info.admin?'Administrateur : sans limite':`${info.restant} compte${info.restant>1?'s':''} rendu${info.restant>1?'s':''} restant${info.restant>1?'s':''} sur ${info.max} aujourd'hui`;
      z.innerHTML=`<h3>✨ Avec l'IA (facultatif)</h3>${info.admin?'':cout}
      <p class="cria-etat">Connecté : <b>${esc(info.pseudo)}</b> · <span id="criaRest">${lim}</span> · <button class="cria-lien" id="criaOut">Se déconnecter</button>${info.admin?'':' <button class="cria-lien" id="criaSupp">Supprimer mon compte</button>'}</p>
      <div class="cria-barre"><button class="cria-prim" id="criaGo" ${!info.admin&&info.restant<=0?'disabled':''}>✨ Rédiger le compte rendu avec l'IA</button></div>
      <p class="cria-msg"></p>${info.admin?'':'<div id="criaDem"></div>'}`;
      if(!info.admin)demande(false);
      z.querySelector('#criaOut').onclick=async()=>{try{await fetch(API_C,{method:'POST',headers:entetes(),body:JSON.stringify({action:'deconnexion'})})}catch(e){}garder('');info.pseudo=null;formulaire()};
      const sb=z.querySelector('#criaSupp');
      if(sb)sb.onclick=async()=>{if(!etat.supp){etat.supp=true;sb.textContent='Confirmer la suppression du compte';sb.style.color='#b3261e';return}
        try{const r=await fetch(API_C,{method:'POST',headers:entetes(),body:JSON.stringify({action:'supprimer'})});if(!r.ok)throw 0;garder('');info.pseudo=null;formulaire();msg('Compte supprimé.')}catch(e){msg('Suppression impossible, réessayez.')}};
      z.querySelector('#criaGo').onclick=rediger;
    }

    // Demande écrite pour dépasser la limite du jour (sans e-mail : la réponse s'affiche ici).
    function demande(ouvrir){
      const b=z.querySelector('#criaDem');if(!b)return;
      if(info.demande==='attente'){b.innerHTML='<div class="cria-dem">📨 Votre demande écrite a bien été envoyée : la réponse s\'affichera ici.</div>';return}
      const avant=info.demande==='accordee'?`<p style="margin:0 0 6px">✅ Demande accordée : ${info.max} comptes rendus par jour.</p>`:info.demande==='refusee'?'<p style="margin:0 0 6px">Votre dernière demande n\'a pas été acceptée.</p>':'';
      if(!ouvrir){b.innerHTML=(avant?`<div class="cria-dem">${avant}</div>`:'')+`<button class="cria-lien" id="criaDemO">Besoin de plus de ${info.max} comptes rendus par jour ? Faire une demande écrite</button>`;
        z.querySelector('#criaDemO').onclick=()=>demande(true);return}
      b.innerHTML=`<div class="cria-dem">${avant}<b>Demande écrite</b> — expliquez en quelques mots votre besoin (par exemple : enseignant spécialisé, évaluations de plusieurs élèves cette semaine). N'écrivez pas de prénom d'élève. La réponse s'affichera ici, à votre prochaine connexion.
        <textarea id="criaDemT" maxlength="800"></textarea>
        <label style="display:block;margin:0 0 6px">E-mail (facultatif, pour recevoir aussi la réponse par e-mail)<br><input type="email" id="criaDemM" maxlength="120" autocomplete="email" style="font:inherit;padding:7px 10px;border:1px solid #cfc6b4;border-radius:8px;width:min(100%,300px)"></label>
        <span class="cria-note" style="display:block;margin-bottom:6px">Votre adresse n'est vue que par l'administrateur du site et elle est effacée dès que votre demande a reçu une réponse.</span><button class="cria-prim" id="criaDemE">Envoyer la demande</button><button class="cria-lien" id="criaDemA">Annuler</button></div>`;
      z.querySelector('#criaDemA').onclick=()=>demande(false);
      z.querySelector('#criaDemE').onclick=async()=>{const t=z.querySelector('#criaDemT').value.trim();
        if(t.length<20)return msg('Expliquez votre demande en quelques mots (20 caractères au moins).');
        const e=z.querySelector('#criaDemE');e.disabled=true;
        try{const r=await fetch(API_C,{method:'POST',headers:entetes(),body:JSON.stringify({action:'demande',message:t,email:z.querySelector('#criaDemM').value.trim()})});const j=await lireJson(r);
          if(!r.ok)throw new Error(j.erreur||'Erreur');info.demande='attente';msg('');demande(false)}
        catch(er){msg(er.message);e.disabled=false}};
      z.querySelector('#criaDemT').focus();
    }

    async function rediger(){
      const go=z.querySelector('#criaGo');
      const donnees=anonymiser(String(o.donnees()||''),o.prenom&&o.prenom());
      if(donnees.trim().length<40)return msg("L'évaluation est vide : faites passer au moins une épreuve.");
      go.disabled=true;msg('✍️ Rédaction en cours… (environ 20 secondes)');
      try{const r=await fetch(API,{method:'POST',headers:entetes(),body:JSON.stringify({outil:o.outil,pour:etat.pour,donnees})});const j=await lireJson(r);
        if(r.status===401){garder('');info.pseudo=null;formulaire();return msg(j.erreur)}
        if(typeof j.restant==='number'){info.restant=j.restant;const s=z.querySelector('#criaRest');if(s)s.textContent=`${j.restant} compte${j.restant>1?'s':''} rendu${j.restant>1?'s':''} restant${j.restant>1?'s':''} sur ${info.max} aujourd'hui`}
        if(!r.ok){if(j.demander)demande(true);throw new Error(j.erreur||'Erreur')}
        msg('');resultat(j.texte,true);try{TCStats.doc('ia')}catch(e){}
      }catch(e){msg(e.message)}
      go.disabled=!info.admin&&info.restant<=0;
    }

    function resultat(t,ia){
      const res=Z.querySelector('#criaRes'),dest=etat.pour==='parents'?'les parents':"l'équipe pédagogique";
      res.innerHTML=`<p class="cria-note">Compte rendu pour ${dest} ${ia?"rédigé avec l'IA":'sans IA'} — à relire et compléter : cliquez dans le texte pour le modifier.</p>
      <div class="cria-texte" contenteditable="true" spellcheck="true">${versHtml(t)}</div>
      <div class="cria-barre"><button class="cria-prim" id="criaWord">📄 Télécharger (Word)</button><button id="criaCop">📋 Copier</button></div><p class="cria-msg" id="criaMsgR"></p>`;
      const txt=res.querySelector('.cria-texte'),msg=t=>{res.querySelector('#criaMsgR').textContent=t||''};
      res.querySelector('#criaCop').onclick=async()=>{try{await navigator.clipboard.writeText(texteDe(txt));msg('Compte rendu copié.')}catch(e){msg('Copie impossible : sélectionnez le texte à la main.')}};
      res.querySelector('#criaWord').onclick=()=>{
        const pr=String(o.prenom&&o.prenom()||'').trim(),titre=`Compte rendu — ${o.titre}`+(pr?` — ${pr}`:'');
        const html=`<html><head><meta charset="utf-8"><title>${esc(titre)}</title><style>body{font-family:Arial,sans-serif;font-size:11pt;color:#222}h1{font-size:16pt;color:#5b3fa0}h4{font-size:12pt;color:#5b3fa0;margin:12pt 0 4pt}p,li{line-height:1.4}</style></head><body>
<h1>${esc(titre)}</h1><p style="font-size:10pt;color:#555">${pr?'Élève : '+esc(pr)+' · ':''}Destinataire : ${dest} · ${new Date().toLocaleDateString('fr-FR')}</p>
${txt.innerHTML}
<p style="font-size:8.5pt;color:#777;margin-top:16pt">${ia?"Premier jet rédigé avec l'aide d'une IA (Claude, Anthropic) à partir des résultats de l'évaluation, puis relu par l'adulte.":"Compte rendu établi à partir des résultats de l'évaluation, puis relu par l'adulte."} Cette évaluation est un outil d'observation sans valeur officielle ni normée. Toujours cap ! — toujourscap.com</p></body></html>`;
        const nom=('Compte rendu '+o.titre+' '+(pr||'')+' '+new Date().toISOString().slice(0,10)).replace(/[\\/:*?"<>|]/g,'').replace(/\s+/g,' ').trim()+'.doc';
        try{const u=URL.createObjectURL(new Blob(['﻿'+html],{type:'application/msword'}));const a=document.createElement('a');a.href=u;a.download=nom;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),4000);msg('Document téléchargé : '+nom)}
        catch(e){msg('Téléchargement impossible ici : utilisez « Copier ».')}};
    }

    info.pseudo?connecte():formulaire();
  }
  window.CompteRenduIA={monter,anonymiser,_versHtml:versHtml,_sansIA:sansIA};
})();
