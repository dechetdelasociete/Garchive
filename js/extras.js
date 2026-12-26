/* Ajouts : façade, validation des comptes, thème et fluidité. Tout se règle dans « Paramètres du wiki » (admin). */
const FRONT_DEF={on:true,brand:'Lumo',title:'La lampe qui suit votre journée',subtitle:'Une lumière douce le matin, chaude le soir.',
  text:'Réglage automatique de l’intensité\nMode lecture sans éblouissement\nSix semaines d’autonomie',cta:'Découvrir',secret:'Contact',
  accent:'#e8833a',bg:'#fffaf3',color:'#2b2118',image:''};
const xset=()=>({front:Object.assign({},FRONT_DEF,db&&db.settings.front||{}),approval:!db||db.settings.approval!==false,
  theme:!db||db.settings.theme!==false,accent:db&&db.settings.themeAccent||'#c8572d',smooth:!db||db.settings.smooth!==false});
const isAdmin=()=>!!(me()&&me().role==='admin');
const store=(s,k,v)=>{try{if(v===undefined)return s.getItem(k);s.setItem(k,v)}catch(e){return null}};

/* ---------- Façade ---------- */
let frontShown=!store(sessionStorage,'inside');
function neutralTab(f){document.title=f.brand;const i=document.getElementById('fav');if(i)i.href='data:,'}
function drawFront(f){
  let el=document.getElementById('front');
  if(!el){el=document.createElement('div');el.id='front';document.body.appendChild(el)}
  const color=v=>/^#[0-9a-f]{6}$/i.test(v)?v:'';
  el.style.cssText=`--fa:${color(f.accent)};--fb:${color(f.bg)};--ft:${color(f.color)}`;
  const items=String(f.text).split('\n').filter(x=>x.trim());
  el.innerHTML=`<header><b>${esc(f.brand)}</b></header><section class="hero"><h1>${esc(f.title)}</h1><p>${esc(f.subtitle)}</p>
    <button type="button" id="fcta">${esc(f.cta)}</button>${/^data:image\//.test(f.image)?`<img src="${esc(f.image)}" alt="">`:''}</section>
    <ul id="finfo">${items.map(x=>`<li>${esc(x)}</li>`).join('')}</ul><footer>© ${new Date().getFullYear()} ${esc(f.brand)} · <button type="button" id="fsecret">${esc(f.secret)}</button></footer>`;
  el.querySelector('#fcta').onclick=()=>el.querySelector('#finfo').scrollIntoView({behavior:'smooth'});
  el.querySelector('#fsecret').onclick=leaveFront;
  document.body.classList.add('front');neutralTab(f);
}
function leaveFront(){
  store(sessionStorage,'inside','1');frontShown=false;
  const el=document.getElementById('front');if(el)el.remove();
  document.body.classList.remove('front');if(db){applySettings();if(uid)route()}
}
async function loadFront(){
  if(!frontShown){document.body.classList.remove('front');return}
  let cached=null;try{cached=JSON.parse(store(localStorage,'front_cache')||'null')}catch(e){}
  if(cached){if(cached.on===false)return leaveFront();drawFront(Object.assign({},FRONT_DEF,cached))}
  let f=null;
  try{const r=await Promise.race([sb.rpc('public_front'),new Promise(res=>setTimeout(()=>res({error:1}),3000))]);if(!r.error)f=r.data||{}}catch(e){}
  if(!frontShown)return;
  if(f){store(localStorage,'front_cache',JSON.stringify(f));if(f.on===false)return leaveFront()}
  if(f||!cached)drawFront(Object.assign({},FRONT_DEF,f||{}));
}

/* ---------- Validation des comptes ---------- */
const WAIT='Ton compte est créé. Un admin doit le valider avant que tu puisses te connecter.';
const REFUSED='Ta demande de compte a été refusée par un admin.';
async function approvalStatus(){
  const r=await sb.rpc('my_approval');
  if(r.error){if(r.error.code==='PGRST202')return 'approved';throw r.error}   // script SQL pas encore installé
  return r.data;
}
const basePseudoAuth=pseudoAuth;
pseudoAuth=async function(action,pseudo,password){
  const data=await basePseudoAuth(action,pseudo,password);
  const st=await approvalStatus();
  if(st!=='approved'){await sb.auth.signOut();throw new Error(st==='rejected'?REFUSED:WAIT)}
  return data;
};
const baseGate=gate;
gate=async function(){
  if(sbOn){
    const s=(await sb.auth.getSession()).data.session;
    if(s){
      let st;try{st=await approvalStatus()}catch(e){uid=null;chrome();return authScreen('Impossible de vérifier le compte : '+(e.message||e))}
      // pendant une inscription, c'est pseudoAuth ci-dessus qui affiche le message
      if(st!=='approved'){await sb.auth.signOut();uid=null;chrome();return authScreen(st==='rejected'?REFUSED:WAIT)}
    }
  }
  await baseGate();refreshPending();
};
let pending=[],pendingError='';
async function refreshPending(){
  if(!sb||!uid||!isAdmin()){pending=[];return}
  const r=await sb.rpc('pending_accounts');
  pendingError=r.error?(r.error.code==='PGRST202'?'Le script SQL de validation n’est pas encore installé.':r.error.message):'';
  pending=r.error?[]:r.data||[];
  badge();drawPending();
}
function badge(){
  const a=$('#msgLink');if(!a)return;
  a.querySelector('.pbadge')?.remove();
  if(isAdmin()&&pending.length)a.insertAdjacentHTML('beforeend',` <span class="pbadge" title="Comptes à valider">${pending.length}</span>`);
}
function drawPending(){
  const box=$('#pendingBox');if(!box||!isAdmin())return;
  box.innerHTML=`<legend>🔔 Comptes à valider (${pending.length})</legend>`+(pendingError?`<p class="red">${esc(pendingError)}</p>`:'')+
    (pending.map(p=>`<div class="preq"><b>${esc(p.pseudo||'(sans pseudo)')}</b> <span class="muted">${fmt(Date.parse(p.requested_at))}</span>
      <button type="button" data-ok="${esc(p.user_id)}">Valider</button> <button type="button" class="dng" data-no="${esc(p.user_id)}">Refuser</button></div>`).join('')||'<p class="muted">Aucune demande en attente.</p>');
  box.querySelectorAll('button').forEach(b=>b.onclick=async()=>{
    const accept=!!b.dataset.ok,target=b.dataset.ok||b.dataset.no;
    if(!accept&&!confirm('Refuser ce compte ?'))return;
    b.disabled=true;
    const r=await sb.rpc('decide_account',{target,accept});
    if(r.error){alert(r.error.message);b.disabled=false;return}
    await pull(true);chrome();refreshPending();
  });
}
const baseMessages=messagesPage;
messagesPage=function(cid){
  baseMessages(cid);
  if(isAdmin()){$('#main .chat')?.insertAdjacentHTML('beforebegin','<fieldset id="pendingBox"></fieldset>');drawPending();refreshPending()}
};
const baseChrome=chrome;
chrome=function(){baseChrome();if(uid)badge()};
setInterval(()=>{if(!document.hidden)refreshPending()},20000);

/* ---------- Thème et fluidité ---------- */
const baseApply=applySettings;
applySettings=function(s){
  baseApply(s);
  const x=xset(),v=s||db.settings,on=v.theme!==false;
  document.body.classList.toggle('tfr',on);
  document.body.classList.toggle('fluide',v.smooth!==false);
  document.documentElement.style.setProperty('--tfr',v.themeAccent||x.accent);
  if(frontShown)neutralTab(x.front);
};
const baseSetMain=setMain;
setMain=function(h){
  baseSetMain(h);
  if(!xset().smooth)return;
  document.querySelectorAll('#main img').forEach(i=>{i.loading='lazy';i.decoding='async'});
  const m=$('#main');m.classList.remove('enter');void m.offsetWidth;m.classList.add('enter');
};

/* ---------- Réglages (admin) ---------- */
const baseSettings=settingsPage;
settingsPage=function(){
  baseSettings();
  if(!isAdmin())return;
  const x=xset(),f=x.front;let image=f.image;
  const row=(l,h)=>`<div class="row"><label>${l}</label>${h}</div>`;
  const inp=(id,v,type='text')=>`<input type="${type}" id="x_${id}" value="${esc(v)}">`;
  const chk=(id,v,l)=>`<label style="font-weight:400"><input type="checkbox" id="x_${id}" ${v?'checked':''}> ${l}</label><br>`;
  $('#main').insertAdjacentHTML('beforeend',`<fieldset id="xbox"><legend>Façade, comptes et thème</legend>
    ${chk('approval',x.approval,'Les nouveaux comptes doivent être validés par un admin')}
    ${chk('theme',x.theme,'Thème « chronique de guerre »')}${row('Couleur du thème',inp('accent',x.accent,'color'))}
    ${chk('smooth',x.smooth,'Animations douces et images chargées à la demande')}
    <h3>Page de façade</h3>${chk('on',f.on,'Afficher la façade avant le wiki')}
    ${row('Nom (aussi le titre de l’onglet)',inp('brand',f.brand))}${row('Grand titre',inp('title',f.title))}${row('Sous-titre',inp('subtitle',f.subtitle))}
    ${row('Arguments (un par ligne)',`<textarea id="x_text" rows="4">${esc(f.text)}</textarea>`)}
    ${row('Bouton visible (fait juste défiler)',inp('cta',f.cta))}${row('<b>Bouton secret</b> (en bas, ouvre le wiki)',inp('secret',f.secret))}
    ${row('Couleur des boutons',inp('faccent',f.accent,'color'))}${row('Fond',inp('bg',f.bg,'color'))}${row('Texte',inp('color',f.color,'color'))}
    ${row('Image',`<button type="button" class="sec" id="x_img">Choisir</button> <button type="button" class="sec" id="x_noimg">Retirer</button> <span class="muted" id="x_imgs">${image?'Image choisie':'Aucune'}</span>`)}
    <button type="button" class="sec" id="x_prev">Aperçu</button> <button type="button" id="x_save">Enregistrer ces réglages</button></fieldset>`);
  const val=id=>$('#x_'+id).value.trim(),on=id=>$('#x_'+id).checked;
  const read=()=>({on:on('on'),brand:val('brand')||FRONT_DEF.brand,title:val('title'),subtitle:val('subtitle'),text:val('text'),cta:val('cta')||FRONT_DEF.cta,
    secret:val('secret')||FRONT_DEF.secret,accent:val('faccent'),bg:val('bg'),color:val('color'),image});
  $('#x_img').onclick=async()=>{const n=await chooseImageName();if(!n)return;try{image=await smallImg(await imageNameAsFile(n),900,false);$('#x_imgs').textContent='Image choisie'}catch(e){alert('Image illisible : '+e.message)}};
  $('#x_noimg').onclick=()=>{image='';$('#x_imgs').textContent='Aucune'};
  $('#x_prev').onclick=()=>{const title=document.title;drawFront(read());const close=()=>{$('#front').remove();document.body.classList.remove('front');document.title=title;applySettings()};$('#fsecret').onclick=close};
  $('#x_save').onclick=()=>{
    Object.assign(db.settings,{approval:on('approval'),theme:on('theme'),themeAccent:val('accent'),smooth:on('smooth'),front:read()});
    store(localStorage,'front_cache',JSON.stringify(db.settings.front));
    touchSettings();save();applySettings();settingsPage();alert('Réglages enregistrés !');
  };
};
loadFront();
