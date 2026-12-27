
/* Ajouts : façade, validation des comptes, thème et fluidité. Tout se règle dans « Paramètres du wiki » (admin). */
const FRONT_DEF={on:true,brand:'Lumo',title:'La lampe qui suit votre journée',subtitle:'Une lumière douce le matin, chaude le soir.',
  text:'Réglage automatique de l’intensité\nMode lecture sans éblouissement\nSix semaines d’autonomie',cta:'Découvrir',secret:'Contact',
  accent:'#e8833a',bg:'#fffaf3',color:'#2b2118',image:'',
  bgImage:'',font:'system',align:'center',radius:99,menu:'',blocks:'',about:'',footer:'',secretPos:'footer',css:''};
const FFONTS={system:'system-ui,sans-serif',serif:'Georgia,serif',rond:'"Trebuchet MS",Verdana,sans-serif',mono:'Consolas,monospace'};
const xset=()=>({front:Object.assign({},FRONT_DEF,db&&db.settings.front||{}),approval:!db||db.settings.approval!==false,
smooth:!db||db.settings.smooth!==false});
const isAdmin=()=>!!(me()&&me().role==='admin');
const store=(s,k,v)=>{try{if(v===undefined)return s.getItem(k);s.setItem(k,v)}catch(e){return null}};

/* ---------- Façade ---------- */
let frontShown=!store(sessionStorage,'inside');
function neutralTab(f){document.title=f.brand;const i=document.getElementById('fav');if(i)i.href='data:,'}
function drawFront(f){
  let el=document.getElementById('front');
  if(!el){el=document.createElement('div');el.id='front';document.body.appendChild(el)}
  const color=v=>/^#[0-9a-f]{6}$/i.test(v)?v:'';
  const img=v=>/^data:image\/(png|jpe?g|webp|gif);base64,[\w+\/=]+$/.test(v)?v:'';
  const lines=v=>String(v||'').split('\n').map(x=>x.trim()).filter(Boolean);
  el.className=f.align==='left'?'left':'';
  el.style.cssText=`--fa:${color(f.accent)};--fb:${color(f.bg)};--ft:${color(f.color)};--fr:${Math.max(0,parseInt(f.radius)||0)}px;font-family:${FFONTS[f.font]||FFONTS.system}`;
  if(img(f.bgImage)){el.style.backgroundImage=`url("${f.bgImage}")`;el.style.backgroundSize='cover'}
  const secret=`<button type="button" id="fsecret">${esc(f.secret)}</button>`,pos=f.secretPos;
  el.innerHTML=`<header><b id="fbrand">${esc(f.brand)}</b><nav>${lines(f.menu).map(x=>`<span>${esc(x)}</span>`).join('')}${pos==='header'?secret:''}</nav></header>
    <section class="hero"><h1>${esc(f.title)}</h1><p>${esc(f.subtitle)}</p><button type="button" id="fcta">${esc(f.cta)}</button> ${pos==='hero'?secret:''}${img(f.image)?`<img src="${f.image}" alt="">`:''}</section>
    <ul id="finfo">${lines(f.text).map(x=>`<li>${esc(x)}</li>`).join('')}</ul>
    <div class="fblocks">${lines(f.blocks).map(x=>{const [t,...r]=x.split('|');return `<article><h2>${esc(t)}</h2><p>${esc(r.join('|'))}</p></article>`}).join('')}</div>
    ${f.about?`<section class="about">${esc(f.about).replace(/\n/g,'<br>')}</section>`:''}
    <footer>${f.footer?esc(f.footer):`© ${new Date().getFullYear()} ${esc(f.brand)}`} ${pos==='footer'?'· '+secret:''}</footer>`;
  if(f.css){const st=document.createElement('style');st.textContent=f.css;el.appendChild(st)}
  el.querySelector('#fcta').onclick=()=>el.querySelector('#finfo').scrollIntoView({behavior:'smooth'});
  const sb_=el.querySelector(pos==='brand'?'#fbrand':'#fsecret');if(sb_)sb_.onclick=leaveFront;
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
  if(r.error){if(r.error.code==='PGRST202')return 'approved';throw r.error}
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

/* ---------- Apparence et fluidité ---------- */
const PLAIN={on:false,c:'#3366cc',link:'#3366cc',bg:'#f6f6f6',panel:'#ffffff',text:'#202122',header:'#ffffff',border:'#a2a9b1',line:'#3366cc',
  titleFont:'',bodyFont:'',lineW:1,boxW:1,radius:3,boxed:true,menu:'side',search:'right',tabs:'classic',appear:false,dock:'top',caps:false};
const LOOKS={
  'Violet nuit (comme la capture)':{on:true,c:'#7b2fa3',link:'#8e35b5',bg:'#080309',panel:'#171020',text:'#f2ecf5',header:'#100a18',border:'#7b3fa0',line:'#7b4a9e',
    titleFont:'DotGothic16',bodyFont:'"DejaVu Sans",Verdana,sans-serif',lineW:4,boxW:2,radius:2,boxed:false,menu:'side',search:'center',tabs:'underline',appear:true,dock:'bottom',caps:false},
  'Chronique de guerre':{on:true,c:'#c8572d',link:'#e09a80',bg:'#14130f',panel:'#211f1a',text:'#e8e2d3',header:'#1b1914',border:'#4d4636',line:'#c8572d',
    titleFont:'Oswald',bodyFont:'',lineW:3,boxW:1,radius:3,boxed:true,menu:'side',search:'right',tabs:'classic',appear:true,dock:'top',caps:true},
  'Bleu nuit':{on:true,c:'#3985db',link:'#70b7ff',bg:'#081321',panel:'#12243a',text:'#e6f1ff',header:'#0c1c30',border:'#31577e',line:'#3985db',
    titleFont:'',bodyFont:'',lineW:2,boxW:1,radius:8,boxed:true,menu:'side',search:'right',tabs:'classic',appear:true,dock:'top',caps:false},
  'Rouge sombre':{on:true,c:'#d94343',link:'#ff7777',bg:'#190b0b',panel:'#2b1515',text:'#ffeaea',header:'#210e0e',border:'#733333',line:'#d94343',
    titleFont:'',bodyFont:'',lineW:2,boxW:1,radius:6,boxed:true,menu:'side',search:'right',tabs:'classic',appear:true,dock:'top',caps:false},
  'Forêt':{on:true,c:'#299b68',link:'#62d69b',bg:'#091b13',panel:'#142c20',text:'#e3f7e9',header:'#102319',border:'#326a4b',line:'#299b68',
    titleFont:'',bodyFont:'',lineW:2,boxW:1,radius:10,boxed:true,menu:'side',search:'right',tabs:'classic',appear:true,dock:'top',caps:false},
  'Or royal':{on:true,c:'#c49a38',link:'#f0cc75',bg:'#17130b',panel:'#292114',text:'#fff4d8',header:'#201a10',border:'#80682e',line:'#c49a38',
    titleFont:'',bodyFont:'Georgia,serif',lineW:2,boxW:1,radius:5,boxed:true,menu:'side',search:'center',tabs:'underline',appear:true,dock:'top',caps:false},
  'Rose pastel':{on:true,c:'#d65b91',link:'#ed82b1',bg:'#fff0f6',panel:'#ffffff',text:'#432638',header:'#ffe0ed',border:'#e8a9c3',line:'#d65b91',
    titleFont:'',bodyFont:'',lineW:1,boxW:1,radius:12,boxed:true,menu:'side',search:'right',tabs:'classic',appear:true,dock:'top',caps:false},
  'Cyberpunk':{on:true,c:'#00e5ff',link:'#ff4fd8',bg:'#090817',panel:'#17142b',text:'#f5edff',header:'#100d22',border:'#744cff',line:'#00e5ff',
    titleFont:'Press Start 2P',bodyFont:'',lineW:3,boxW:2,radius:3,boxed:true,menu:'side',search:'center',tabs:'underline',appear:true,dock:'bottom',caps:false},
  'Blanc minimaliste':{on:true,c:'#333333',link:'#555555',bg:'#f5f5f5',panel:'#ffffff',text:'#222222',header:'#ffffff',border:'#dddddd',line:'#333333',
    titleFont:'',bodyFont:'system-ui,sans-serif',lineW:1,boxW:1,radius:4,boxed:true,menu:'side',search:'right',tabs:'classic',appear:true,dock:'top',caps:false},
  'Apparence d’origine':PLAIN};
const look=v=>{v=v||db.settings;return Object.assign({},PLAIN,v.look||(v.theme!==false?LOOKS['Chronique de guerre']:{}))};
const visitor=()=>{try{return JSON.parse(store(localStorage,'look_visitor')||'{}')||{}}catch(e){return {}}};
let menuOpen=false,gfont='';
function loadFont(n){
  if(!['DotGothic16','VT323','Oswald','Press Start 2P'].includes(n)||gfont.includes(n))return;
  gfont+=n;const l=document.createElement('link');l.rel='stylesheet';l.href='https://fonts.googleapis.com/css2?family='+n.replace(/ /g,'+')+'&display=swap';document.head.appendChild(l);
}
function appearPanel(show){
  let p=$('#appear');if(!show){p?.remove();return}
  if(!p){p=document.createElement('aside');p.id='appear';document.body.appendChild(p)}
  const v=visitor(),opt=(k,val,l)=>`<label><input type="radio" name="ap_${k}" value="${val}" ${(v[k]||(k==='size'?'standard':'normal'))===val?'checked':''}> ${l}</label>`;
  p.innerHTML=`<details ${innerWidth>1100?'open':''}><summary>Apparence</summary><b>Texte</b>${opt('size','small','Petit')}${opt('size','standard','Standard')}${opt('size','large','Grand')}<b>Largeur</b>${opt('width','normal','Standard')}${opt('width','wide','Large')}</details>`;
  p.onchange=e=>{const n=visitor();n[e.target.name.slice(3)]=e.target.value;store(localStorage,'look_visitor',JSON.stringify(n));applySettings()};
}

const baseApply=applySettings;
applySettings=function(s){
  baseApply(s);
  const v=s||db.settings,k=look(v),B=document.body,r=document.documentElement.style;
  const col=x=>/^#[0-9a-f]{6}$/i.test(x)?x:'#888888';
  B.classList.toggle('skin',!!k.on);
  for(const [cls,on] of Object.entries({'sk-boxless':!k.boxed,'sk-burger':k.menu==='burger','sk-center':k.search==='center','sk-tabs':k.tabs==='underline','sk-dock':k.dock==='bottom','sk-caps':k.caps,'sk-appear':true}))B.classList.toggle(cls,cls==='sk-appear' ? !!uid&&!frontShown : !!k.on&&on);
  B.classList.toggle('menu-open',menuOpen);
  if(k.on){
    for(const [n,x] of Object.entries({c:k.c,link:k.link,bg:k.bg,panel:k.panel,text:k.text,header:k.header,border:k.border,line:k.line}))r.setProperty('--sk-'+n,col(x));
    r.setProperty('--sk-lw',(+k.lineW||0)+'px');r.setProperty('--sk-bw',(+k.boxW||0)+'px');r.setProperty('--r',(+k.radius||0)+'px');
    loadFont(k.titleFont);
    if(k.titleFont)r.setProperty('--tfont',`"${k.titleFont.replace(/["\\;]/g,'')}",monospace`);
    if(k.bodyFont)r.setProperty('--font',k.bodyFont.replace(/[;{}]/g,''));
  }
  const vis=visitor();
  if(k.on&&k.appear){
    const size={small:13,large:18}[vis.size];if(size)r.setProperty('--fs',size+'px');
    if(vis.width==='wide')r.setProperty('--w','100%');
  }
  appearPanel(!!uid&&!frontShown);
  let burger=$('#burger');
  if(!burger){burger=document.createElement('button');burger.id='burger';burger.type='button';burger.textContent='☰';burger.title='Menu';$('#top').prepend(burger);burger.onclick=()=>{menuOpen=!menuOpen;B.classList.toggle('menu-open',menuOpen)}}
  B.classList.toggle('fluide',v.smooth!==false);
  if(frontShown)neutralTab(xset().front);
};
const baseSetMain=setMain;
setMain=function(h){
  baseSetMain(h);
  menuOpen=false;document.body.classList.remove('menu-open');
  if(document.body.classList.contains('sk-tabs')){const t=$('#main>.tabs'),h1=$('#main>h1.title');if(t&&h1)h1.after(t)}
  if(!xset().smooth)return;
  document.querySelectorAll('#main img').forEach(i=>{i.loading='lazy';i.decoding='async'});
  const m=$('#main');m.classList.remove('enter');void m.offsetWidth;m.classList.add('enter');
};

/* ---------- Réglages (admin) ---------- */
const baseSettings=settingsPage;
settingsPage=function(){
  baseSettings();
  if(!isAdmin())return;
  const x=xset(),f=x.front,k=look();let image=f.image,bgImage=f.bgImage;
  const area=(id,v)=>`<textarea id="x_${id}" rows="3">${esc(v)}</textarea>`;
  const pick=(id,v,o)=>`<select id="x_${id}">${Object.entries(o).map(([a,l])=>`<option value="${esc(a)}" ${a===String(v)?'selected':''}>${esc(l)}</option>`).join('')}</select>`;
  const row=(l,h)=>`<div class="row"><label>${l}</label>${h}</div>`;
  const inp=(id,v,type='text')=>`<input type="${type}" id="x_${id}" value="${esc(v)}">`;
  const chk=(id,v,l)=>`<label style="font-weight:400"><input type="checkbox" id="x_${id}" ${v?'checked':''}> ${l}</label><br>`;
  $('#main').insertAdjacentHTML('beforeend',`<fieldset id="xbox"><legend>Façade, comptes et thème</legend>
    ${chk('approval',x.approval,'Les nouveaux comptes doivent être validés par un admin')}
    ${chk('smooth',x.smooth,'Animations douces et images chargées à la demande')}
    <h3>Page de façade</h3>${chk('on',f.on,'Afficher la façade avant le wiki')}
    ${row('Nom (aussi le titre de l’onglet)',inp('brand',f.brand))}${row('Grand titre',inp('title',f.title))}${row('Sous-titre',inp('subtitle',f.subtitle))}
    ${row('Arguments (un par ligne)',`<textarea id="x_text" rows="4">${esc(f.text)}</textarea>`)}
    ${row('Bouton visible (fait juste défiler)',inp('cta',f.cta))}${row('<b>Bouton secret</b> (en bas, ouvre le wiki)',inp('secret',f.secret))}
    ${row('Couleur des boutons',inp('faccent',f.accent,'color'))}${row('Fond',inp('bg',f.bg,'color'))}${row('Texte',inp('color',f.color,'color'))}
    ${row('Liens du menu en haut (un par ligne, décoratifs)',area('menu',f.menu))}
    ${row('Blocs (un par ligne : Titre | texte)',area('blocks',f.blocks))}
    ${row('Long texte « à propos »',area('about',f.about))}${row('Pied de page',inp('footer',f.footer))}
    ${row('Emplacement du bouton secret',pick('secretPos',f.secretPos,{footer:'En bas',header:'En haut',hero:'Sous le grand titre',brand:'Caché : cliquer sur le nom en haut à gauche'}))}
    ${row('Police',pick('font',f.font,{system:'Moderne',serif:'Élégante',rond:'Ronde',mono:'Machine à écrire'}))}
    ${row('Alignement',pick('align',f.align,{center:'Centré',left:'À gauche'}))}${row('Arrondi des boutons',inp('radius',f.radius,'number'))}
    ${row('CSS libre pour la façade (commence par #front)',area('css',f.css))}
    ${row('Image de fond',`<button type="button" class="sec" id="x_bgimg">Choisir</button> <button type="button" class="sec" id="x_nobgimg">Retirer</button> <span class="muted" id="x_bgimgs">${bgImage?'Image choisie':'Aucune'}</span>`)}
    ${row('Image',`<button type="button" class="sec" id="x_img">Choisir</button> <button type="button" class="sec" id="x_noimg">Retirer</button> <span class="muted" id="x_imgs">${image?'Image choisie':'Aucune'}</span>`)}
    <button type="button" class="sec" id="x_prev">Aperçu</button> <button type="button" id="x_save">Enregistrer ces réglages</button></fieldset>`);
  const val=id=>$('#x_'+id).value.trim(),on=id=>$('#x_'+id).checked;
  const read=()=>({on:on('on'),brand:val('brand')||FRONT_DEF.brand,title:val('title'),subtitle:val('subtitle'),text:val('text'),cta:val('cta')||FRONT_DEF.cta,
    secret:val('secret')||FRONT_DEF.secret,accent:val('faccent'),bg:val('bg'),color:val('color'),image,
    bgImage,menu:val('menu'),blocks:val('blocks'),about:val('about'),footer:val('footer'),secretPos:val('secretPos'),font:val('font'),align:val('align'),radius:val('radius'),css:val('css')});
  $('#x_img').onclick=async()=>{const n=await chooseImageName();if(!n)return;try{image=await smallImg(await imageNameAsFile(n),900,false);$('#x_imgs').textContent='Image choisie'}catch(e){alert('Image illisible : '+e.message)}};
  $('#x_noimg').onclick=()=>{image='';$('#x_imgs').textContent='Aucune'};
  $('#x_bgimg').onclick=async()=>{const n=await chooseImageName();if(!n)return;try{bgImage=await smallImg(await imageNameAsFile(n),1400,false);$('#x_bgimgs').textContent='Image choisie'}catch(e){alert('Image illisible : '+e.message)}};
  $('#x_nobgimg').onclick=()=>{bgImage='';$('#x_bgimgs').textContent='Aucune'};
  $('#x_prev').onclick=()=>{const title=document.title;drawFront(read());const close=()=>{$('#front').remove();document.body.classList.remove('front');document.title=title;applySettings()};const t=$('#front '+(val('secretPos')==='brand'?'#fbrand':'#fsecret'));if(t)t.onclick=close};
  $('#x_save').onclick=()=>{
    Object.assign(db.settings,{approval:on('approval'),smooth:on('smooth'),front:read()});
    store(localStorage,'front_cache',JSON.stringify(db.settings.front));
    touchSettings();save();applySettings();settingsPage();alert('Réglages enregistrés !');
  };
};
const LOOK_FIELDS=[['on','Activer cette apparence personnalisée','check'],['c','Boutons','color'],['link','Liens','color'],['bg','Fond de page','color'],['panel','Fond des panneaux et fenêtres','color'],['text','Texte','color'],['header','En-tête','color'],['border','Bordures','color'],['line','Trait sous l’en-tête et les titres','color'],
  ['titleFont','Police des titres',{'':'Celle du wiki',DotGothic16:'Pixel (comme la capture)',VT323:'Terminal','Press Start 2P':'Jeu 8 bits',Oswald:'Condensée'}],
  ['bodyFont','Police du texte',{'':'Celle du wiki','"DejaVu Sans",Verdana,sans-serif':'Verdana','Georgia,serif':'Georgia','system-ui,sans-serif':'Moderne','Consolas,monospace':'Machine à écrire'}],
  ['lineW','Épaisseur du trait d’en-tête','number'],['boxW','Épaisseur des bordures de fenêtres','number'],['radius','Arrondi des coins','number'],
  ['boxed','Cadre autour du contenu','check'],['menu','Menu',{side:'Toujours visible',burger:'Caché derrière ☰'}],['search','Recherche',{right:'À droite',center:'Au centre'}],
  ['tabs','Onglets',{classic:'Classiques',underline:'Sous le titre, soulignés'}],['appear','Panneau « Apparence » (taille du texte, largeur)','check'],['dock','Boutons Musique / Bibliothèque',{top:'En haut',bottom:'En bas'}],['caps','Titres en majuscules','check']];
const withLook=settingsPage;
settingsPage=function(){
  withLook();
  if(!isAdmin())return;
  const k=look();
  const field=([id,l,t])=>t==='check'?`<div class="row"><label style="font-weight:400"><input type="checkbox" id="l_${id}" ${k[id]?'checked':''}> ${l}</label></div>`:
    `<div class="row"><label>${l}</label>${typeof t==='object'?`<select id="l_${id}">${Object.entries(t).map(([a,n])=>`<option value="${esc(a)}" ${a===k[id]?'selected':''}>${esc(n)}</option>`).join('')}</select>`:`<input type="${t}" id="l_${id}" value="${esc(k[id])}" ${t==='number'?'min="0" max="20"':''}>`}</div>`;
  $('#xbox').insertAdjacentHTML('beforebegin',`<fieldset id="lbox"><legend>Apparence détaillée</legend>
    <div class="row"><label>Modèles en un clic</label>${Object.keys(LOOKS).map(n=>`<button type="button" class="sec" data-look="${esc(n)}">${esc(n)}</button>`).join(' ')}</div>
    <div class="grid2">${LOOK_FIELDS.map(field).join('')}</div><button type="button" id="l_save">Enregistrer l’apparence</button></fieldset>`);
  const commit=v=>{db.settings.look=v;touchSettings();save();applySettings();settingsPage()};
  document.querySelectorAll('[data-look]').forEach(b=>b.onclick=()=>commit(Object.assign({},LOOKS[b.dataset.look])));
  $('#l_save').onclick=()=>{const v={};for(const [id,,t] of LOOK_FIELDS){const el=$('#l_'+id);v[id]=t==='check'?el.checked:el.value}commit(v);alert('Apparence enregistrée !')};
};

/* ---------- Fenêtres dans les pages : {{Fenêtre}} et {{Colonnes}} ---------- */
const baseParse=parse;
let winDepth=0;
parse=function(text,title){
  const boxes=[],cats=[],raw=[];
  let t=String(text).replace(/<nowiki>[\s\S]*?<\/nowiki>/gi,m=>'\u0004'+(raw.push(m)-1)+'\u0004');
  const restore=x=>x.replace(/\u0004(\d+)\u0004/g,(m,i)=>raw[i]);
  const inner=x=>{winDepth++;const r=parse(restore(x.trim()),winDepth>0?undefined:title);winDepth--;cats.push(...r.cats);return r.html};
  let out='',i=0;
  const re=/\{\{\s*(Fenêtre|Fenetre|Colonnes)\s*(?=[|}])/gi;let m;
  while(winDepth<4&&(m=re.exec(t))){
    let d=0,j=m.index;
    while(j<t.length){if(t.startsWith('{{',j)){d++;j+=2}else if(t.startsWith('}}',j)){d--;j+=2;if(!d)break}else j++}
    if(d)break;
    const parts=splitArgs(t.slice(m.index+2,j-2)).slice(1),o={};
    while(parts.length){const a=parts[0].match(/^\s*(titre|couleur|bordure|centre|largeurs)\s*=([^\n]*?)\s*$/i);if(!a)break;o[a[1].toLowerCase()]=a[2].trim();parts.shift()}
    const color=v=>/^#[0-9a-f]{3,8}$/i.test(v||'')?v:'';
    let html;
    if(m[1].toLowerCase()==='colonnes'){
      const w=(o.largeurs||'').split(',').map(Number);
      html=`<div class="cols">${parts.map((p,n)=>`<div style="flex:${w[n]>0?w[n]:1} 1 0">${inner(p)}</div>`).join('')}</div>`;
    }else{
      const st=(color(o.couleur)?`background:${color(o.couleur)};`:'')+(color(o.bordure)?`border-color:${color(o.bordure)};`:'');
      html=`<section class="win${/^oui$/i.test(o.centre||'')?' center':''}" style="${st}">${o.titre?`<div class="wt">${inline(o.titre)}</div>`:''}<div class="wb">${inner(parts.join('|').replace(/^\s*contenu\s*=/i,''))}</div></section>`;
    }
    out+=t.slice(i,m.index)+'\n\n\u0003'+(boxes.push(html)-1)+'\u0003\n\n';i=j;re.lastIndex=j;
  }
  const r=baseParse(restore(out+t.slice(i)),title);
  r.html=r.html.replace(/(?:<p>)?\u0003(\d+)\u0003(?:<\/p>)?/g,(m,n)=>boxes[n]);
  r.cats=[...new Set([...r.cats,...cats])];
  return r;
};
loadFront();
