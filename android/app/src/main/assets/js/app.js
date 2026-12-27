const $=s=>document.querySelector(s);
/* OUTILS GÉNÉRAUX — échappement HTML et petits helpers réutilisés partout.
   Pour changer les règles de sécurité d'affichage, modifier ces fonctions avec prudence. */
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const unesc=s=>String(s).replace(/&quot;/g,'"').replace(/&gt;/g,'>').replace(/&lt;/g,'<').replace(/&amp;/g,'&');

/* PRÉFÉRENCES LOCALES — options propres au navigateur (ex. session et préférences d'affichage).
   Modifier ici uniquement les réglages qui ne doivent pas être partagés entre les membres. */
/* ---------- Préférences locales de l’appareil ---------- */
let prefs={dark:false,user:'',optimg:true};
try{Object.assign(prefs,JSON.parse(localStorage.getItem('wiki_prefs_v1')||'{}'))}catch(e){}
const savePrefs=()=>{try{localStorage.setItem('wiki_prefs_v1',JSON.stringify(prefs))}catch(e){}};

/* CONFIGURATION PAR DÉFAUT — valeurs initiales du wiki et thèmes.
   Pour changer l'apparence initiale, ajuster DEF, FONTS ou PRESETS ci-dessous. */
/* ---------- Réglages par défaut ---------- */
const DEF={name:'Mon Wiki',tagline:'Le wiki de notre communauté',c:'#3366cc',bg:'#f6f6f6',panel:'#ffffff',text:'#202122',header:'#ffffff',border:'#a2a9b1',panelOpacity:1,
  bgImage:'',bgMode:'cover',bgFixed:true,bgDim:0,headerImage:'',logoFile:'',logo:'',logoShape:'round',
  font:'system',titleFont:'serif',fontEffect:'none',fontSize:15,width:1300,sidePos:'left',radius:3,
  notice:'',noticeBg:'#fff3cd',noticeFg:'#533f03',footer:'',sidebar:'',sidebarTitle:'Liens',home:'Accueil',css:'',sideBox:true,sideSame:true,sideColor:'#ffffff',sideOpacity:1,sideLinks:false,
  avatarDefault:'',membersShow:true,customFonts:[],profileBadges:[],wikiPanelStyle:'shadow',wikiHeaderFx:'none',wikiLinkStyle:'default',aesthetic:'classic',siteStatsOn:true,statsCapacityMB:0,musicPublic:false,musicAlbums:[],libraryPublic:false,gamesPublic:false,ganghubPublic:false,dockMusicImage:'',dockLibraryImage:'',dockGamesImage:'',dockGanghubImage:'',libraryItems:[],gameItems:[],videoItems:[],scrOn:false,scrImage:'',scrSound:'',scrDuration:2,scrVolume:1,scrIcon:'👁',scrSide:'right',scrOpacity:0.85,popups:[],ganghub:{name:'GangHub',primary:'#e62117',background:'#0f0f0f',text:'#f1f1f1',button:'#272727',cardWidth:260,columns:4,thumbStyle:'rounded',showDescriptions:true,playerStyle:'standard',homeLayout:'latest',hosts:[],videos:[],playlists:[],channels:[]}};
const FONTS={system:'-apple-system,"Segoe UI",Roboto,Arial,sans-serif',serif:'Georgia,"Times New Roman",serif',mono:'Consolas,"Courier New",monospace',comic:'"Comic Sans MS","Comic Neue",cursive',impact:'Impact,"Arial Black",sans-serif',verdana:'Verdana,Geneva,sans-serif',trebuchet:'"Trebuchet MS",sans-serif'};
const fontFamily=(k,list)=>{const f=(list||(db&&db.settings&&db.settings.customFonts)||[]).find(x=>x.id===k);return f?`'${String(f.name).replace(/['\\]/g,'')}',sans-serif`:FONTS[k]||FONTS.system};
const PRESETS={
  'Clair':{c:'#3366cc',bg:'#f6f6f6',panel:'#ffffff',text:'#202122',header:'#ffffff',border:'#a2a9b1'},
  'Sombre':{c:'#6ea8fe',bg:'#121316',panel:'#1e1f22',text:'#e6e6e6',header:'#1e1f22',border:'#4a4d55'},
  'Vaporwave':{c:'#ff4fd8',bg:'#1b0f3a',panel:'#2b1a5a',text:'#f4e9ff',header:'#2b1a5a',border:'#7a5cff'},
  'Hacker':{c:'#33ff66',bg:'#000000',panel:'#0a140a',text:'#b6ffb6',header:'#0a140a',border:'#1f6f2f'},
  'Papier':{c:'#8b5a2b',bg:'#e9dcc3',panel:'#f7efdc',text:'#3b2f1e',header:'#f1e6cc',border:'#b8a27a'},
  'Rose':{c:'#e0457b',bg:'#fff0f5',panel:'#ffffff',text:'#3a2230',header:'#ffe0ec',border:'#e6a3bc'},
  'Océan':{c:'#0a7ea4',bg:'#e6f4f8',panel:'#ffffff',text:'#10303b',header:'#d3ecf3',border:'#8cc3d4'}
};

/* STOCKAGE SUPABASE — chargement, sauvegarde et synchronisation des données et fichiers.
   Les tables, le bucket et les règles d'accès se règlent aussi dans le projet Supabase. */
/* ---------- Stockage distant Supabase ---------- */
// Les données du wiki vivent dans la table Supabase « store ».
// Les fichiers binaires vivent dans Supabase Storage (bucket « files »).
// Le navigateur ne conserve que l'état en mémoire pendant la session.
let db,ready=false;
const fileURLs={},fileTypes={},fileSizes={},filePath={},fileChunks={},pendingFiles={};
let legacyLocalLoaded=false,legacyIDBLoaded=false,legacyIDBHandle=null,legacyFileNames=[];
function save(){
  if(!uid)return true;
  push();
  return true;
}
// Complète les données chargées avec les valeurs par défaut (réglages, pages, comptes)
function ensure(d){
  d.settings=Object.assign({},DEF,d.settings||{});d.settings.popups=Array.isArray(d.settings.popups)?d.settings.popups:[];
  if(d.settings.color){d.settings.c=d.settings.color;delete d.settings.color}
  d.pages=d.pages||{};
  d.auth=ensureAuth(d.auth);d.emojis=d.emojis||{};d.settings.musicAlbums=Array.isArray(d.settings.musicAlbums)?d.settings.musicAlbums:[];d.settings.musicPublic=!!d.settings.musicPublic;d.settings.libraryItems=Array.isArray(d.settings.libraryItems)?d.settings.libraryItems:[];d.settings.gameItems=Array.isArray(d.settings.gameItems)?d.settings.gameItems:[];d.settings.videoItems=Array.isArray(d.settings.videoItems)?d.settings.videoItems:[];d.settings.ganghub=Object.assign({name:'GangHub',primary:'#e62117',background:'#0f0f0f',text:'#f1f1f1',button:'#272727',cardWidth:260,columns:4,thumbStyle:'rounded',showDescriptions:true,playerStyle:'standard',homeLayout:'latest',hosts:[],videos:[],playlists:[],channels:[]},d.settings.ganghub||{});['hosts','videos','playlists','channels'].forEach(k=>d.settings.ganghub[k]=Array.isArray(d.settings.ganghub[k])?d.settings.ganghub[k]:[]);if(!d.settings.ganghub.videos.length&&d.settings.videoItems.length)d.settings.ganghub.videos=d.settings.videoItems.map(v=>({id:v.id||'ghv_'+rid(),title:v.title||v.file||'Vidéo',description:v.description||'',url:v.url||'',driveId:v.driveId||'',hostId:'',channelId:'',category:'Autres',thumbnail:'',legacyFile:v.file||''}));d.settings.musicAlbums.forEach(a=>{a.tracks=Array.isArray(a.tracks)?a.tracks:[];a.tracks.forEach(t=>{if(!t.id)t.id='track_'+rid()})});   // comptes, rôles, conversations
  delete d.sync;
  return d;
}
// Devine le type (image/audio/vidéo) d'un fichier d'après son extension
function guessType(n){
  n=n.toLowerCase();
  if(/\.(mp3|wav|ogg|oga|m4a|flac|aac|opus)(\?|$)/.test(n))return 'audio/'+n.split('.').pop();
  if(/\.(mp4|webm|mov|m4v|ogv)(\?|$)/.test(n))return 'video/'+n.split('.').pop();
  return 'image/'+n.split('.').pop();
}
// Convertit une data URL (texte base64) en fichier binaire (Blob)
function dataURLtoBlob(u){const i=u.indexOf(',');const h=u.slice(0,i),b=u.slice(i+1);const mime=(h.match(/:(.*?)[;,]/)||[])[1]||'';
  const bin=atob(b),a=new Uint8Array(bin.length);for(let k=0;k<bin.length;k++)a[k]=bin.charCodeAt(k);return new Blob([a],{type:mime})}
const blobToDataURL=b=>new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(b)});
const entryToBlob=e=>dataURLtoBlob(typeof e==='string'?e:e.data);
const rawPut=async(n,b)=>remotePut(n,b);
const rawDel=async n=>remoteDel(n);
// fileURLs contient les URL publiques Supabase, jamais des blobs persistés dans le navigateur.
function setMaps(n,b){fileTypes[n]=b.type||guessType(n);fileSizes[n]=b.size}
function dropMaps(n){delete fileURLs[n];delete fileTypes[n];delete fileSizes[n];delete filePath[n];delete fileChunks[n]}
// Les métadonnées et URL sont chargées par syncFiles() après authentification.
async function loadMaps(){return true}
async function clearFiles(){
  if(!sb||!uid)return;
  const q=await sb.from('store').select('key,data').eq('kind','file');
  if(q.error)throw q.error;
  const paths=(q.data||[]).flatMap(x=>[...(x.data&&x.data.path?[x.data.path]:[]),...((x.data&&Array.isArray(x.data.chunks))?x.data.chunks.map(c=>c.path):[])]).filter(Boolean);
  for(let i=0;i<paths.length;i+=100) {const r=await sb.storage.from('files').remove(paths.slice(i,i+100));if(r.error)throw r.error;}
  const d=await sb.from('store').delete().eq('kind','file');if(d.error)throw d.error;
  Object.keys(fileURLs).forEach(dropMaps);
}
/* --- Sauvegardes « en flux » : jamais tout le contenu en mémoire d'un coup (vidéos lourdes) --- */
// Affiche une fenêtre de progression pendant les opérations longues
function busy(msg){
  const ov=document.createElement('div');ov.className='modal';
  ov.innerHTML=`<div class="mbox" style="max-width:420px;text-align:center"><p><b>${esc(msg)}</b></p><div class="bar" style="margin:.5rem auto"><i style="width:0%"></i></div><p class="muted">Ne ferme pas cette page : c'est plus long avec de gros fichiers.</p></div>`;
  document.body.appendChild(ov);const bar=ov.querySelector('i');
  return {set:p=>{bar.style.width=Math.round(Math.min(1,Math.max(0,p||0))*100)+'%'},done:()=>ov.remove()};
}
function download(bl,name){const a=document.createElement('a');a.href=URL.createObjectURL(bl);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)}
// Fabrique le fichier de sauvegarde (.json) ou le bloc de données intégré au HTML à partager
async function bundleBlob(o){
  o=o||{};
  const names=Object.keys(fileURLs).filter(n=>!o.filter||o.filter(n));
  const J=v=>{const s=JSON.stringify(v);return o.html?s.replace(/</g,'\\u003c'):s};
  const parts=['{"settings":'+J(db.settings)+',"pages":'+J(db.pages)+',"auth":'+'null'+',"files":{'];   // export HTML public : aucun compte/mot de passe/message
  let k=0;
  for(const n of names){
    const response=await fetch(await getPlayableFileURL(n));if(!response.ok)throw new Error('Impossible de télécharger '+n+' depuis Supabase.');
    const b=await response.blob();
    const ty=b.type||fileTypes[n]||'application/octet-stream';
    parts.push((k?',':'')+J(n)+':{"type":'+J(ty)+',"data":"data:'+ty.replace(/[^\w.+\/-]/g,'')+';base64,');
    for(let p=0;p<b.size;p+=3145728){
      const s=await blobToDataURL(b.slice(p,p+3145728));
      parts.push(new Blob([s.slice(s.indexOf(',')+1)]));
    }
    parts.push('"}');
    k++;if(o.prog)o.prog(k/names.length);
  }
  parts.push('}}');
  return new Blob(parts,{type:o.html?'text/plain':'application/json'});
}
async function b64ToBytes(s){
  try{const r=await fetch('data:application/octet-stream;base64,'+s);return new Uint8Array(await r.arrayBuffer())}
  catch(e){const bin=atob(s),u=new Uint8Array(bin.length);for(let k=0;k<bin.length;k++)u[k]=bin.charCodeAt(k);return u}
}
// Lit une grosse sauvegarde par morceaux (évite de saturer la mémoire)
async function parseBackup(f,o){
  o=o||{};
  const dec=new TextDecoder(),CH=o.chunk||4194304,trunc=()=>new Error('fichier incomplet ou corrompu');
  let pos=0,buf='',i=0;
  async function fill(){
    if(pos>=f.size)return false;
    const e=Math.min(f.size,pos+CH),ab=await f.slice(pos,e).arrayBuffer();
    pos=e;buf=buf.slice(i)+dec.decode(ab,{stream:pos<f.size});i=0;
    if(o.prog)o.prog(pos/f.size);
    return true;
  }
  async function skipWs(){
    for(;;){
      if(i>=buf.length&&!await fill())return '';
      const c=buf[i];
      if(c===','||c===' '||c==='\n'||c==='\r'||c==='\t')i++;else return c;
    }
  }
  async function expect(ch){if(await skipWs()!==ch)throw new Error('format de sauvegarde non reconnu');i++}
  async function readStr(){
    await expect('"');let out='';
    for(;;){
      let j=i,found=-1;
      while(j<buf.length){
        const c=buf.charCodeAt(j);
        if(c===92){if(j+1>=buf.length)break;j+=2;continue}
        if(c===34){found=j;break}
        j++;
      }
      if(found>=0){out+=buf.slice(i,found);i=found+1;return JSON.parse('"'+out+'"')}
      out+=buf.slice(i,j);i=j;
      if(!await fill())throw trunc();
    }
  }
  async function readValue(){
    const c=await skipWs();
    if(c==='"')return readStr();
    let depth=0,inStr=false,esc=false,out='';
    for(;;){
      if(i>=buf.length&&!await fill()){if(depth===0&&out)break;throw trunc()}
      const s0=i;let j=i,done=false;
      while(j<buf.length){
        const ch=buf[j];
        if(inStr){if(esc)esc=false;else if(ch==='\\')esc=true;else if(ch==='"')inStr=false;j++;continue}
        if(ch==='"'){inStr=true;j++;continue}
        if(ch==='{'||ch==='['){depth++;j++;continue}
        if(ch==='}'||ch===']'){if(depth===0){done=true;break}depth--;j++;if(depth===0){done=true;break}continue}
        if(depth===0&&(ch===','||ch===' '||ch==='\n'||ch==='\r'||ch==='\t')){done=true;break}
        j++;
      }
      out+=buf.slice(s0,j);i=j;
      if(done)break;
    }
    return JSON.parse(out);
  }
  async function readData(){
    await expect('"');
    let k=buf.indexOf(',',i);
    while(k<0){if(!await fill())throw trunc();k=buf.indexOf(',',i)}
    const head=buf.slice(i,k);i=k+1;
    const m=head.match(/^data:([^;,]*)(;[^,]*)?$/);
    if(!m||!/;base64/.test(m[2]||''))throw new Error('fichier intégré non pris en charge');
    const mime=m[1]||'';
    const parts=[],acc=[];let accN=0,carry='';
    const flush=()=>{if(acc.length){parts.push(new Blob(acc));acc.length=0;accN=0}};
    for(;;){
      if(i>=buf.length&&!await fill())throw trunc();
      const q=buf.indexOf('"',i),end=q>=0?q:buf.length;
      let s=carry+buf.slice(i,end);i=end;
      const use=s.length-(s.length%4);carry=s.slice(use);s=s.slice(0,use);
      if(s){const u=await b64ToBytes(s);acc.push(u);accN+=u.length;if(accN>16777216)flush()}
      if(q>=0){i=q+1;break}
    }
    flush();
    return {blob:new Blob(parts,{type:mime}),type:mime};
  }
  async function readEntry(){
    const c=await skipWs();
    if(c==='"')return readData();
    await expect('{');let type='',res=null;
    for(;;){
      const c2=await skipWs();
      if(c2==='}'){i++;break}
      if(c2==='')throw trunc();
      const key=await readStr();await expect(':');
      if(key==='data')res=await readData();else{const v=await readValue();if(key==='type')type=v}
    }
    if(!res)throw new Error('fichier sans contenu');
    const ty=type||res.type;
    return {blob:ty===res.blob.type?res.blob:new Blob([res.blob],{type:ty}),type:ty};
  }
  async function readFiles(){
    await expect('{');const out={};
    for(;;){
      const c=await skipWs();
      if(c==='}'){i++;return out}
      if(c==='')throw trunc();
      const name=await readStr();await expect(':');
      out[name]=await readEntry();
    }
  }
  await expect('{');const d={};
  for(;;){
    const c=await skipWs();
    if(c==='}')break;
    if(c==='')throw trunc();
    const key=await readStr();await expect(':');
    if(key==='files')d.files=await readFiles();else d[key]=await readValue();
  }
  return d;
}
const sanitize=n=>n.replace(/[\[\]|{}<>#\\\/]/g,'_').trim()||'fichier';
function unique(n){if(!fileURLs[n])return n;const m=n.match(/^(.*?)(\.[^.]*)?$/);let i=2,c;do{c=m[1]+' ('+(i++)+')'+(m[2]||'')}while(fileURLs[c]);return c}
// Réduit les grosses images (max 1600 px) pour économiser de la place
async function shrink(f){
  try{
    const bmp=await createImageBitmap(f);const M=1600,k=Math.min(1,M/Math.max(bmp.width,bmp.height));
    if(k>=1)return f;
    const cv=document.createElement('canvas');cv.width=Math.round(bmp.width*k);cv.height=Math.round(bmp.height*k);
    cv.getContext('2d').drawImage(bmp,0,0,cv.width,cv.height);
    const b=await new Promise(r=>cv.toBlob(r,f.type,.88));
    return b&&b.size<f.size?new File([b],f.name,{type:f.type}):f;
  }catch(e){return f}
}
// Importe des fichiers dans la bibliothèque du wiki
function explainUploadError(e){
  if(e==null)return 'Erreur inconnue.';
  if(typeof e==='string')return e;
  const fields=['message','error','statusCode','status','name','details','hint'];
  const parts=fields.filter(k=>e[k]!==undefined&&e[k]!==null&&e[k]!=='').map(k=>k+': '+(typeof e[k]==='string'?e[k]:JSON.stringify(e[k])));
  if(parts.length)return parts.join('\n');
  try{return JSON.stringify(e,null,2)}catch(_){return String(e)}
}
async function uploadFiles(list){
  const names=[];
  for(let f of list){
    try{
      if(prefs.optimg&&/^image\/(png|jpeg|webp)$/.test(f.type))f=await shrink(f);
      const n=unique(sanitize(f.name));
      await rawPut(n,f);names.push(n);
    }catch(e){
      console.error('Échec upload Supabase Storage pour '+f.name,e);
      alert('Impossible d’enregistrer « '+f.name+' ».\n\nDétail renvoyé par Supabase :\n'+explainUploadError(e)+'\n\nVérifie le bucket « files », sa limite de taille et les politiques Storage (INSERT).');
    }
  }
  if(names.length){save();}
  return names;
}
async function deleteFile(n){
  await rawDel(n);dropMaps(n);save();
}
const fmtSize=b=>b<=0?'0 o':b>=1048576?(b/1048576).toFixed(1)+' Mo':Math.max(1,Math.round(b/1024))+' Ko';
function pickFiles(accept,multi){return new Promise(res=>{const i=document.createElement('input');i.type='file';i.accept=accept;i.multiple=!!multi;let done=false;const finish=v=>{if(done)return;done=true;res(v);i.remove()};i.onchange=()=>finish([...i.files]);i.addEventListener('cancel',()=>finish([]),{once:true});document.body.appendChild(i);i.click()})}

/* CONTENU INITIAL — page d'aide, accueil et structure créée pour un wiki neuf.
   Modifier HELP() pour changer le texte d'aide proposé aux nouveaux wikis. */
/* ---------- Contenu par défaut ---------- */
// Texte de la page d'aide "Aide:Syntaxe" créée par défaut
function HELP(){return `== Titres ==
Écris == Titre == ou === Sous-titre ===.

== Mise en forme ==
Écris '''gras''' pour obtenir '''gras''', et ''italique'' pour obtenir ''italique''. Pour afficher du code sans l'interpréter : <nowiki>'''pas gras'''</nowiki>.

== Liens ==
* [[Nom de page]] : lien interne (rouge si la page n'existe pas encore)
* [[Nom de page|texte affiché]]
* [https://exemple.com un site] : lien externe

== Listes ==
* Puce
** Sous-puce
# Numéro 1
# Numéro 2

== Images, audio et vidéo ==
Dans l'éditeur, utilise 📚 Bibliothèque (fichiers déjà importés) ou les boutons Image, Audio, Vidéo (nouveau fichier). Tu peux aussi glisser un fichier dans la zone de texte.
Le code ressemble à [[Fichier:nom.png]] ou [[Fichier:chanson.mp3]]. Taille et position : [[Fichier:nom.png|300px|droite|légende]] (gauche, droite, centre).

== Galerie ==
<nowiki><gallery>
nom1.png|Légende 1
nom2.png|Légende 2
</gallery></nowiki>

== Tableaux ==
<nowiki>{|
|+ Titre du tableau
! Colonne A !! Colonne B
|-
| case 1 || case 2
|}</nowiki>

== Bandeaux, infobox et autres modèles ==
<nowiki>{{Bandeau|texte=Titre|sous-texte=Petit texte|image=logo.png|fond-image=fond.jpg|effet=neon|effet-texte=neon|police=Georgia|couleur=#ffd23f|bordure=#c9a000}}</nowiki>
<nowiki>{{Infobox|titre=Nom|image=photo.png|légende=Légende|section=Infos|Autre nom=Truc|Origine=Ici}}</nowiki>
<nowiki>{{Note|Peut-être cherchais-tu [[Autre page]] ?}}</nowiki>
<nowiki>{{Cadre|Un message important|couleur=#ffe9e9|bordure=#d33}}</nowiki>
<nowiki>{{Masquer|titre=Cliquer pour voir|Le contenu caché}}</nowiki>
<nowiki>{{YouTube|id=dQw4w9WgXcQ}}
{{GangHubVideo|id=TITRE_EXACT_OU_ID_DE_LA_VIDEO}}
{{Style|police=Georgia|couleur=#3366cc|effet=neon|contenu=Texte personnalisé}}</nowiki>

Fond différent pour une seule page (à écrire n'importe où dans la page) :
<nowiki>{{Fond|image=mon-fond.png|couleur=#220033|assombrir=0.3|transparence=0.8|mode=remplir}}</nowiki>
Mode : remplir, ajuster, centre ou mosaique. Pour retirer l'image de fond sur cette page : image=aucune.

Bloc flottant à côté du texte (image et/ou texte libres, sans cadre) :
<nowiki>{{Flottant|droite|largeur=250|contenu=[[Fichier:photo.png|250px]]
Légende ou texte}}</nowiki>

Image ou texte au-dessus ou en dessous d'une infobox, dans la même colonne mais hors du cadre :
<nowiki>{{Infobox|dessus=[[Fichier:banniere.png|280px]]|titre=Nom|dessous=Un texte sous l'infobox}}</nowiki>

Pour créer ton propre modèle : crée une page Modèle:Mon bandeau contenant par exemple <nowiki>{{Bandeau|texte={{{1}}}|couleur={{{couleur|#ff9999}}}}}</nowiki> puis utilise <nowiki>{{Mon bandeau|Mon texte}}</nowiki> partout.

== Fenêtres ==
<nowiki>{{Fenêtre|titre=Mon titre|contenu}}</nowiki> crée une fenêtre encadrée. Options : couleur=, bordure=, centre=oui.
<nowiki>{{Colonnes|largeurs=2,1|première colonne|deuxième colonne}}</nowiki> place des fenêtres côte à côte.

== Discussion ==
Chaque page a un onglet Discussion (page Discussion:NomDeLaPage) pour en parler.

== Catégories ==
Ajoute [[Catégorie:Nom]] en bas d'une page pour la ranger dans une catégorie.

----
Tu peux supprimer cette page d'aide quand tu veux.
[[Catégorie:Aide]]`}
// Crée un wiki vierge (page d'accueil + aide)
function fresh(){
  const now=Date.now(),w="Bienvenue sur ce wiki vierge.\n\nClique sur ''Modifier'' pour écrire ta première page. Voir [[Aide:Syntaxe]].";
  return ensure({settings:{},pages:{'Accueil':{text:w,history:[{ts:now,summary:'Création',text:w}]},'Aide:Syntaxe':{text:HELP(),history:[{ts:now,summary:'Création',text:HELP()}]}}});
}
// Migration ponctuelle de l'ancienne base IndexedDB vers Supabase.
// Cette lecture n'est utilisée qu'une fois ; aucune donnée n'y sera réécrite.
const idbRead=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
async function readLegacyIndexedDB(){
  if(!window.indexedDB)return null;
  return new Promise(resolve=>{
    const opening=indexedDB.open('wiki_local_v2');
    opening.onerror=()=>resolve(null);
    opening.onblocked=()=>resolve(null);
    opening.onsuccess=async()=>{
      const old=opening.result;
      try{
        if(!old.objectStoreNames.contains('kv')){old.close();indexedDB.deleteDatabase('wiki_local_v2');return resolve(null)}
        const tx=old.transaction(['kv'],'readonly');
        const legacy=await idbRead(tx.objectStore('kv').get('main'));
        let fileNames=[];
        if(old.objectStoreNames.contains('files')){
          const ft=old.transaction(['files'],'readonly');
          fileNames=await idbRead(ft.objectStore('files').getAllKeys());
        }
        if(!legacy||!legacy.pages){old.close();return resolve(null)}
        // On garde l'ancienne connexion ouverte pour transférer les fichiers un par un,
        // sans charger toutes les vidéos en mémoire simultanément.
        resolve({db:legacy,handle:old,fileNames});
      }catch(e){old.close();console.warn('Migration IndexedDB impossible :',e);resolve(null)}
    };
  });
}
async function deleteLegacyIndexedDB(){
  if(!window.indexedDB)return true;
  if(legacyIDBHandle){legacyIDBHandle.close();legacyIDBHandle=null;}
  return new Promise(resolve=>{
    const r=indexedDB.deleteDatabase('wiki_local_v2');
    r.onsuccess=()=>resolve(true);r.onerror=()=>resolve(false);r.onblocked=()=>resolve(false);
  });
}
// Démarrage : récupère éventuellement l'ancienne base, puis charge Supabase.
async function init(){
  let d=null,isNew=false;
  const legacy=await readLegacyIndexedDB();
  if(legacy){d=legacy.db;legacyIDBHandle=legacy.handle;legacyFileNames=legacy.fileNames||[];legacyIDBLoaded=true;isNew=true;}
  // Import unique de l'ancien stockage local : les fichiers seront envoyés sur Supabase
  // après connexion. Aucune nouvelle donnée n'est ensuite enregistrée dans le navigateur.
  try{
    const old=JSON.parse(localStorage.getItem('wiki_local_v1')||'null');
    if(old&&old.pages){d={settings:old.settings,pages:old.pages};for(const n in (old.files||{}))pendingFiles[n]=dataURLtoBlob(old.files[n]);legacyLocalLoaded=true;isNew=true;}
  }catch(e){console.warn('Ancienne sauvegarde locale illisible :',e)}
  if(!d){
    try{
      const t=$('#embedded').textContent.trim();
      if(t){const o=JSON.parse(t);if(o&&o.pages){d={settings:o.settings,pages:o.pages,auth:o.auth||undefined};for(const n in (o.files||{}))pendingFiles[n]=entryToBlob(o.files[n]);isNew=true;}}
    }catch(e){console.warn('Données intégrées illisibles :',e)}
  }
  if(!d){d=fresh();isNew=true}
  db=ensure(d);
  const ah=db.pages['Aide:Syntaxe'];if(ah&&ah.history.length===1&&ah.text!==HELP()){ah.text=HELP();ah.history[0].text=ah.text;isNew=true}
  ready=true;buildSideCustom();applySettings();await gate();
}

/* =====================================================================
   COMPTES, RÔLES, PROFILS, MEMBRES ET MESSAGES
   Les données sont synchronisées avec Supabase ; les autorisations réelles
   doivent être appliquées côté Supabase avec RLS et les politiques Storage.
   ===================================================================== */
const SK='wiki_session_v1';          // clé où est gardée la session (qui est connecté)
let uid=null,msgRedraw=null;         // uid = compte connecté ; msgRedraw = fonction de rafraîchissement de la messagerie
/* Liste de toutes les permissions que l’on peut donner à un rôle */
const PERMS={edit:'Créer et modifier les pages',delete:'Supprimer / renommer les pages',upload:'Gérer les fichiers',backup:'Exporter, restaurer, fusionner',msg:'Envoyer des messages',groups:'Créer des groupes'};
/* Prépare les données de comptes : rôles « Admin » (verrouillé, tout permis) et « Membre » (lecture + messages) */
function ensureAuth(a){
  a=a||{};a.users=a.users||{};a.convs=a.convs||{};a.roles=a.roles||{};
  if(a.open===undefined)a.open=true;                       // inscriptions ouvertes ou non
  const all={};Object.keys(PERMS).forEach(k=>all[k]=true);
  a.roles.admin={id:'admin',name:'Sigma',color:(a.roles.admin||{}).color||'#d33',admin:true,perms:all};
  if(!a.roles.membre)a.roles.membre={id:'membre',name:'Membre',color:'#3366cc',perms:{msg:true,groups:true}};
  if(!a.roles[a.defRole])a.defRole='membre';               // rôle donné aux nouveaux comptes
  return a;
}
/* Petits outils */
const me=()=>db&&db.auth.users[uid];                                              // compte connecté
const roleOf=u=>db.auth.roles[u.role]||db.auth.roles[db.auth.defRole];            // rôle d’un compte
const rid=()=>Math.random().toString(36).slice(2,8)+Date.now().toString(36);      // identifiant aléatoire
const go=h=>location.hash===h?route():(location.hash=h);                          // change de page (ou recharge si identique)
/* Vrai si le compte connecté possède la permission p (les admins ont tout) */
function can(p){const u=me();if(!u)return false;const r=roleOf(u);return !!r&&(!!r.admin||!!(r.perms&&r.perms[p]))}
const denied=()=>setMain('<h1 class="title">Accès refusé</h1><p>bahahahaha la honte tu peux meme pas faire sa</p>');
/* Photo de profil : la sienne, sinon celle par défaut (Paramètres), sinon la 1re lettre du pseudo */
function av(u,s=32){
  const src=u.avatar||(db.settings.avatarDefault&&fileURLs[db.settings.avatarDefault]),st=`width:${s}px;height:${s}px;font-size:${s/2}px`;
  return src?`<img class="av" style="${st}" src="${esc(src)}" alt="">`:`<span class="av" style="${st}">${esc((u.pseudo[0]||'?').toUpperCase())}</span>`;
}
/* Hash du mot de passe (PBKDF2 + sel) : le mot de passe n’est jamais stocké en clair */
async function hashPw(pw,salt){
  try{
    const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(pw),'PBKDF2',false,['deriveBits']);
    const b=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:new TextEncoder().encode(salt),iterations:100000},k,256);
    return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('');
  }catch(e){let h=5381;const s=salt+pw;for(let r=0;r<2000;r++)for(let i=0;i<s.length;i++)h=((h<<5)+h+s.charCodeAt(i))|0;return 'f'+h}   // secours si crypto indisponible
}
/* Réduit une image en miniature (data URL) : avatar carré ou bannière */
async function smallImg(f,max,sq,t){
  const b=await createImageBitmap(f);let sx=0,sy=0,sw=b.width,sh=b.height;
  if(sq){const m=Math.min(sw,sh);sx=(sw-m)/2;sy=(sh-m)/2;sw=sh=m}
  const k=Math.min(1,max/Math.max(sw,sh)),c=document.createElement('canvas');c.width=Math.round(sw*k);c.height=Math.round(sh*k);
  c.getContext('2d').drawImage(b,sx,sy,sw,sh,0,0,c.width,c.height);return c.toDataURL(t||'image/jpeg',.85);
}
/* Les données d'un autre onglet sont récupérées via la synchronisation Supabase. */
async function reloadDB(){}   // les données sont tenues à jour en direct par Supabase (voir pull())
/* Petite fenêtre modale réutilisable */
function modalBox(html){
  const ov=document.createElement('div');ov.className='modal';ov.innerHTML=`<div class="mbox" style="max-width:420px">${html}</div>`;
  document.body.appendChild(ov);ov.addEventListener('click',e=>{if(e.target===ov)ov.remove()});return ov;
}

/* AUTHENTIFICATION — inscription, connexion, profils, rôles et permissions.
   Pour ajouter une permission, regarder PERMS puis la fonction can(). */
/* ---------- Connexion à Supabase + comptes (Supabase Auth) ---------- */
/* ⚠ À REMPLIR : Supabase → Project Settings → API (l'URL et la clé « anon public » ; cette clé est faite pour être publique) */
const SB_URL='https://lwlknkypyaaxvvhrxiss.supabase.co',SB_KEY='sb_publishable_UX5mc8dpB0vPegATnUjzuQ_HCctAorZ';
const sbOn=!/VOTRE/.test(SB_URL)&&!!window.supabase;                 // vrai si la configuration est faite
const sb=sbOn?window.supabase.createClient(SB_URL,SB_KEY):null;      // client Supabase
/* Appelle la fonction Edge qui convertit le pseudo en identifiant Auth côté serveur. */
async function pseudoAuth(action,pseudo,password){
  const {data,error}=await sb.functions.invoke('pseudo-auth',{body:{action,pseudo,password}});
  if(error){
    let message=error.message||'Erreur pendant l’authentification.';
    try{if(error.context&&typeof error.context.json==='function'){const body=await error.context.json();if(body&&body.error)message=body.error}}catch(e){}
    throw new Error(message);
  }
  if(!data||data.error||!data.session||!data.session.access_token||!data.session.refresh_token)
    throw new Error(data&&data.error?data.error:'Réponse d’authentification invalide.');
  const {error:sessionError}=await sb.auth.setSession({access_token:data.session.access_token,refresh_token:data.session.refresh_token});
  if(sessionError)throw sessionError;
  return data;
}
let snap={},pendingPull=false,rtOn=false,pushing=Promise.resolve();   // état connu du serveur et file d'attente d'écriture
/* Pages où l'on édite : on n'y remplace pas les données en direct (sinon on écraserait la saisie) */
const editing=()=>/^#\/(edit\/|special\/(settings|roles|upload|files))|^#\/user\/[^/]+\/edit/.test(location.hash);

/* Écran de connexion / inscription */
async function authScreen(notice=''){
  const a=$('#auth');a.hidden=false;
  if(!sbOn){a.innerHTML='<div class="mbox"><h2 style="margin:0">Configuration Supabase manquante</h2></div>';return}
  let info={first:false,open:true};try{const r=await sb.rpc('public_info');if(r.data)info=r.data}catch(e){}
  let mode=info.first?'reg':'log';
  const draw=()=>{
    a.innerHTML=`<div class="mbox"><h2 style="margin-top:0">${esc(db.settings.name)}</h2>
    <p class="muted">${info.first?'Premier lancement : le compte que tu crées sera administrateur.':mode==='log'?'Connecte-toi pour accéder au wiki.':'Créer un compte'}</p>
    <div class="row"><label>Pseudo</label><input type="text" id="lu" autocomplete="username"></div>
    <div class="row"><label>Mot de passe</label><input type="password" id="lp" autocomplete="current-password"></div>
    ${mode==='reg'?'<div class="row"><label>Confirmer le mot de passe</label><input type="password" id="lp2"></div>':''}
    ${notice?`<p class="red">${esc(notice)}</p>`:''}<p class="red" id="le"></p><button id="lg">${mode==='log'?'Se connecter':'Créer le compte'}</button>
    <a href="#" id="sw">${mode==='log'?'Créer un compte':'J’ai déjà un compte'}</a></div>`;
    const sw=$('#sw');if(sw)sw.onclick=e=>{e.preventDefault();mode=mode==='log'?'reg':'log';draw()};
    $('#lg').onclick=submit;a.querySelectorAll('input[type=password],#lu').forEach(i=>i.onkeydown=e=>{if(e.key==='Enter')submit()});
  };
  const submit=async()=>{
    const u=$('#lu').value.trim(),p=$('#lp').value,err=t=>$('#le').textContent=t;
    if(mode==='log'){
      try{await pseudoAuth('signin',u,p);await gate()}catch(e){err(e.message||'Pseudo ou mot de passe incorrect.')}
      return;
    }
    if(!/^[A-Za-z0-9_-]{2,24}$/.test(u))return err('Pseudo : 2 à 24 caractères (lettres, chiffres, _ ou -).');
    if(p.length<6)return err('Mot de passe : 6 caractères minimum.');
    if(p!==$('#lp2').value)return err('t con ou tu fait expres');
    try{
      await pseudoAuth('signup',u,p);

      const userResult=await sb.auth.getUser();
      const user=userResult.data&&userResult.data.user;
      if(userResult.error||!user)throw new Error('Compte créé, mais utilisateur introuvable (mdr)');

      // Le wiki a besoin d’une ligne de profil dans store pour reconnaître le compte.
      const check=await sb.from('store')
        .select('key',{count:'exact',head:true})
        .eq('kind','user');
      if(check.error)throw check.error;

      const firstUser=(check.count||0)===0;
      const profile={
        id:user.id,
        pseudo:u,
        role:firstUser?'admin':(db.auth.defRole||'membre'),
        created:Date.now(),
        last:Date.now(),
        avatar:'',
        p:{
          mood:'',status:'',bio:'',tags:'',fields:'',links:'',
          col:false,banner:'#3366cc',bg:'#ffffff',txt:'#222222',
          font:'',fxb:'none',fxa:'none',fxt:'none',avShape:'circle',bannerHeight:160,bannerOverlay:.62,badgesOwned:[],badgesShow:[],
          dm:true,stats:true
        }
      };
      const saved=await sb.from('store').upsert(
        {kind:'user',key:user.id,data:profile},
        {onConflict:'kind,key'}
      );
      if(saved.error)throw saved.error;

      await gate();
    }catch(e){
      err(e.message||'Impossible de créer le compte.');
    }
  };
  draw();
}
/* Déconnexion : ferme la session Supabase puis recharge l'application. */
async function logout(){
  if(sb)await sb.auth.signOut();
  location.hash='';location.reload();
}
/* Au démarrage / après connexion : vérifie la session, télécharge les données, ouvre le wiki */
async function gate(){
  if(!sbOn){uid=null;return authScreen()}
  const sessionResult=await sb.auth.getSession();
  const session=sessionResult.data&&sessionResult.data.session;
  if(!session){uid=null;chrome();return authScreen()}
  uid=session.user.id;
  try{
    await pull();
    // Transfert des anciens fichiers IndexedDB un par un pour ne pas saturer la RAM.
    if(legacyIDBLoaded&&legacyIDBHandle&&legacyIDBHandle.objectStoreNames.contains('files')){
      for(const name of legacyFileNames){
        const tx=legacyIDBHandle.transaction(['files'],'readonly');
        const blob=await idbRead(tx.objectStore('files').get(name));
        if(blob)await remotePut(name,blob);
      }
    }
    // Transfert des fichiers d'une ancienne sauvegarde JSON ou d'un HTML partagé.
    for(const [name,blob] of Object.entries(pendingFiles)){await remotePut(name,blob);delete pendingFiles[name];}
    if(legacyLocalLoaded){localStorage.removeItem('wiki_local_v1');legacyLocalLoaded=false;}
    if(legacyIDBLoaded){
      if(await deleteLegacyIndexedDB()){legacyIDBLoaded=false;legacyFileNames=[];}
      else console.warn('Ancienne base locale non supprimée (elle est ignorée par cette version).');
    }
  }catch(e){
    console.error('Erreur de synchronisation Supabase :',e);
    chrome();
    return authScreen('La synchronisation avec Supabase a échoué : '+(e.message||e));
  }

  // Un compte Auth sans profil wiki ne peut pas accéder au wiki.
  if(!db.auth.users[uid]){
    await sb.auth.signOut();
    uid=null;
    alert('Ce compte n’existe plus ou son profil wiki est absent.');
    return authScreen();
  }

  if(!Object.keys(db.pages).length&&can('edit'))db.pages=fresh().pages;
  const currentUser=db.auth.users[uid];
  currentUser.last=Date.now();
  prefs.user=currentUser.pseudo;
  savePrefs();
  save();
  buildSideCustom();
  $('#auth').hidden=true;
  startRealtime();
  route();
}
/* ---------- Synchronisation avec Supabase ---------- */
/* Transforme l'état en mémoire en lignes {type|clé → JSON} pour comparer avec Supabase. */
function rowsOf(){
  const m={},add=(k,key,v)=>m[k+'|'+key]=JSON.stringify(v);
  add('setting','main',db.settings);add('setting','auth',{open:db.auth.open,defRole:db.auth.defRole});
  for(const t in db.pages)add('page',t,db.pages[t]);
  for(const k in db.auth.roles)add('role',k,db.auth.roles[k]);
  for(const k in db.auth.users)add('user',k,db.auth.users[k]);
  for(const k in db.emojis)add('emoji',k,db.emojis[k]);
  for(const k in db.auth.convs){const {msgs,read,...rest}=db.auth.convs[k];add('conv',k,rest);
    msgs.forEach(x=>add('msg',k+'.'+x.id,Object.assign({cid:k},x)));if(read[uid])add('read',k+'.'+uid,{cid:k,uid,ts:read[uid]})}
  return m;
}
/* Envoie au serveur uniquement ce qui a changé depuis la dernière synchronisation (appelé par save()) */
function push(){pushing=pushing.then(doPush).catch(e=>{console.error(e);alert('Le serveur a refusé une modification : '+(e.message||e));return pull(true)})}
async function doPush(){
  if(!sbOn||!uid)return;
  const now=rowsOf(),old=snap,up=[],upd=[],del=[];
  for(const k in now)if(old[k]!==now[k]){const [kind,...r]=k.split('|'),row={kind,key:r.join('|'),data:JSON.parse(now[k])};
    ((kind==='user'||kind==='conv')&&k in old?upd:up).push(row)}      // profils/conversations existants : « update » (droits plus fins)
  for(const k in old)if(!(k in now)){const [kind,...r]=k.split('|');del.push([kind,r.join('|')])}
  snap=now;
  if(up.length){const r=await sb.from('store').upsert(up,{onConflict:'kind,key'});if(r.error)throw r.error}
  for(const x of upd){const r=await sb.from('store').update({data:x.data}).eq('kind',x.kind).eq('key',x.key);if(r.error)throw r.error}
  for(const [kind,key] of del){const r=await sb.from('store').delete().eq('kind',kind).eq('key',key);if(r.error)throw r.error}
}
/* Télécharge toutes les données visibles par ce compte et reconstruit db (le serveur fait foi) */
async function pull(force){
  if(!sbOn||!uid)return;
  if(!force&&editing()){pendingPull=true;return}
  let rows=[];for(let i=0;;i+=1000){const r=await sb.from('store').select('kind,key,data').order('kind').order('key').range(i,i+999);if(r.error)throw r.error;rows=rows.concat(r.data);if(r.data.length<1000)break}
  // Une table vide (ou ne contenant que les profils) correspond au premier démarrage :
  // on initialise alors Supabase avec le wiki vierge ou les données importées.
  const hasWikiContent=rows.some(r=>r.kind!=='user');
  if(!hasWikiContent){
    const remoteUsers={};
    rows.filter(r=>r.kind==='user').forEach(r=>remoteUsers[r.key]=r.data);
    db.auth.users=Object.assign({},db.auth.users||{},remoteUsers);
    const localRows=rowsOf();
    const batch=Object.entries(localRows).map(([k,v])=>{const i=k.indexOf('|');return {kind:k.slice(0,i),key:k.slice(i+1),data:JSON.parse(v)}});
    if(batch.length){const saved=await sb.from('store').upsert(batch,{onConflict:'kind,key'});if(saved.error)throw saved.error;}
    snap=localRows;
    applySettings();
    return; // le transfert des éventuels fichiers importés est effectué par gate().
  }
  const d={settings:{},pages:{},emojis:{},auth:{users:{},roles:{},convs:{},open:true,defRole:'membre'}},files=[],reads=[],msgs=[];
  rows.forEach(({kind,key,data:x})=>{
    if(kind==='setting'){if(key==='main')d.settings=x;else{d.auth.open=x.open;d.auth.defRole=x.defRole}}
    else if(kind==='page')d.pages[key]=x;else if(kind==='role')d.auth.roles[key]=x;else if(kind==='user')d.auth.users[key]=x;
    else if(kind==='emoji')d.emojis[key]=x;else if(kind==='conv')d.auth.convs[key]=Object.assign({msgs:[],read:{}},x);
    else if(kind==='msg')msgs.push(x);else if(kind==='read')reads.push(x);else if(kind==='file')files.push(x)});
  msgs.sort((a,b)=>a.ts-b.ts).forEach(x=>{const c=d.auth.convs[x.cid];if(c)c.msgs.push(x)});
  reads.forEach(x=>{const c=d.auth.convs[x.cid];if(c)c.read[x.uid]=x.ts});
  db=ensure(d);snap=rowsOf();await syncFiles(files);applySettings();
}
/* Charge uniquement les URL et métadonnées : aucun fichier n'est téléchargé dans le navigateur. */
async function syncFiles(list){
  const names=new Set(list.map(f=>f.name));
  for(const f of list){
    filePath[f.name]=f.path||'';
    if(Array.isArray(f.chunks)&&f.chunks.length){fileChunks[f.name]=f.chunks;fileURLs[f.name]='';}
    else{delete fileChunks[f.name];fileURLs[f.name]=sb.storage.from('files').getPublicUrl(f.path).data.publicUrl;}
    fileTypes[f.name]=f.type||guessType(f.name);fileSizes[f.name]=Number(f.size)||0;
  }
  for(const n of Object.keys(fileURLs))if(!names.has(n))dropMaps(n);
  renderSiteStats();
}
const VIDEO_PART_SIZE=45*1024*1024; // marge sous la limite Supabase de 50 Mo
async function remotePut(n,b){
  if(!sbOn||!uid)throw new Error('Connecte-toi à Supabase avant d’envoyer un fichier.');
  if(!can('upload'))throw new Error('Il faut la permission « Gérer les fichiers ».');
  const oldChunks=fileChunks[n]||[],oldPath=filePath[n];
  const type=b.type||guessType(n);let meta,uploaded=[];
  if(type.startsWith('video/')&&b.size>VIDEO_PART_SIZE){
    const chunks=[];
    for(let offset=0,index=0;offset<b.size;offset+=VIDEO_PART_SIZE,index++){
      const part=b.slice(offset,Math.min(offset+VIDEO_PART_SIZE,b.size),type);
      const path=rid()+'_'+n.replace(/[^\w.-]/g,'_')+'.part'+String(index+1).padStart(3,'0');
      const up=await sb.storage.from('files').upload(path,part,{contentType:'application/octet-stream',upsert:false});
      if(up.error){if(uploaded.length)await sb.storage.from('files').remove(uploaded);throw up.error;}
      uploaded.push(path);chunks.push({path,size:part.size});
    }
    meta={name:n,type,size:b.size,chunks,chunked:true};
  }else{
    const path=rid()+'_'+n.replace(/[^\w.-]/g,'_');
    const up=await sb.storage.from('files').upload(path,b,{contentType:type,upsert:false});
    if(up.error)throw up.error;uploaded.push(path);meta={name:n,type,size:b.size,path};
  }
  const r=await sb.from('store').upsert({kind:'file',key:n,data:meta},{onConflict:'kind,key'});
  if(r.error){if(uploaded.length)await sb.storage.from('files').remove(uploaded);throw r.error;}
  filePath[n]=meta.path||'';fileChunks[n]=meta.chunks||[];
  fileURLs[n]=meta.chunks?'':sb.storage.from('files').getPublicUrl(meta.path).data.publicUrl;
  fileTypes[n]=type;fileSizes[n]=b.size;
  const obsolete=[...(oldChunks.map(x=>x.path)),...(oldPath?[oldPath]:[])].filter(x=>!uploaded.includes(x));
  if(obsolete.length){const rm=await sb.storage.from('files').remove(obsolete);if(rm.error)console.warn('Anciennes parties non supprimées :',rm.error);}
  renderSiteStats();
}
async function remoteDel(n){
  if(!sbOn||!uid)throw new Error('Connecte-toi à Supabase avant de supprimer un fichier.');
  const paths=[...(fileChunks[n]||[]).map(x=>x.path),...(filePath[n]?[filePath[n]]:[])];
  if(paths.length){const rm=await sb.storage.from('files').remove(paths);if(rm.error)throw rm.error;}
  const r=await sb.from('store').delete().eq('kind','file').eq('key',n);if(r.error)throw r.error;
  dropMaps(n);
}
async function getPlayableFileURL(name){
  if(!fileChunks[name]?.length)return fileURLs[name]||'';
  if(fileURLs[name])return fileURLs[name];
  const blobs=[];
  for(const part of fileChunks[name]){const u=sb.storage.from('files').getPublicUrl(part.path).data.publicUrl;const r=await fetch(u);if(!r.ok)throw new Error('Impossible de charger une partie de la vidéo.');blobs.push(await r.blob());}
  fileURLs[name]=URL.createObjectURL(new Blob(blobs,{type:fileTypes[name]||'video/mp4'}));
  return fileURLs[name];
}
function bindChunkedVideos(root=document){
  root.querySelectorAll('video[data-video-file]').forEach(v=>{if(v.dataset.partsBound)return;v.dataset.partsBound='1';const name=v.dataset.videoFile;getPlayableFileURL(name).then(url=>{if(url){v.src=url;v.load()}}).catch(e=>{v.poster='';v.insertAdjacentHTML('afterend','<small class="red">Vidéo impossible à reconstituer : '+esc(e.message)+'</small>')});});
}
/* Temps réel : dès qu'une ligne change chez quelqu'un, on se resynchronise et on rafraîchit l'écran */
function startRealtime(){
  if(rtOn)return;rtOn=true;let t;
  sb.channel('wiki').on('postgres_changes',{event:'*',schema:'public',table:'store'},()=>{
    clearTimeout(t);t=setTimeout(async()=>{
      await pull();if(!uid)return;buildSideCustom();chrome();
      if(msgRedraw)msgRedraw();else if(!editing()&&/^(#\/?)?$|^#\/wiki\//.test(location.hash))route();   // pages en lecture : rafraîchies
    },500)}).subscribe();
}

/* ---------- Émojis personnalisés ---------- */
const STD=['😀','😂','😍','😎','🥳','😢','😡','👍','👎','❤️','🔥','🎉','🤔','🙏','👀','💯'];
/* Remplace :nom: par l'image de l'émoji dans un texte déjà échappé */
const emo=h=>h.replace(/:([\w-]{1,24}):/g,(m,n)=>db.emojis[n]?`<img class="emo" src="${esc(db.emojis[n].data)}" alt=":${n}:" title=":${n}:">`:m);
/* Gestion des émojis dans les paramètres (admin) */
function emoManage(){
  const draw=()=>{
    $('#emol').innerHTML=Object.values(db.emojis).map(e=>`<span class="chip"><img class="emo" src="${esc(e.data)}"> :${esc(e.name)}: <a href="#" data-ed="${esc(e.name)}" class="red">×</a></span>`).join('')||'<span class="muted">Aucun émoji pour l’instant.</span>';
    document.querySelectorAll('[data-ed]').forEach(a=>a.onclick=e=>{e.preventDefault();delete db.emojis[a.dataset.ed];save();draw()});
  };
  draw();
  $('#ea').onclick=async()=>{
    const n=$('#en').value.trim().toLowerCase();
    if(!/^[\w-]{1,24}$/.test(n))return alert('Nom : lettres, chiffres, - ou _ (24 caractères max).');
    if(db.emojis[n])return alert('Ce nom existe déjà.');
    const name=await chooseImageName();if(!name)return;
    try{const f=await imageNameAsFile(name);db.emojis[n]={name:n,data:await smallImg(f,64,false,'image/png')};save();$('#en').value='';draw()}catch(e){alert('Image illisible : '+e.message)}
  };
}

/* Met à jour tout ce qui dépend du compte : menus autorisés, nom en haut, liste des membres, messages non lus */
function chrome(){
  const u=me();document.body.classList.toggle('out',!u);if(!u){renderMusicUI();return;}
  document.querySelectorAll('[data-perm]').forEach(a=>a.hidden=!can(a.dataset.perm));
  $('#me').innerHTML=`<a href="#/user/${u.id}" class="mem" style="padding:0">${av(u,28)}<b>${esc(u.pseudo)}</b></a><button class="sec" id="lo">Déconnexion</button>`;
  $('#lo').onclick=logout;
  const n=myConvs().filter(isUnread).length;$('#msgLink').hidden=!can('msg');$('#msgLink').textContent='Chaturbate'+(n?` (${n})`:'');
  const m=$('#members'),list=Object.values(db.auth.users).sort((a,b)=>a.pseudo.localeCompare(b.pseudo,'fr'));
  m.hidden=!db.settings.membersShow;
  m.innerHTML=`<h4>Membres (${list.length})</h4>`+list.map(x=>{const r=roleOf(x);return `<a class="mem" href="#/user/${x.id}">${av(x,32)}<span><b style="color:${esc(r.color)}">${esc(x.pseudo)}</b><br><small class="muted">${esc(r.name)}</small></span></a>`}).join('');
  renderMusicUI();
}

/* MODULE MUSIQUE — albums, pistes, lecteur, statistiques et favoris.
   Les éléments visuels du lecteur sont définis dans le CSS music-* ; les actions sont gérées ici. */
/* ---------- Bibliothèque musicale persistante ---------- */
const musicState={open:false,albumId:null,trackIndex:0,started:false,section:'albums'};
const musicStats={items:{},likes:[],myPlays:[],loaded:false,busy:false};
let musicStatsRefreshTimer=null;
function startMusicStatsRefresh(){
  if(musicStatsRefreshTimer)clearInterval(musicStatsRefreshTimer);
  musicStatsRefreshTimer=setInterval(async()=>{
    if(!musicState.open||document.hidden||!uid)return;
    const ok=await loadMusicStats();
    if(ok&&musicState.open)drawMusicDrawer();
  },5000);
}
function stopMusicStatsRefresh(){
  if(musicStatsRefreshTimer){clearInterval(musicStatsRefreshTimer);musicStatsRefreshTimer=null;}
}
const musicKey=(kind,id)=>kind+':'+id;
const musicStat=(kind,id)=>musicStats.items[musicKey(kind,id)]||{plays:0,likes:0};
const musicLiked=(kind,id)=>musicStats.likes.some(x=>x.kind===kind&&x.item_id===id);
const musicCount=n=>Number(n||0).toLocaleString('fr-FR');
async function loadMusicStats(){if(!sb||!uid||musicStats.busy)return;musicStats.busy=true;try{const [st,lk,mp]=await Promise.all([sb.rpc('music_public_stats'),sb.from('music_likes').select('kind,item_id,album_id').eq('user_id',uid),sb.from('music_plays').select('album_id,track_id,created_at').eq('user_id',uid)]);if(st.error)throw st.error;if(lk.error)throw lk.error;if(mp.error)throw mp.error;musicStats.items={};(st.data||[]).forEach(x=>musicStats.items[musicKey(x.kind,x.item_id)]={plays:Number(x.play_count||0),likes:Number(x.like_count||0)});musicStats.likes=lk.data||[];musicStats.myPlays=mp.data||[];musicStats.loaded=true;return true;}catch(e){console.error('Statistiques musicales Supabase indisponibles',e);return false}finally{musicStats.busy=false}}
async function recordMusicPlay(albumId,trackId){if(!sb||!uid)return;try{const {error}=await sb.from('music_plays').insert({user_id:uid,album_id:albumId,track_id:trackId});if(error)throw error;musicStats.loaded=false;await loadMusicStats();if(musicState.open)drawMusicDrawer()}catch(e){console.error('Écoute non comptabilisée',e);alert('La lecture fonctionne, mais Supabase n’a pas enregistré cette écoute : '+(e.message||e))}}
const musicLikeLocks=new Set();
async function toggleMusicLike(kind,itemId,albumId=''){
  if(!sb||!uid)return alert('Connexion Supabase nécessaire pour les likes.');
  const lockKey=musicKey(kind,itemId);if(musicLikeLocks.has(lockKey))return;musicLikeLocks.add(lockKey);
  try{
    // Toujours lire l'état réel dans Supabase : le cache local peut être ancien.
    const {data:existing,error:readError}=await sb.from('music_likes').select('user_id,kind,item_id').eq('user_id',uid).eq('kind',kind).eq('item_id',itemId).maybeSingle();
    if(readError)throw readError;
    if(existing){
      const {error}=await sb.from('music_likes').delete().eq('user_id',uid).eq('kind',kind).eq('item_id',itemId);
      if(error)throw error;
    }else{
      // ignoreDuplicates évite l'erreur de clé primaire si une autre page a créé le like entre-temps.
      const {error}=await sb.from('music_likes').upsert({user_id:uid,kind,item_id:itemId,album_id:albumId||null},{onConflict:'user_id,kind,item_id',ignoreDuplicates:true});
      if(error)throw error;
    }
    musicStats.likes=musicStats.likes.filter(x=>!(x.kind===kind&&x.item_id===itemId));if(!existing)musicStats.likes.push({kind,item_id:itemId,album_id:albumId||null});musicStats.loaded=false;drawMusicDrawer();await loadMusicStats();drawMusicDrawer();
  }catch(e){console.error(e);alert('Impossible de modifier ce favori : '+(e.message||e))}
  finally{musicLikeLocks.delete(lockKey)}
}
function musicPersonalStats(){const total=musicStats.myPlays.length,byTrack={},byAlbum={};musicStats.myPlays.forEach(x=>{byTrack[x.track_id]=(byTrack[x.track_id]||0)+1;byAlbum[x.album_id]=(byAlbum[x.album_id]||0)+1});return {total,byTrack,byAlbum}}
const musicAlbums=()=>db?.settings?.musicAlbums||[];
const musicAllowed=()=>!!me()&&(can('roles')||!!db.settings.musicPublic);
const musicAlbum=id=>musicAlbums().find(a=>a.id===id);
const musicTrack=()=>{const a=musicAlbum(musicState.albumId);return a&&a.tracks? a.tracks[musicState.trackIndex]||null:null};
const musicTime=t=>{t=Number(t);if(!Number.isFinite(t)||t<0)return '0:00';return Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')};
function renderMusicUI(){
  const btn=$('#musicToggle'),drawer=$('#musicDrawer'),player=$('#musicPlayer');if(!btn||!drawer||!player)return;
  const allowed=musicAllowed();btn.hidden=!allowed;renderGangDock();
  if(!allowed){drawer.hidden=true;musicState.open=false;stopMusicStatsRefresh();if(musicState.started)stopMusic();}
  else{const label=btn.querySelector('.dock-label');if(label)label.textContent=musicState.open?'× Fermer':'♫ Musique';btn.title=musicState.open?'Fermer la bibliothèque':'Ouvrir la bibliothèque musicale';}
  const audio=$('#musicAudio');player.hidden=!musicState.started;
  if(musicState.open&&allowed){drawer.hidden=false;drawMusicDrawer();}else drawer.hidden=true;
  const tr=musicTrack(),al=musicAlbum(musicState.albumId);
  if(tr){$('#mpTitle').textContent=tr.title||tr.file;$('#mpAlbum').textContent=al?.title||'';const cov=al?.cover&&fileURLs[al.cover];$('#mpCover').innerHTML=cov?`<img src="${esc(cov)}" alt="">`:'♫';}
}
function drawMusicDrawer(){
  if(!musicAllowed())return;
  const box=$('#musicDrawerContent'),albums=musicAlbums(),admin=can('roles'),a=musicAlbum(musicState.albumId);
  const side=`<aside class="music-sidebar"><div class="music-brand">♫ GANG ARCHIVE</div><div class="music-side-label">EXPLORER</div><button class="music-side-item ${musicState.section==='albums'?'active':''}" id="musicNavAlbums">◉　Albums</button><button class="music-side-item ${musicState.section==='favorites'?'active':''}" id="musicNavFavorites">♥　Mes favoris</button><button class="music-side-item ${musicState.section==='stats'?'active':''}" id="musicNavStats">▥　Stats perso</button><button class="music-side-item" id="musicCloseSide">←　Retour au wiki</button><div class="music-side-label">BIBLIOTHÈQUE</div><button class="music-side-item" id="musicNavAll">▤　Tous les albums</button></aside>`;
  if(a){
    const cover=a.cover&&fileURLs[a.cover],illustration=a.illustration&&fileURLs[a.illustration];
    box.innerHTML=side+`<main class="music-main"><div class="music-mainhead"><button id="musicBack">← Retour aux albums</button><button id="musicClose">✕ Fermer</button></div><div class="music-detail"><section class="music-detail-art">${cover?`<img src="${esc(cover)}" alt="Couverture de ${esc(a.title)}">`:'<div class="music-detail-cover">♫</div>'}<h1>${esc(a.title)}</h1><p>${esc(a.description||'Album · Gang Archive')}</p>${illustration?`<img src="${esc(illustration)}" alt="Illustration de ${esc(a.title)}" style="margin-top:16px;max-height:230px;object-fit:cover">`:''}<div class="music-metrics"><span>▶ <b>${musicCount(musicStat('album',a.id).plays)}</b> écoutes</span><span>♥ <b>${musicCount(musicStat('album',a.id).likes)}</b> likes</span></div><div class="music-actions"><button class="primary" id="musicPlayAlbum">▶　Écouter</button><button class="music-like ${musicLiked('album',a.id)?'liked':''}" id="musicLikeAlbum" aria-pressed="${musicLiked('album',a.id)?'true':'false'}" title="${musicLiked('album',a.id)?'Retirer des favoris':'Ajouter aux favoris'}">${musicLiked('album',a.id)?'♥ Aimé':'♡ J’aime'} · ${musicCount(musicStat('album',a.id).likes)}</button>${admin?'<button id="musicEditAlbum">✎ Modifier</button><button id="musicDeleteAlbum">Supprimer</button>':''}</div></section><section class="music-detail-list"><h2>Titres <small style="float:right;color:#999;font:13px Arial">${(a.tracks||[]).length} titre(s)</small></h2><div id="musicTrackList"></div>${admin?'<div class="music-actions"><button id="musicAddTracks">＋ Ajouter des chansons</button></div>':''}</section></div></main>`;
    $('#musicBack').onclick=()=>{musicState.albumId=null;musicState.section='albums';drawMusicDrawer()};$('#musicClose').onclick=closeMusicDrawer;$('#musicLikeAlbum').onclick=()=>toggleMusicLike('album',a.id);
    $('#musicPlayAlbum').onclick=()=>{if(a.tracks?.length)playMusic(a.id,0);else alert('Ajoute des chansons à cet album avant de le lancer.')};
    const list=$('#musicTrackList'),tracks=a.tracks||[];
    list.innerHTML=tracks.length?tracks.map((t,i)=>`<div class="music-track ${musicState.albumId===a.id&&musicState.trackIndex===i&&$('#musicAudio').src===fileURLs[t.file]?'active':''}"><span>${String(i+1).padStart(2,'0')}</span><button class="mt-play" data-mtrack="${i}">▶　<b>${esc(t.title||t.file)}</b><small>${esc(t.file||'')}</small></button><span class="music-metrics">▶ ${musicCount(musicStat('track',t.id).plays)}　♥ ${musicCount(musicStat('track',t.id).likes)}</span><button class="music-like ${musicLiked('track',t.id)?'liked':''}" data-mlike="${i}" aria-pressed="${musicLiked('track',t.id)?'true':'false'}" title="${musicLiked('track',t.id)?'Retirer des favoris':'Ajouter aux favoris'}">${musicLiked('track',t.id)?'♥':'♡'}</button>${admin?`<button data-mrename="${i}" title="Renommer">✎</button><button data-mremove="${i}" title="Retirer">×</button>`:''}</div>`).join(''):'<p style="color:#999;padding:18px">Aucune chanson dans cet album.</p>';
    list.querySelectorAll('[data-mtrack]').forEach(b=>b.onclick=()=>playMusic(a.id,+b.dataset.mtrack));list.querySelectorAll('[data-mlike]').forEach(b=>b.onclick=()=>toggleMusicLike('track',tracks[+b.dataset.mlike].id,a.id));
    list.querySelectorAll('[data-mrename]').forEach(b=>b.onclick=()=>{const t=a.tracks[+b.dataset.mrename],v=prompt('Nom de la chanson :',t.title||t.file);if(v&&v.trim()){t.title=v.trim();save();drawMusicDrawer()}});
    list.querySelectorAll('[data-mremove]').forEach(b=>b.onclick=()=>{const i=+b.dataset.mremove;if(!confirm('Retirer cette chanson de l’album ?'))return;a.tracks.splice(i,1);if(musicState.albumId===a.id&&musicState.trackIndex===i)stopMusic();save();drawMusicDrawer()});
    const add=$('#musicAddTracks');if(add)add.onclick=()=>addMusicTracks(a.id);
    const edit=$('#musicEditAlbum');if(edit)edit.onclick=()=>editMusicAlbum(a.id);
    const del=$('#musicDeleteAlbum');if(del)del.onclick=()=>{if(!confirm('Supprimer cet album ? Les fichiers resteront dans les fichiers du wiki.'))return;db.settings.musicAlbums=musicAlbums().filter(x=>x.id!==a.id);musicState.albumId=null;save();drawMusicDrawer()};
  }else if(musicState.section==='favorites'){
    const fav=musicStats.likes.filter(x=>x.kind==='track').map(x=>{for(const al of albums){const tr=(al.tracks||[]).find(t=>t.id===x.item_id);if(tr)return {album:al,track:tr}}return null}).filter(Boolean),favAlbums=musicStats.likes.filter(x=>x.kind==='album').map(x=>musicAlbum(x.item_id)).filter(Boolean);
    box.innerHTML=side+`<main class="music-main"><div class="music-mainhead"><h1>Mes favoris</h1><span style="color:#aaa">${fav.length} chanson(s)</span><button id="musicClose">✕ Fermer</button></div><div class="music-statgrid"><div class="music-stat"><strong>${fav.length}</strong><span>Chansons likées par toi</span></div><div class="music-stat"><strong>${musicStats.likes.filter(x=>x.kind==='album').length}</strong><span>Albums likés par toi</span></div></div><h2 class="music-section-title">Chansons</h2><div id="musicFavList"></div><h2 class="music-section-title">Albums</h2><div id="musicFavAlbums" class="music-grid"></div></main>`;$('#musicClose').onclick=closeMusicDrawer;$('#musicFavAlbums').innerHTML=favAlbums.map(al=>`<button class="music-album" data-favalbum="${esc(al.id)}">${al.cover&&fileURLs[al.cover]?`<img src="${esc(fileURLs[al.cover])}" alt="">`:'<div class="music-cover-placeholder">♫</div>'}<b>${esc(al.title)}</b></button>`).join('')||'<p style="color:#999">Aucun album liké.</p>';$('#musicFavAlbums').querySelectorAll('[data-favalbum]').forEach(b=>b.onclick=()=>{musicState.albumId=b.dataset.favalbum;musicState.section='albums';drawMusicDrawer()});$('#musicFavList').innerHTML=fav.length?fav.map((x,i)=>`<div class="music-track"><span>${i+1}</span><button class="mt-play" data-favplay="${esc(x.album.id)}|${esc(x.track.id)}"><b>${esc(x.track.title||x.track.file)}</b><small>${esc(x.album.title)}</small></button><button class="music-like liked" data-favunlike="${esc(x.track.id)}">♥</button></div>`).join(''):'<p style="color:#999">Tu n’as encore liké aucune chanson.</p>';$('#musicFavList').querySelectorAll('[data-favplay]').forEach(b=>b.onclick=()=>{const [aid,tid]=b.dataset.favplay.split('|'),al=musicAlbum(aid);playMusic(aid,al.tracks.findIndex(t=>t.id===tid))});$('#musicFavList').querySelectorAll('[data-favunlike]').forEach(b=>b.onclick=()=>toggleMusicLike('track',b.dataset.favunlike));
  }else if(musicState.section==='stats'){
    const ps=musicPersonalStats(),top=Object.entries(ps.byTrack).sort((a,b)=>b[1]-a[1]).slice(0,10);
    box.innerHTML=side+`<main class="music-main"><div class="music-mainhead"><h1>Mes statistiques</h1><button id="musicClose">✕ Fermer</button></div><div class="music-statgrid"><div class="music-stat"><strong>${musicCount(ps.total)}</strong><span>Écoutes personnelles</span></div><div class="music-stat"><strong>${musicCount(musicStats.likes.filter(x=>x.kind==='track').length)}</strong><span>Chansons likées</span></div><div class="music-stat"><strong>${musicCount(musicStats.likes.filter(x=>x.kind==='album').length)}</strong><span>Albums likés</span></div><div class="music-stat"><strong>${musicCount(new Set(musicStats.myPlays.map(x=>x.album_id)).size)}</strong><span>Albums écoutés</span></div></div><h2 class="music-section-title">Tes chansons les plus écoutées</h2><div id="musicTopTracks"></div></main>`;$('#musicClose').onclick=closeMusicDrawer;$('#musicTopTracks').innerHTML=top.length?top.map(([id,n])=>{let found=null;for(const al of albums){const tr=(al.tracks||[]).find(t=>t.id===id);if(tr){found={al,tr};break}}return found?`<div class="music-track"><span>▶ ${n}</span><div class="mt-play"><b>${esc(found.tr.title||found.tr.file)}</b><small>${esc(found.al.title)}</small></div></div>`:''}).join(''):'<p style="color:#999">Lance quelques chansons pour voir tes statistiques ici.</p>';
  }else{
    box.innerHTML=side+`<main class="music-main"><div class="music-mainhead"><h1>Albums</h1><span style="color:#aaa">${albums.length} album(s) · statistiques globales</span><button id="musicClose">✕ Fermer</button></div><div class="music-toolbar"><input id="musicSearch" placeholder="⌕　Rechercher un album, un artiste…"><select id="musicSort" style="background:#111113;color:#eee;border:1px solid #555;border-radius:7px;padding:10px"><option value="az">Trier A–Z</option><option value="za">Trier Z–A</option><option value="new">Plus récents</option></select>${admin?'<button id="musicCreate">＋ Créer un album</button>':''}</div><div id="musicAlbumGrid" class="music-grid"></div></main>`;
    $('#musicClose').onclick=closeMusicDrawer;
    const renderAlbums=()=>{const q=$('#musicSearch').value.toLocaleLowerCase(),sort=$('#musicSort').value;let arr=albums.filter(x=>(x.title+' '+(x.description||'')).toLocaleLowerCase().includes(q));if(sort==='az')arr.sort((x,y)=>x.title.localeCompare(y.title));if(sort==='za')arr.sort((x,y)=>y.title.localeCompare(x.title));if(sort==='new')arr.reverse();$('#musicAlbumGrid').innerHTML=arr.map(x=>{const cv=x.cover&&fileURLs[x.cover];return `<button class="music-album" data-malbum="${esc(x.id)}">${cv?`<img src="${esc(cv)}" alt="Couverture de ${esc(x.title)}">`:'<div class="music-cover-placeholder">♫</div>'}<b>${esc(x.title)}</b><small>${(x.tracks||[]).length} titre(s) · ▶ ${musicCount(musicStat('album',x.id).plays)} · ♥ ${musicCount(musicStat('album',x.id).likes)}</small></button>`}).join('')||'<p style="color:#999">Aucun album trouvé.</p>';$('#musicAlbumGrid').querySelectorAll('[data-malbum]').forEach(b=>b.onclick=()=>{musicState.albumId=b.dataset.malbum;drawMusicDrawer()})};
    $('#musicSearch').oninput=renderAlbums;$('#musicSort').onchange=renderAlbums;renderAlbums();const c=$('#musicCreate');if(c)c.onclick=showMusicAlbumForm;
  }
  $('#musicNavAlbums')?.addEventListener('click',()=>{musicState.albumId=null;musicState.section='albums';drawMusicDrawer()});$('#musicNavAll')?.addEventListener('click',()=>{musicState.albumId=null;musicState.section='albums';drawMusicDrawer()});$('#musicNavFavorites')?.addEventListener('click',()=>{musicState.albumId=null;musicState.section='favorites';drawMusicDrawer()});$('#musicNavStats')?.addEventListener('click',()=>{musicState.albumId=null;musicState.section='stats';drawMusicDrawer()});$('#musicCloseSide')?.addEventListener('click',closeMusicDrawer);
}
function showMusicAlbumForm(){
  if(!can('roles'))return denied();musicState.albumId=null;
  const box=$('#musicDrawerContent');box.innerHTML=`<aside class="music-sidebar"><div class="music-brand">♫ GANG ARCHIVE</div><button class="music-side-item" id="musicFormBack">←　Albums</button></aside><main class="music-main"><div class="music-mainhead"><h1>Créer un album</h1><button id="musicFormClose">✕ Fermer</button></div><form class="music-form" id="musicAlbumForm"><label>Nom de l’album *</label><input id="maTitle" required maxlength="100" placeholder="Nom de l'album"><label>Description / artiste</label><textarea id="maDescription" placeholder="Quelques informations sur cet album…"></textarea><div class="music-file-row"><div><label>Image de couverture</label><button type="button" class="sec" id="maCoverPick">📚 Choisir une image</button><small id="maCoverName" style="display:block;color:#888">Aucune image sélectionnée.</small><small style="color:#888">Carrée, affichée dans la grille.</small></div><div><label>Illustration de l’album (facultatif)</label><button type="button" class="sec" id="maIllustrationPick">📚 Choisir une image</button><small id="maIllustrationName" style="display:block;color:#888">Aucune image sélectionnée.</small><small style="color:#888">Image large affichée dans la page de l’album.</small></div></div><label>Chansons (tu peux en sélectionner plusieurs)</label><input id="maTracks" type="file" accept="audio/*,.mp3,.ogg,.wav,.flac,.m4a,.opus" multiple><small style="color:#888">Tu peux aussi créer l’album sans chanson et les ajouter après.</small><div class="form-actions"><button class="primary" type="submit">Créer l’album</button><button type="button" id="maCancel">Annuler</button></div></form></main>`;
  let selectedCover='',selectedIllustration='';
  $('#maCoverPick').onclick=async()=>{const n=await chooseImageName();if(n){selectedCover=n;$('#maCoverName').textContent=n}};
  $('#maIllustrationPick').onclick=async()=>{const n=await chooseImageName();if(n){selectedIllustration=n;$('#maIllustrationName').textContent=n}};
  $('#musicFormBack').onclick=()=>drawMusicDrawer();$('#musicFormClose').onclick=closeMusicDrawer;$('#maCancel').onclick=()=>drawMusicDrawer();
  $('#musicAlbumForm').onsubmit=async e=>{e.preventDefault();const title=$('#maTitle').value.trim();if(!title)return;const btn=e.submitter;btn.disabled=true;btn.textContent='Enregistrement…';try{const audioFiles=[...$('#maTracks').files];let tracks=[];if(audioFiles.length){const names=await uploadFiles(audioFiles);tracks=names.filter(n=>(fileTypes[n]||guessType(n)).startsWith('audio')).map(n=>({id:'track_'+rid(),title:n.replace(/\.[^.]+$/,''),file:n}))}const album={id:'album_'+rid(),title,description:$('#maDescription').value.trim(),cover:selectedCover,illustration:selectedIllustration,tracks};db.settings.musicAlbums.push(album);save();musicState.albumId=album.id;drawMusicDrawer()}catch(err){console.error(err);alert('Erreur pendant la création : '+explainUploadError(err));btn.disabled=false;btn.textContent='Créer l’album'}};
}
async function createMusicAlbum(){showMusicAlbumForm()}
async function addMusicTracks(id){if(!can('roles'))return denied();const a=musicAlbum(id);if(!a)return;const fs=await pickFiles('audio/*',true);if(!fs.length)return;const names=await uploadFiles(fs);names.filter(n=>(fileTypes[n]||guessType(n)).startsWith('audio')).forEach(n=>a.tracks.push({id:'track_'+rid(),title:n.replace(/\.[^.]+$/,''),file:n}));save();drawMusicDrawer()}
async function editMusicAlbum(id){if(!can('roles'))return denied();const a=musicAlbum(id);if(!a)return;const title=prompt('Nom de l’album :',a.title);if(title===null)return;if(title.trim())a.title=title.trim();const desc=prompt('Description / artiste :',a.description||'');if(desc!==null)a.description=desc;if(confirm('Changer la couverture ?')){const n=await chooseImageName();if(n)a.cover=n}if(confirm('Ajouter / remplacer l’illustration ?')){const n=await chooseImageName();if(n)a.illustration=n}save();drawMusicDrawer()}
function openMusicDrawer(){if(!musicAllowed())return denied();$('#gangModule').hidden=true;gangModuleKind='';musicState.open=true;startMusicStatsRefresh();loadMusicStats().then(()=>{if(musicState.open)drawMusicDrawer()});renderMusicUI()}
function closeMusicDrawer(){musicState.open=false;musicState.albumId=null;stopMusicStatsRefresh();renderMusicUI()}
function playMusic(albumId,index){if(!musicAllowed())return denied();const a=musicAlbum(albumId),t=a?.tracks?.[index];if(!a||!t||!fileURLs[t.file])return alert('Le fichier audio est introuvable dans la bibliothèque du wiki.');musicState.albumId=albumId;musicState.trackIndex=index;musicState.started=true;const au=$('#musicAudio');au.src=fileURLs[t.file];au.volume=Number($('#mpVolume')?.value||.8);au.play().then(()=>{recordMusicPlay(albumId,t.id);renderMusicUI();drawMusicDrawer()}).catch(e=>{musicState.started=false;renderMusicUI();alert('Lecture impossible : '+e.message)});renderMusicUI()}
function nextMusic(step=1){const a=musicAlbum(musicState.albumId);if(!a||!a.tracks?.length)return;const i=musicState.trackIndex+step;if(i<0||i>=a.tracks.length){stopMusic();return}playMusic(a.id,i)}
function stopMusic(){musicState.started=false;const au=$('#musicAudio');au.pause();au.removeAttribute('src');au.load();$('#musicPlayer').hidden=true;$('#mpPlay').textContent='▶';musicState.albumId=null;musicState.trackIndex=0;renderMusicUI()}
// MODULES COMMUNAUTAIRES — Bibliothèque, Jeux et GangHub.
// Pour modifier l'affichage, voir les styles #gangModule / .gh-* ; pour les actions, les fonctions draw* ci-dessous.
// Modules documentaires, jeux isolés et vidéos GangHub
let gangModuleKind='';
const gmItems=k=>db.settings[k]||(db.settings[k]=[]);
const gmAllowed=k=>!!me()&&(can('roles')||!!db.settings[k]);
function renderGangDock(settings=(db&&db.settings)||{}){const pairs=[['libraryToggle','libraryPublic','dockLibraryImage','▤ Bibliothèque'],['ganghubToggle','ganghubPublic','dockGanghubImage','▶ GangHub']];for(const [id,key,imgKey,labelText] of pairs){const b=$('#'+id);if(b){b.hidden=!(me()&&(can('roles')||settings[key]));const im=b.querySelector('.dock-img'),u=settings[imgKey]&&fileURLs[settings[imgKey]];if(im){if(u)im.src=u;else im.removeAttribute('src')}const label=b.querySelector('.dock-label');if(label)label.textContent=labelText;}}const m=$('#musicToggle');if(m){const im=m.querySelector('.dock-img'),u=settings.dockMusicImage&&fileURLs[settings.dockMusicImage];if(im){if(u)im.src=u;else im.removeAttribute('src')}}}
function openGangModule(kind){if(!me())return denied();musicState.open=false;stopMusicStatsRefresh();$('#musicDrawer').hidden=true;renderMusicUI();const pub={library:'libraryPublic',games:'gamesPublic',ganghub:'ganghubPublic'}[kind];if(!can('roles')&&!db.settings[pub])return denied();gangModuleKind=kind;$('#musicDrawer').hidden=true;$('#gangModule').hidden=false;drawGangModule();}
function closeGangModule(){$('#gangModule').hidden=true;gangModuleKind='';}
function gmHeader(title){return `<div class="gm-head"><h1>${title}</h1><button id="gmClose">✕ Fermer</button></div>`;}
function drawGangModule(){
 const box=$('#gangModuleContent'),admin=can('roles');if(!box)return;
 let items=[],title='';
 if(gangModuleKind==='library'){items=gmItems('libraryItems');title='▤ Bibliothèque';}
 else if(gangModuleKind==='games'){items=[{id:'gang_rpg_builtin',title:'Le Casino des Royaumes',file:'jeu-python-integre',builtin:'gang-rpg'},...gmItems('gameItems')];title='▣ Jeux';}
 else {drawGangHub();return;}
 let html=gmHeader(title);
 if(admin&&gangModuleKind==='library')html+=`<p>Contenus administrés par l’équipe. Les fichiers sont stockés dans la bibliothèque du wiki.</p><div class="gm-toolbar"><input id="gmUpload" type="file" ${gangModuleKind==='library'?'accept=".pdf,.txt,.md,.html,.htm,.doc,.docx,.odt,.rtf"':'accept=".js,.html"'} multiple><button id="gmAdd">＋ Importer</button></div>`;
 if(gangModuleKind==='library')html+=`<div class="gm-grid">${items.map((x,i)=>`<button class="gm-card" data-open-doc="${i}">📖<br><b>${esc(x.title||x.file)}</b><br><small>${esc(x.file)}</small></button>`).join('')||'<p>Aucun document pour le moment.</p>'}</div>`;
 if(gangModuleKind==='games')html+=`<div class="gm-grid">${items.map((x,i)=>`<button class="gm-card" data-open-game="${i}">🕹️<br><b>${esc(x.title||x.file)}</b><br><small>${x.builtin?'Python · jeu intégré':esc(x.file)}</small></button>`).join('')||'<p>Aucun jeu importé.</p>'}</div><div id="gmGameStage"></div>`;
 box.innerHTML=html;$('#gmClose').onclick=closeGangModule;
 const up=$('#gmAdd');if(up)up.onclick=async()=>{const files=[...($('#gmUpload').files||[])];if(!files.length)return alert('Choisis au moins un fichier.');if(!can('upload'))return denied();const names=await uploadFiles(files);for(let n of names){const type=fileTypes[n]||guessType(n),item={id:rid(),file:n,title:n,type};if(gangModuleKind==='library')gmItems('libraryItems').push(item);else{if(!/\.(js|html?)$/i.test(n)){alert('Les jeux doivent être des fichiers .js ou .html');continue;}gmItems('gameItems').push(item);}}save();drawGangModule();};
 box.querySelectorAll('[data-open-doc]').forEach(b=>b.onclick=()=>openGangDoc(items[+b.dataset.openDoc]));
 box.querySelectorAll('[data-open-game]').forEach(b=>b.onclick=()=>openGangGame(items[+b.dataset.openGame]));
}
function ghStore(){const d=db.settings.ganghub||(db.settings.ganghub={});for(const k of ['hosts','videos','playlists','channels'])if(!Array.isArray(d[k]))d[k]=[];return d}
function ghCanManage(){return can('roles')||can('upload')}
function ghDriveId(raw){const v=String(raw||'').trim();if(/^[\w-]{15,}$/.test(v)&&!v.includes('/'))return v;const m=v.match(/\/file\/d\/([\w-]+)/)||v.match(/[?&]id=([\w-]+)/);return m?m[1]:''}
function ghPreview(v){const id=v.driveId||ghDriveId(v.url);return id?'https://drive.google.com/file/d/'+encodeURIComponent(id)+'/preview':''}
function ghSave(){db.settings.videoItems=ghStore().videos.filter(v=>v.legacyFile).map(v=>({id:v.id,file:v.legacyFile,title:v.title,type:'video/legacy'}));save()}
function ghHostLabel(id){return ghStore().hosts.find(h=>h.id===id)?.name||'GangHub'}
function ghImageSrc(fileKey,url){return fileKey&&fileURLs[fileKey]?fileURLs[fileKey]:(url||'')}
function ghCard(v){const g=ghStore(),c=g.channels.find(x=>x.id===v.channelId),thumb=ghImageSrc(v.thumbnailFile,v.thumbnail);return `<article class="gh-video-card"><button class="gh-card" data-gh-play="${esc(v.id)}"><div class="gh-thumb">${thumb?`<img src="${esc(thumb)}" alt="">`:'<span>▶</span>'}</div><div class="gh-info"><b>${esc(v.title||'Vidéo sans titre')}</b><small>${esc(c?.name||'GangHub')} · ${esc(v.category||'Autres')}</small><small class="gh-video-id">ID : <code>${esc(v.id)}</code></small>${g.showDescriptions&&v.description?`<p>${esc(v.description)}</p>`:''}</div></button>${ghCanManage()?`<div class="gh-video-actions"><button data-gh-editvideo="${esc(v.id)}">Modifier</button><button data-gh-delvideo="${esc(v.id)}">Supprimer</button></div>`:''}</article>`}
function drawGangHub(){
 const box=$('#gangModuleContent'),g=ghStore(),manage=ghCanManage();let tab=window.ghTab||'home',query=window.ghQuery||'',host=window.ghHost||'all',cat=window.ghCategory||'all';
 const videos=g.videos.filter(v=>(host==='all'||v.hostId===host)&&(cat==='all'||(v.category||'Autres')===cat)&&(!query||[v.title,v.description,v.category,ghHostLabel(v.hostId)].join(' ').toLowerCase().includes(query.toLowerCase())));
 let content='';
 if(tab==='home'){
  const ordered=[...videos].sort((a,b)=>g.homeLayout==='alphabetical'?(a.title||'').localeCompare(b.title||''):(b.createdAt||0)-(a.createdAt||0));
  content=`<div class="gh-toolbar"><input id="ghSearch" type="search" placeholder="Rechercher une vidéo…" value="${esc(query)}"><select id="ghHostFilter"><option value="all">Tous les hôtes</option>${g.hosts.map(h=>`<option value="${esc(h.id)}"${host===h.id?' selected':''}>${esc(h.name)}</option>`).join('')}</select><select id="ghCategory"><option value="all">Toutes les catégories</option>${[...new Set(g.videos.map(v=>v.category||'Autres'))].map(c=>`<option value="${esc(c)}"${cat===c?' selected':''}>${esc(c)}</option>`).join('')}</select>${manage?'<button id="ghAddVideo">＋ Ajouter une vidéo Drive</button>':''}</div><div class="gh-grid">${ordered.map(ghCard).join('')||'<p class="gh-empty">Aucune vidéo trouvée.</p>'}</div><div id="ghPlayer"></div>`;
 }else if(tab==='playlists'){
  content=`<div class="gh-toolbar"><h2>Playlists</h2>${manage?'<button id="ghNewPlaylist">＋ Créer une playlist</button>':''}</div>${g.playlists.map(p=>`<section class="gh-row"><button data-gh-openpl="${esc(p.id)}"><b>${esc(p.name)}</b><small>${esc(p.description||'')} · ${(p.videoIds||[]).length} vidéo(s)</small></button>${manage?`<button data-gh-editpl="${esc(p.id)}">Modifier</button><button data-gh-delpl="${esc(p.id)}">Supprimer</button>`:''}</section>`).join('')||'<p class="gh-empty">Aucune playlist pour le moment.</p>'}<div id="ghPlaylistView"></div>`;
 }else{
  content=`<div class="gh-toolbar"><h2>Chaînes</h2>${manage?'<button id="ghNewChannel">＋ Créer une chaîne</button>':''}</div><div class="gh-channels">${g.channels.map(c=>{const banner=ghImageSrc(c.bannerFile,c.banner),avatar=ghImageSrc(c.avatarFile,c.avatar);return `<button class="gh-channel" data-gh-channel="${esc(c.id)}">${banner?`<img class="gh-banner" src="${esc(banner)}" alt="">`:'<div class="gh-banner"></div>'}<span>${avatar?`<img class="gh-avatar" src="${esc(avatar)}" alt="">`:'<span class="gh-avatar">▶</span>'}<b>${esc(c.name)}</b><small>${esc(c.description||'')}</small></span></button>`}).join('')||'<p class="gh-empty">Aucune chaîne pour le moment.</p>'}</div><div id="ghChannelView"></div>`;
 }
 box.innerHTML=`<div class="gh-shell" style="--gh-primary:${esc(g.primary||'#e62117')};--gh-bg:${esc(g.background||'#0f0f0f')};--gh-text:${esc(g.text||'#f1f1f1')};--gh-button:${esc(g.button||'#272727')};--gh-card:${Math.max(150,Math.min(520,+g.cardWidth||260))}px;--gh-cols:${Math.max(1,Math.min(8,+g.columns||4))};--gh-thumb:${g.thumbStyle==='square'?'0':'12px'}">${gmHeader(esc(g.name||'GangHub'))}<nav class="gh-nav"><button data-gh-tab="home">Accueil</button><button data-gh-tab="playlists">Playlists</button><button data-gh-tab="channels">Chaînes</button></nav>${content}</div>`;
 $('#gmClose').onclick=closeGangModule;
 box.querySelectorAll('[data-gh-tab]').forEach(b=>b.onclick=()=>{window.ghTab=b.dataset.ghTab;drawGangHub()});
 box.querySelectorAll('[data-gh-play]').forEach(b=>b.onclick=()=>ghPlay(b.dataset.ghPlay));
 box.querySelectorAll('[data-gh-editvideo]').forEach(b=>b.onclick=()=>ghVideoForm(b.dataset.ghEditvideo));
 box.querySelectorAll('[data-gh-delvideo]').forEach(b=>b.onclick=()=>{if(!confirm('Supprimer cette vidéo du catalogue ?'))return;g.videos=g.videos.filter(v=>v.id!==b.dataset.ghDelvideo);g.playlists.forEach(p=>p.videoIds=(p.videoIds||[]).filter(id=>id!==b.dataset.ghDelvideo));ghSave();drawGangHub()});
 const q=$('#ghSearch');if(q)q.oninput=()=>{window.ghQuery=q.value;const f=$('#ghHostFilter').value,c=$('#ghCategory').value;window.ghHost=f;window.ghCategory=c;const pos=q.selectionStart;drawGangHub();$('#ghSearch').focus();$('#ghSearch').setSelectionRange(pos,pos)};
 const hf=$('#ghHostFilter');if(hf)hf.onchange=()=>{window.ghHost=hf.value;drawGangHub()};const cf=$('#ghCategory');if(cf)cf.onchange=()=>{window.ghCategory=cf.value;drawGangHub()};
 const add=$('#ghAddVideo');if(add)add.onclick=()=>ghVideoForm();
 const np=$('#ghNewPlaylist');if(np)np.onclick=()=>ghPlaylistForm();
 const nc=$('#ghNewChannel');if(nc)nc.onclick=()=>ghChannelForm();
 box.querySelectorAll('[data-gh-openpl]').forEach(b=>b.onclick=()=>ghShowPlaylist(b.dataset.ghOpenpl));
 box.querySelectorAll('[data-gh-editpl]').forEach(b=>b.onclick=()=>ghPlaylistForm(b.dataset.ghEditpl));
 box.querySelectorAll('[data-gh-delpl]').forEach(b=>b.onclick=()=>{if(!confirm('Supprimer cette playlist ?'))return;g.playlists=g.playlists.filter(p=>p.id!==b.dataset.ghDelpl);ghSave();drawGangHub()});
 box.querySelectorAll('[data-gh-channel]').forEach(b=>b.onclick=()=>ghShowChannel(b.dataset.ghChannel));
}
function ghPlay(id){const v=ghStore().videos.find(x=>x.id===id)||ghStore().videos.find(x=>(x.title||'').trim().toLowerCase()===String(id).trim().toLowerCase());if(!v)return;const stage=$('#ghPlayer');if(!stage)return;const url=ghPreview(v);if(url)stage.innerHTML=`<div class="gh-player"><div class="gh-player-head"><b>${esc(v.title)}</b><small class="gh-video-id">ID : <code>${esc(v.id)}</code></small><button id="ghPlayerClose">Fermer le lecteur</button></div><iframe src="${esc(url)}" allow="autoplay; fullscreen" allowfullscreen title="${esc(v.title)}"></iframe><p>Si la lecture est refusée, vérifie les autorisations de partage du fichier dans Google Drive. GangHub ne contourne pas les restrictions d’accès.</p></div>`;else if(v.legacyFile&&fileURLs[v.legacyFile])stage.innerHTML=`<div class="gh-player"><div class="gh-player-head"><b>${esc(v.title)}</b><small class="gh-video-id">ID : <code>${esc(v.id)}</code></small><button id="ghPlayerClose">Fermer</button></div><video controls playsinline src="${esc(fileURLs[v.legacyFile])}"></video></div>`;else stage.innerHTML='<p class="gh-empty">Lien vidéo invalide ou fichier inaccessible. Vérifie le lien Google Drive et ses permissions de partage.</p>';const close=$('#ghPlayerClose');if(close)close.onclick=()=>stage.innerHTML='';stage.scrollIntoView({behavior:'smooth',block:'start'})}
async function ghVideoForm(videoId){if(!ghCanManage())return denied();const g=ghStore(),existing=g.videos.find(v=>v.id===videoId),v=existing||{id:'ghvideo_'+rid(),title:'',description:'',url:'',category:'Autres',thumbnail:'',hostId:'',channelId:''};const title=prompt('Titre de la vidéo :',v.title);if(title===null||!title.trim())return;const url=prompt('Lien Google Drive (format /file/d/ID/view ou lien classique) :',v.url||'');if(url===null)return;const id=ghDriveId(url);if(!id)return alert('Impossible de trouver un identifiant Google Drive dans ce lien.');v.title=title.trim();v.url=url;v.driveId=id;v.description=prompt('Description :',v.description||'')??v.description;v.category=prompt('Catégorie :',v.category||'Autres')??v.category;if(confirm('Choisir une miniature dans la bibliothèque ?')){const chosen=await chooseImageName();if(chosen)v.thumbnailFile=chosen;}v.hostId=prompt('ID de l’hôte (facultatif) :\n'+g.hosts.map(h=>h.id+' — '+h.name).join('\n'),v.hostId||'')??v.hostId;v.channelId=prompt('ID de la chaîne (facultatif) :\n'+g.channels.map(c=>c.id+' — '+c.name).join('\n'),v.channelId||'')??v.channelId;if(!existing){v.createdAt=Date.now();g.videos.unshift(v)}ghSave();drawGangHub()}
function ghPlaylistForm(id){if(!ghCanManage())return denied();const g=ghStore(),p=g.playlists.find(x=>x.id===id)||{id:'ghpl_'+rid(),name:'',description:'',videoIds:[]};const name=prompt('Nom de la playlist :',p.name);if(name===null||!name.trim())return;const description=prompt('Description :',p.description||'')??p.description;const nums=prompt('Numéros des vidéos à inclure (séparés par des virgules) :\n'+g.videos.map((v,i)=>(i+1)+'. '+v.title).join('\n'),(p.videoIds||[]).map(x=>g.videos.findIndex(v=>v.id===x)+1).filter(x=>x>0).join(','));if(nums===null)return;p.name=name.trim();p.description=description||'';p.videoIds=nums.split(',').map(x=>g.videos[Number(x.trim())-1]?.id).filter(Boolean);if(!g.playlists.some(x=>x.id===p.id))g.playlists.push(p);ghSave();drawGangHub()}
function ghShowPlaylist(id){const p=ghStore().playlists.find(x=>x.id===id);if(!p)return;const el=$('#ghPlaylistView');el.innerHTML=`<section class="gh-detail"><h2>${esc(p.name)}</h2><p>${esc(p.description||'')}</p><div id="ghPlayer"></div>${(p.videoIds||[]).map((vid,i)=>{const v=ghStore().videos.find(x=>x.id===vid);return v?`<div class="gh-row"><button data-gh-plplay="${esc(vid)}">${i+1}. ${esc(v.title)}</button>${ghCanManage()?`<button data-gh-up="${i}">↑</button><button data-gh-down="${i}">↓</button><button data-gh-rm="${i}">Retirer</button>`:''}</div>`:''}).join('')}</section>`;el.querySelectorAll('[data-gh-plplay]').forEach(b=>b.onclick=()=>ghPlay(b.dataset.ghPlplay));el.querySelectorAll('[data-gh-up],[data-gh-down],[data-gh-rm]').forEach(b=>b.onclick=()=>{if(!ghCanManage())return denied();const i=Number(b.dataset.ghUp??b.dataset.ghDown??b.dataset.ghRm);if(b.dataset.ghRm!==undefined)p.videoIds.splice(i,1);else{const j=i+(b.dataset.ghUp!==undefined?-1:1);if(j<0||j>=p.videoIds.length)return;[p.videoIds[i],p.videoIds[j]]=[p.videoIds[j],p.videoIds[i]];}ghSave();ghShowPlaylist(id)})}
async function ghChannelForm(id){if(!ghCanManage())return denied();const g=ghStore(),c=g.channels.find(x=>x.id===id)||{id:'ghch_'+rid(),name:'',description:'',avatar:'',banner:'',hostId:''};const name=prompt('Nom de la chaîne :',c.name);if(name===null||!name.trim())return;c.name=name.trim();c.description=prompt('Description :',c.description||'')??c.description;if(confirm('Choisir la photo de chaîne dans la bibliothèque ?')){const chosen=await chooseImageName();if(chosen)c.avatarFile=chosen;}if(confirm('Choisir la bannière de chaîne dans la bibliothèque ?')){const chosen=await chooseImageName();if(chosen)c.bannerFile=chosen;}c.hostId=prompt('ID de l’hôte associé (facultatif) :',c.hostId||'')??c.hostId;if(!g.channels.some(x=>x.id===c.id))g.channels.push(c);ghSave();drawGangHub()}
function ghShowChannel(id){const c=ghStore().channels.find(x=>x.id===id);if(!c)return;const vids=ghStore().videos.filter(v=>v.channelId===id);const el=$('#ghChannelView');el.innerHTML=`<section class="gh-detail"><div id="ghPlayer"></div><div class="gh-channel-banner">${ghImageSrc(c.bannerFile,c.banner)?`<img src="${esc(ghImageSrc(c.bannerFile,c.banner))}" alt="">`:''}</div><h2>${esc(c.name)}</h2><p>${esc(c.description||'')}</p>${ghCanManage()?`<button id="ghEditChannel">Modifier la chaîne</button><button id="ghDeleteChannel">Supprimer la chaîne</button>`:''}<div class="gh-grid">${vids.map(ghCard).join('')||'<p>Aucune vidéo dans cette chaîne.</p>'}</div></section>`;el.querySelectorAll('[data-gh-play]').forEach(b=>b.onclick=()=>ghPlay(b.dataset.ghPlay));el.querySelectorAll('[data-gh-editvideo]').forEach(b=>b.onclick=()=>ghVideoForm(b.dataset.ghEditvideo));el.querySelectorAll('[data-gh-delvideo]').forEach(b=>b.onclick=()=>{if(!confirm('Supprimer cette vidéo ?'))return;ghStore().videos=ghStore().videos.filter(v=>v.id!==b.dataset.ghDelvideo);ghSave();ghShowChannel(id)});const edit=$('#ghEditChannel');if(edit)edit.onclick=()=>ghChannelForm(id);const del=$('#ghDeleteChannel');if(del)del.onclick=()=>{if(!confirm('Supprimer cette chaîne ? Les vidéos seront conservées sans chaîne.'))return;ghStore().channels=ghStore().channels.filter(x=>x.id!==id);ghStore().videos.forEach(v=>{if(v.channelId===id)v.channelId=''});ghSave();drawGangHub()}}
async function openGangDoc(item){if(!item)return;const box=$('#gangModuleContent'),url=fileURLs[item.file];if(!url)return alert('Fichier introuvable.');const ext=item.file.split('.').pop().toLowerCase();let body='';if(ext==='pdf')body=`<iframe class="gm-reader" src="${esc(url)}#toolbar=1"></iframe><p>Le lecteur PDF du navigateur gère l’affichage et la sélection. Les réglages typographiques ci-dessous s’appliquent aux documents texte/HTML, pas au rendu interne du PDF.</p>`;else if(['txt','md','html','htm'].includes(ext)){let text='';try{const r=await fetch(url);text=await r.text();}catch(e){return alert('Impossible de charger le document : '+e.message)}if(ext==='html'||ext==='htm')body=`<iframe class="gm-reader" sandbox="" src="${esc(url)}"></iframe><p>Pour les documents HTML, l’aperçu est isolé.</p>`;else body=`<div class="gm-toolbar"><label>Police <select id="gmFont"><option>Arial</option><option>Georgia</option><option>Verdana</option><option>Courier New</option></select></label><label>Taille <input id="gmSize" type="number" min="10" max="48" value="18" style="width:75px"></label><label>Couleur <input id="gmColor" type="color" value="#222222"></label><button id="gmApply">Appliquer à la sélection</button></div><article id="gmDocText" class="gm-text" contenteditable="true" spellcheck="false"></article><p>Tu peux sélectionner un passage puis modifier uniquement ce passage. Les changements sont temporaires à cette session et ne modifient pas le fichier original.</p>`;}
 else body=`<p>Ce format ne peut pas être affiché directement dans la liseuse du navigateur. Tu peux l’ouvrir ou le télécharger depuis le lien ci-dessous.</p><a href="${esc(url)}" target="_blank" rel="noopener">Ouvrir / télécharger ${esc(item.file)}</a>`;
 box.innerHTML=gmHeader('📖 '+esc(item.title||item.file))+`<div class="gm-toolbar"><button id="gmBack">← Bibliothèque</button></div>${body}`;$('#gmClose').onclick=closeGangModule;$('#gmBack').onclick=drawGangModule;const doc=$('#gmDocText');if(doc){doc.textContent=text;$('#gmApply').onclick=()=>{const sel=getSelection();if(!sel||!sel.rangeCount||!doc.contains(sel.anchorNode))return alert('Sélectionne d’abord un passage du texte.');const range=sel.getRangeAt(0),span=document.createElement('span');span.style.fontFamily=$('#gmFont').value;span.style.fontSize=Math.max(10,Math.min(48,+$('#gmSize').value||18))+'px';span.style.color=$('#gmColor').value;try{range.surroundContents(span)}catch(e){document.execCommand('styleWithCSS',false,true);document.execCommand('foreColor',false,$('#gmColor').value);document.execCommand('fontName',false,$('#gmFont').value);document.execCommand('fontSize',false,'4')}};}}
let activeRpgFrame=null;
function ensureGangRpgBadges(){
 const defs=[
  ['gang_rpg_spin','🎲','Premier pari','game_first_spin'],
  ['gang_rpg_win','🍀','Premier coup gagnant','game_first_win'],
  ['gang_rpg_quest','🗺️','Aventurier','game_quest'],
  ['gang_rpg_level3','⚔️','Héros niveau 3','game_level3'],
  ['gang_rpg_wealth','💰','Trésorier royal','game_wealth'],
  ['gang_rpg_chests','🧰','Chasseur de trésors','game_chests']
 ];
 db.settings.profileBadges=Array.isArray(db.settings.profileBadges)?db.settings.profileBadges:[];
 let changed=false;
 for(const [id,icon,name,condition] of defs)if(!db.settings.profileBadges.some(b=>b.id===id)){
  db.settings.profileBadges.push({id,name,icon,color:'#c69b42',showName:true,mode:'auto',condition,value:'1',description:'Débloqué dans Le Casino des Royaumes'});changed=true;
 }
 if(changed)save();
}
function acceptGangRpgState(data){
 if(!data||data.type!=='gang-rpg-state'||!activeRpgFrame||data.sourceTag!=='gang-archive-rpg')return;
 const u=me();if(!u||!u.p)return;
 const raw=data.state||{};const prev=u.p.arcadeRpg||{};
 const num=(k,def=0,max=10000000)=>Math.max(0,Math.min(max,Math.floor(Number(raw[k])||def)));
 u.p.arcadeRpg={
  coins:num('coins'),level:Math.max(1,Math.min(100,num('level',1))),xp:num('xp'),
  wins:Math.max(num('wins'),Number(prev.wins)||0),spins:Math.max(num('spins'),Number(prev.spins)||0),
  dice_rolls:Math.max(num('dice_rolls'),Number(prev.dice_rolls)||0),chests:Math.max(num('chests'),Number(prev.chests)||0),
  quests:Math.max(num('quests'),Number(prev.quests)||0),total_earned:Math.max(num('total_earned'),Number(prev.total_earned)||0),
  best_roll:Math.max(num('best_roll'),Number(prev.best_roll)||0)
 };
 ensureGangRpgBadges();refreshAutoBadges(u);save();
}
window.addEventListener('message',e=>{
  if(activeRpgFrame&&e.source===activeRpgFrame.contentWindow&&e.data?.type==='gang-rpg-state')acceptGangRpgState(e.data);
  const frame=[...document.querySelectorAll('iframe[data-gang-game]')].find(f=>f.contentWindow===e.source);
  if(!frame||e.origin!==new URL(frame.src,location.href).origin||e.data?.type!=='gang-archive-badge')return;
  const gameId=String(frame.dataset.gangGame||''),reported=String(e.data.achievement||'').trim();
  if(!gameId||String(e.data.gameId||'')!==gameId||!/^[a-zA-Z0-9_-]{1,64}$/.test(reported))return;
  const user=me();if(!user?.p)return;
  user.p.externalGameBadges=user.p.externalGameBadges||[];
  const key=gameId+':'+reported;if(!user.p.externalGameBadges.includes(key)){user.p.externalGameBadges.push(key);refreshAutoBadges(user);save();}
});
function gangRpgDocument(){return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Le Casino des Royaumes</title>
<style>
*{box-sizing:border-box}body{margin:0;background:radial-gradient(circle at top,#35254f,#11121b 60%);color:#f5edda;font:15px system-ui,Arial;padding:18px}.wrap{max-width:1050px;margin:auto}.hero{padding:22px;border:1px solid #80633b;border-radius:16px;background:linear-gradient(120deg,#30213d,#171923);box-shadow:0 12px 35px #0006}.eyebrow{color:#e6c27a;letter-spacing:2px;font-size:11px;font-weight:800}.hero h1{font: bold clamp(26px,5vw,42px) Georgia,serif;margin:5px 0}.muted{color:#bcb4c8}.stats{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:14px 0}.stat,.panel{background:#1b1b29;border:1px solid #494054;border-radius:12px;padding:13px}.stat b{display:block;font-size:22px;color:#f1ce83}.tabs{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0}.tabs button,.action{border:1px solid #8e7045;background:#3a2a3e;color:#ffe8b0;border-radius:9px;padding:10px 14px;cursor:pointer;font-weight:700}.tabs button.active,.action.primary{background:#9a6a2d;color:#fff}.grid{display:grid;grid-template-columns:1.2fr .8fr;gap:12px}.panel h2{margin:0 0 8px;font: bold 23px Georgia,serif;color:#f1ce83}.big{font-size:38px;text-align:center;padding:18px}.row{display:flex;gap:9px;align-items:center;flex-wrap:wrap;margin:10px 0}.row input{width:100px;padding:9px;background:#11121b;border:1px solid #61536a;border-radius:8px;color:white}.result{min-height:54px;padding:12px;background:#10111a;border-radius:9px;margin:10px 0;color:#e9d8b5}.symbols{font-size:40px;text-align:center;letter-spacing:9px;padding:12px}.action:disabled{opacity:.4;cursor:not-allowed}.log{max-height:160px;overflow:auto;font-size:13px;color:#c7bfd0}.badge{display:inline-block;border:1px solid #9a7a48;border-radius:30px;padding:5px 9px;margin:4px;color:#f4d899}.footer{margin-top:14px;font-size:12px;color:#a9a0b4;text-align:center}.quest{padding:10px;border:1px solid #51445a;border-radius:9px;margin:8px 0}.hidden{display:none!important}@media(max-width:700px){.stats{grid-template-columns:repeat(2,1fr)}.grid{grid-template-columns:1fr}body{padding:10px}}
</style></head><body><div class="wrap">
<header class="hero"><div class="eyebrow">GANG ARCHIVE • AVENTURE PYTHON</div><h1>♛ Le Casino des Royaumes</h1><p class="muted">Explore les tavernes, défie la chance et deviens une légende. Les pièces sont fictives et n'ont aucune valeur réelle.</p></header>
<section class="stats"><div class="stat">🪙 Pièces<b id="coins">100</b></div><div class="stat">⭐ Niveau<b id="level">1</b></div><div class="stat">✨ Expérience<b id="xp">0</b></div><div class="stat">🏆 Victoires<b id="wins">0</b></div></section>
<nav class="tabs"><button class="active" data-tab="dice">🎲 Dés</button><button data-tab="slots">🎰 Machine</button><button data-tab="chest">🧰 Coffres</button><button data-tab="quest">🗺️ Quêtes</button></nav>
<div class="grid"><main>
<section class="panel" id="tab-dice"><h2>La table des dés</h2><p class="muted">Choisis une mise en pièces fictives. Fais 5 ou 6 pour gagner le double de ta mise.</p><div class="big" id="diceFace">⚄</div><div class="row"><label>Mise <input id="diceBet" type="number" min="5" max="50" step="5" value="10"></label><button class="action primary" id="roll">Lancer les dés</button></div><div class="result" id="diceResult">La table t'attend…</div></section>
<section class="panel hidden" id="tab-slots"><h2>La machine du dragon</h2><p class="muted">Aligne les symboles pour gagner des pièces fictives : trois identiques rapportent 8 fois la mise, deux identiques 2 fois.</p><div class="symbols" id="reels">🐉 • 💎 • 👑</div><div class="row"><label>Mise <input id="slotBet" type="number" min="5" max="50" step="5" value="10"></label><button class="action primary" id="spin">Lancer</button></div><div class="result" id="slotResult">La machine est au repos.</div></section>
<section class="panel hidden" id="tab-chest"><h2>Le coffre du destin</h2><p class="muted">Dépense 20 pièces fictives pour ouvrir un coffre. Les récompenses restent dans le jeu.</p><div class="big" id="chestFace">🧰</div><button class="action primary" id="openChest">Ouvrir un coffre · 20 🪙</button><div class="result" id="chestResult">Un coffre mystérieux t'attend.</div></section>
<section class="panel hidden" id="tab-quest"><h2>Quêtes du royaume</h2><div class="quest"><b>🛡️ Escorte du marchand</b><p class="muted">Une mission sans mise : gagne 25 pièces et 30 XP.</p><button class="action primary" id="quest1">Accepter la quête</button></div><div class="quest"><b>🐲 Le dragon des ruines</b><p class="muted">Une mission difficile : gagne 60 pièces et 75 XP.</p><button class="action" id="quest2">Combattre le dragon</button></div><div class="result" id="questResult">Choisis une aventure.</div></section>
</main><aside class="panel"><h2>📜 Journal</h2><div class="log" id="log">Bienvenue, aventurier !</div><h2 style="margin-top:18px">🏅 Exploits</h2><div id="achievements"><span class="badge">Explorateur</span></div><p class="muted" style="font-size:12px">Les badges Gang Archive se débloquent automatiquement selon tes exploits.</p></aside></div>
<div class="footer">Jeu de hasard fictif • Aucun argent réel • Aucun achat ou retrait • Python exécuté dans le navigateur grâce à Pyodide.</div></div>
<script>
const PY_CODE=String.raw\`import json, random
state={'coins':100,'level':1,'xp':0,'wins':0,'spins':0,'dice_rolls':0,'chests':0,'quests':0,'total_earned':0,'best_roll':0}
def load_state(raw):
 global state
 try:
  incoming=json.loads(raw)
  for k in state:
   if k in incoming: state[k]=max(0,int(incoming[k]))
  state['level']=max(1,state['level'])
 except Exception: pass
 return json.dumps(state)
def add_xp(amount):
 state['xp']+=amount
 while state['xp']>=state['level']*100 and state['level']<100:
  state['xp']-=state['level']*100; state['level']+=1
 return state['level']
def gain(amount):
 amount=max(0,int(amount)); state['coins']=min(10000000,state['coins']+amount); state['total_earned']+=amount
 return amount
def act(action, bet=10):
 msg=''; reward=0
 if action in ('dice','slots'):
  bet=max(5,min(50,int(bet)))
  if state['coins']<bet: return json.dumps({'state':state,'message':'Tu ne possèdes pas assez de pièces. Termine une quête pour en gagner.'})
  state['coins']-=bet
  if action=='dice':
   state['dice_rolls']+=1; roll=random.randint(1,6); state['best_roll']=max(state['best_roll'],roll)
   if roll>=5: reward=bet*2; gain(reward); state['wins']+=1; add_xp(12); msg=f'🎉 Tu as obtenu {roll} ! Gain net : {bet} pièces.'
   else: add_xp(3); msg=f'Le dé affiche {roll}. Tu perds {bet} pièces, mais tu gagnes 3 XP.'
  else:
   state['spins']+=1; symbols=['🐉','💎','👑','🍀','⚔️']; a=[random.choice(symbols) for _ in range(3)]
   if a[0]==a[1]==a[2]: reward=bet*8; state['wins']+=1; add_xp(25); gain(reward); msg=f'Jackpot ! Trois symboles identiques : +{reward} pièces.'
   elif len(set(a))==2: reward=bet*2; state['wins']+=1; add_xp(10); gain(reward); msg=f'Belle combinaison ! Deux symboles identiques : +{reward} pièces.'
   else: add_xp(2); msg=f'Pas de combinaison cette fois. Tu gagnes 2 XP.'
  return json.dumps({'state':state,'message':msg,'roll':roll if action=='dice' else None,'symbols':a if action=='slots' else None})
 if action=='chest':
  cost=20
  if state['coins']<cost:return json.dumps({'state':state,'message':'Il te manque des pièces. Les quêtes sont gratuites !'})
  state['coins']-=cost;state['chests']+=1; prize=random.choice([0,5,10,20,35,60]);gain(prize);add_xp(8)
  msg=f'Le coffre contient {prize} pièces et 8 XP.' if prize else 'Le coffre était vide… Tu gagnes tout de même 8 XP.'
 if action in ('quest1','quest2'):
  if action=='quest1': reward=25; xp=30;msg='Mission réussie ! Le marchand est sain et sauf.'
  else: reward=60; xp=75;msg='Le dragon est vaincu ! Le royaume te remercie.'
  gain(reward);add_xp(xp);state['quests']+=1;state['wins']+=1
 if action not in ('dice','slots','chest','quest1','quest2'):msg='Action inconnue.'
 return json.dumps({'state':state,'message':msg,'reward':reward})\`;
let py=null,ready=false,pendingState=null,history=[];
function sendState(s){parent.postMessage({type:'gang-rpg-state',sourceTag:'gang-archive-rpg',state:s},'*')}
function log(t){const el=document.getElementById('log');history.unshift(t);el.innerHTML=history.slice(0,8).map(x=>'<div>• '+x+'</div>').join('')}
function draw(s){document.getElementById('coins').textContent=s.coins;document.getElementById('level').textContent=s.level;document.getElementById('xp').textContent=s.xp;document.getElementById('wins').textContent=s.wins;const a=[];if(s.spins>0)a.push('🎰 Premier pari');if(s.wins>0)a.push('🍀 Première victoire');if(s.quests>0)a.push('🗺️ Aventurier');if(s.level>=3)a.push('⚔️ Héros niveau 3');if(s.total_earned>=1000)a.push('💰 Trésorier royal');if(s.chests>=10)a.push('🧰 Chasseur de trésors');document.getElementById('achievements').innerHTML=a.length?a.map(x=>'<span class="badge">'+x+'</span>').join(''):'<span class="muted">Aucun exploit pour le moment.</span>'}
async function action(a,bet=10){if(!ready)return;const raw=await py.globals.get('act')(a,bet);const out=JSON.parse(raw);draw(out.state);log(out.message);if(a==='dice'){document.getElementById('diceFace').textContent=out.roll?'⚀⚁⚂⚃⚄⚅'[out.roll-1]:'⚄';document.getElementById('diceResult').textContent=out.message}if(a==='slots'){document.getElementById('reels').textContent=(out.symbols||[]).join('　');document.getElementById('slotResult').textContent=out.message}if(a==='chest'){document.getElementById('chestFace').textContent='📦';document.getElementById('chestResult').textContent=out.message}if(a.startsWith('quest'))document.getElementById('questResult').textContent=out.message;sendState(out.state)}
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>{document.querySelectorAll('[data-tab]').forEach(x=>x.classList.toggle('active',x===b));['dice','slots','chest','quest'].forEach(x=>document.getElementById('tab-'+x).classList.toggle('hidden',x!==b.dataset.tab))});
document.getElementById('roll').onclick=()=>action('dice',document.getElementById('diceBet').value);document.getElementById('spin').onclick=()=>action('slots',document.getElementById('slotBet').value);document.getElementById('openChest').onclick=()=>action('chest');document.getElementById('quest1').onclick=()=>action('quest1');document.getElementById('quest2').onclick=()=>action('quest2');
window.addEventListener('message',async e=>{if(e.data?.type==='gang-rpg-init'){pendingState=e.data.state||null;if(ready){const raw=await py.globals.get('load_state')(JSON.stringify(pendingState||{}));draw(JSON.parse(raw))}}});
async function boot(){try{const cdn=document.createElement('script');cdn.src='https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js';cdn.onload=async()=>{try{py=await loadPyodide();await py.runPythonAsync(PY_CODE);ready=true;if(pendingState){const raw=await py.globals.get('load_state')(JSON.stringify(pendingState));draw(JSON.parse(raw))}else{const raw=await py.globals.get('load_state')('{}');draw(JSON.parse(raw))}document.querySelectorAll('button').forEach(b=>b.disabled=false);log('Le moteur Python est prêt. Bonne aventure !')}catch(err){document.getElementById('log').textContent='Erreur du moteur Python : '+err.message}};cdn.onerror=()=>{document.getElementById('log').textContent='Impossible de charger Pyodide. Vérifie ta connexion internet.'};document.querySelectorAll('button').forEach(b=>b.disabled=true);document.head.appendChild(cdn)}catch(err){document.getElementById('log').textContent=err.message}}
boot();
<\/script></body></html>`}
async function openGangGame(item){if(item?.builtin==='gang-rpg'){ensureGangRpgBadges();const stage=$('#gmGameStage');stage.innerHTML=`<div class="gm-toolbar"><b>♛ Le Casino des Royaumes · RPG Python</b><button id="gmGameBack">Fermer le jeu</button></div><iframe class="gm-game" sandbox="allow-scripts" title="Le Casino des Royaumes"></iframe>`;activeRpgFrame=stage.querySelector('iframe');activeRpgFrame.addEventListener('load',()=>{const state=me()?.p?.arcadeRpg||{coins:100,level:1,xp:0,wins:0,spins:0,dice_rolls:0,chests:0,quests:0,total_earned:0,best_roll:0};activeRpgFrame.contentWindow.postMessage({type:'gang-rpg-init',state},'*')},{once:true});activeRpgFrame.srcdoc=gangRpgDocument();$('#gmGameBack').onclick=()=>{activeRpgFrame=null;stage.innerHTML=''};return;}if(!item||!fileURLs[item.file])return alert('Fichier de jeu introuvable.');let code='';try{const r=await fetch(fileURLs[item.file]);code=await r.text()}catch(e){return alert('Chargement impossible : '+e.message)}let src;if(item.file.toLowerCase().endsWith('.html'))src=code;else src='<!doctype html><meta charset="utf-8"><style>body{background:#171719;color:white;font:16px Arial}</style><div id="game"></div><script>'+code.replace(/<\/script/gi,'<\\/script')+'<\/script>';const stage=$('#gmGameStage');stage.innerHTML=`<div class="gm-toolbar"><b>${esc(item.title||item.file)}</b><button id="gmGameBack">Fermer le jeu</button></div><iframe class="gm-game" sandbox="allow-scripts" title="Jeu importé"></iframe>`;stage.querySelector('iframe').srcdoc=src;$('#gmGameBack').onclick=()=>stage.innerHTML='';}
function openGangVideo(item){if(!item||!fileURLs[item.file])return alert('Vidéo introuvable.');const stage=$('#gmVideoStage');stage.innerHTML=`<div class="gm-toolbar"><b>${esc(item.title||item.file)}</b><button id="gmVideoBack">Fermer</button></div><video controls playsinline style="width:100%;max-height:72vh;background:#000;border-radius:8px" src="${esc(fileURLs[item.file])}"></video>`;$('#gmVideoBack').onclick=()=>stage.innerHTML='';}

function initMusicPlayer(){
  $('#musicToggle').onclick=()=>musicState.open?closeMusicDrawer():openMusicDrawer();$('#libraryToggle').onclick=()=>openGangModule('library');$('#ganghubToggle').onclick=()=>openGangModule('ganghub');
  $('#mpPlay').onclick=()=>{const a=$('#musicAudio');if(!a.src)return;if(a.paused)a.play();else a.pause()};
  $('#mpPrev').onclick=()=>nextMusic(-1);$('#mpNext').onclick=()=>nextMusic(1);$('#mpStop').onclick=stopMusic;
  $('#mpVolume').oninput=e=>$('#musicAudio').volume=+e.target.value;
  $('#mpSeek').oninput=e=>{const a=$('#musicAudio');if(Number.isFinite(a.duration))a.currentTime=(+e.target.value/1000)*a.duration};
  const a=$('#musicAudio');a.addEventListener('play',()=>{ $('#musicPlayer').hidden=false;$('#mpPlay').textContent='Ⅱ';renderMusicUI()});a.addEventListener('pause',()=>{$('#mpPlay').textContent='▶';if(a.currentTime===0)$('#musicPlayer').hidden=true});a.addEventListener('ended',()=>nextMusic(1));
  a.addEventListener('timeupdate',()=>{if(!Number.isFinite(a.duration))return;$('#mpSeek').value=Math.round(a.currentTime/a.duration*1000);$('#mpCurrent').textContent=musicTime(a.currentTime);$('#mpDuration').textContent=musicTime(a.duration)});
  a.addEventListener('loadedmetadata',()=>{$('#mpDuration').textContent=musicTime(a.duration);$('#mpSeek').value=0});
  renderMusicUI();
}


/* Badges automatiques : les badges manuels restent attribués par un administrateur. */
function badgeProgress(u,b){
  const p=u.p||{},cond=b.condition||'contributions',val=Number(b.value)||1;
  const contributions=Object.values(db.pages).reduce((n,x)=>n+(x.history||[]).filter(h=>h.user===u.pseudo).length,0);
  if(cond==='contributions')return contributions>=val;
  if(cond==='pages')return Object.values(db.pages).filter(x=>(x.history||[]).some(h=>h.user===u.pseudo)).length>=val;
  if(cond==='account_days')return (Date.now()-(u.created||Date.now()))/86400000>=val;
  if(cond==='profile_bio')return (p.bio||'').trim().length>=val;
  if(cond==='tags')return (p.tags||'').split(',').filter(x=>x.trim()).length>=val;
  if(cond==='role')return u.role===String(b.value);
  if(cond==='external_game')return (p.externalGameBadges||[]).includes(String(b.gameId||'')+':'+String(b.achievement||''));
  const game=p.arcadeRpg||{};
  if(cond==='game_first_spin')return (game.spins||0)>=1;
  if(cond==='game_first_win')return (game.wins||0)>=1;
  if(cond==='game_quest')return (game.quests||0)>=1;
  if(cond==='game_level3')return (game.level||1)>=3;
  if(cond==='game_wealth')return (game.total_earned||0)>=1000;
  if(cond==='game_chests')return (game.chests||0)>=10;
  return false;
}
function refreshAutoBadges(u){if(!u||!u.p)return;u.p.badgesOwned=u.p.badgesOwned||[];let changed=false;for(const b of db.settings.profileBadges||[]){if(b.mode==='auto'&&badgeProgress(u,b)&&!u.p.badgesOwned.includes(b.id)){u.p.badgesOwned.push(b.id);changed=true}}if(changed)save()}

/* ---------- Profils ---------- */
/* Page d’un profil : #/user/<id> (affichage) ou #/user/<id>/edit (modification) */
function profilePage(arg){
  const [id,mode]=arg.split('/'),u=db.auth.users[id];
  if(!u)return setMain('<h1 class="title">Profil introuvable</h1>');
  const P=u.p,r=roleOf(u),mine=id===uid,canEdit=mine||can('roles');refreshAutoBadges(u);
  if(mode==='edit')return canEdit?profileEdit(u):denied();
  const lines=t=>(t||'').split('\n').map(l=>l.trim()).filter(Boolean),col=P.col;
  const contrib=Object.values(db.pages).reduce((n,p)=>n+p.history.filter(h=>h.user===u.pseudo).length,0);
  const rows=lines(P.fields).map(l=>{const [k,...v]=l.split('|');return `<tr><th>${esc(k)}</th><td>${esc(v.join('|'))}</td></tr>`}).join('');
  const links=lines(P.links).map(l=>{const [k,...v]=l.split('|'),url=v.join('|').trim();return /^https?:\/\//i.test(url)?`<a class="ext" target="_blank" rel="noopener" href="${esc(url)}">${esc(k)}</a>`:''}).filter(Boolean).join(' · ');
  const owned=(P.badgesOwned||[]),defs=db.settings.profileBadges||[];
  const badgeHtml=defs.filter(b=>owned.includes(b.id)&&(P.badgesShow||[]).includes(b.id)).map(b=>`<span class="pbadge${b.image?' image-only':''}" title="${esc(b.description||b.name)}" style="--badge:${esc(b.color||'#3366cc')}">${b.image&&fileURLs[b.image]?`<img src="${esc(fileURLs[b.image])}" alt="">`:esc(b.icon||'🏅')} ${b.showName===false?'':esc(b.name)}</span>`).join(' ');
  const tags=(P.tags||'').split(',').map(x=>x.trim()).filter(Boolean).map(t=>`<span class="chip">${esc(t)}</span>`).join('');
  setMain(`<div class="pcard profile-card-${esc(P.profileCardStyle||'default')}" style="${col&&P.bg?`background:${esc(P.bg)};`:''}${col&&P.txt?`color:${esc(P.txt)};`:''}${P.profileBgImg?`background-image:linear-gradient(color-mix(in srgb, ${esc(P.profileBgTint||'#ffffff')} ${Math.max(0,Math.min(100,Number(P.profileBgOpacity??55)))}%, transparent),color-mix(in srgb, ${esc(P.profileBgTint||'#ffffff')} ${Math.max(0,Math.min(100,Number(P.profileBgOpacity??55)))}%, transparent)),url('${esc(P.profileBgImg)}');background-size:cover;background-position:center;`:''}font-family:${fontFamily(P.font)};--profile-banner-height:${Math.max(90,Math.min(360,Number(P.bannerHeight)||160))}px;--profile-banner-overlay:${Math.max(0,Math.min(1,Number(P.bannerOverlay??.62)))};--banner-x:${Math.max(0,Math.min(100,Number(P.bannerPosX??50)))}%;--banner-y:${Math.max(0,Math.min(100,Number(P.bannerPosY??50)))}%;--profile-banner-radius:${Math.max(0,Math.min(40,Number(P.bannerRadius)||0))}px;--profile-avatar-size:${Math.max(64,Math.min(180,Number(P.avatarSize)||112))}px;--profile-avatar-border:${esc(P.avatarBorder||'#ffffff')};--profile-avatar-border-width:${Math.max(0,Math.min(12,Number(P.avatarBorderWidth??4)))}px;--profile-avatar-shadow:${P.avatarShadow==='none'?'none':P.avatarShadow==='glow'?'0 0 18px var(--c)':'0 3px 14px #0004'}">
   <div class="pban fxb-${esc(P.fxb||'none')}" style="background-color:${col&&P.banner?esc(P.banner):'var(--c)'}${P.bannerImg?`;background-image:url('${esc(P.bannerImg)}')`:''}"></div>
   <div class="pbody"><div class="phead fxa-${esc(P.fxa||'none')} shape-${esc(P.avShape||'circle')}"><span class="avfx${P.fxa&&P.fxa!=='none'?' fx-active':''}">${av(u,Number(P.avatarSize)||112)}</span><div class="pidentity"><h1 style="margin:0;font-size:${Math.max(18,Math.min(48,Number(P.nameSize)||26))}px;text-align:${esc(P.nameAlign||'left')}"><span class="fxt-${esc(P.fxt||'none')}">${esc(P.mood||'')} ${esc(u.pseudo)}</span></h1><span class="badge" style="background:${esc(r.color)}">${esc(r.name)}</span> ${esc(P.status||'')} ${badgeHtml?`<div class="pbadges">${badgeHtml}</div>`:''}</div></div>
   <p>${!mine&&can('msg')&&(P.dm!==false||can('roles'))?'<button id="pm">💬 Envoyer un message</button> ':''}${canEdit?`<a class="btn" href="#/user/${id}/edit">✏ Modifier le profil</a>`:''}</p>
   ${P.bio?`<h2>À propos</h2>${parse(P.bio).html}`:''}${rows?`<table class="wt">${rows}</table>`:''}${tags?`<p>${tags}</p>`:''}${links?`<p>${links}</p>`:''}
   ${P.stats!==false?`<p class="muted">Membre depuis le ${fmt(u.created)} · Dernière connexion : ${fmt(u.last)} · ${contrib} modification${contrib>1?'s':''} de pages</p>`:''}</div></div>`);
  const pm=$('#pm');if(pm)pm.onclick=()=>startDM(id);
}
/* Formulaire de personnalisation du profil (photo, bannière, bio, infos, couleurs, police, confidentialité, mot de passe) */
function profileEdit(u){
  u=db.auth.users[u.id];const P=u.p,mine=u.id===uid;
  const I=(k,l)=>`<div class="row"><label>${l}</label><input type="text" data-p="${k}" value="${esc(P[k]||'')}"></div>`;
  const T=(k,l)=>`<div class="row"><label>${l}</label><textarea class="sm" data-p="${k}">${esc(P[k]||'')}</textarea></div>`;
  const S=(k,l,o)=>`<div class="row"><label>${l}</label><select data-p="${k}">${Object.entries(o).map(([v,t])=>`<option value="${v}"${(P[k]||'none')===v?' selected':''}>${t}</option>`).join('')}</select></div>`;
  const C=(k,l)=>`<div class="row"><label>${l}</label><input type="color" data-p="${k}" value="${esc(P[k]||'#3366cc')}"></div>`;
  setMain(`<h1 class="title">Modifier le profil de ${esc(u.pseudo)}</h1>
  <fieldset><legend>Images</legend><p>${av(u,72)} <button class="sec" id="pa">Changer la photo</button> <button class="sec" id="pr">Photo par défaut</button></p>
   <p><button class="sec" id="pb">Choisir une bannière</button> <button class="sec" id="pbr">Retirer la bannière</button></p>
   <p><button class="sec" id="pbg">Choisir un fond de profil</button> <button class="sec" id="pbgr">Retirer le fond</button></p></fieldset>
  <fieldset><legend>Présentation</legend>${I('mood','Humeur (un emoji)')}${I('status','Statut')}${T('bio','À propos de moi (syntaxe du wiki acceptée)')}${I('tags','Centres d’intérêt (séparés par des virgules)')}${T('fields','Infos perso (une par ligne : Titre|Valeur)')}${T('links','Liens (une par ligne : Nom|https://…)')}</fieldset>
  <fieldset><legend>Style du profil</legend><label><input type="checkbox" data-p="col"${P.col?' checked':''}> Utiliser mes couleurs</label>
   <div class="grid2">${C('banner','Couleur de la bannière')}${C('bg','Fond du profil')}${C('txt','Couleur du texte')}<div class="row"><label>Opacité de la couleur par-dessus le fond</label><input type="range" min="0" max="100" step="1" data-p="profileBgOpacity" value="${esc(P.profileBgOpacity??55)}"><output>${esc(P.profileBgOpacity??55)}%</output></div><div class="row"><label>Couleur de la superposition</label><input type="color" data-p="profileBgTint" value="${esc(P.profileBgTint||'#ffffff')}"></div>
   <div class="row"><label>Police</label><select data-p="font">${Object.entries(FONTS).map(([k,v])=>`<option value="${k}"${P.font===k?' selected':''}>${k}</option>`).join('')}${(db.settings.customFonts||[]).map(f=>`<option value="${esc(f.id)}"${P.font===f.id?' selected':''}>${esc(f.name)} (importée)</option>`).join('')}</select></div></div></fieldset>
  <fieldset><legend>Effets et cadrage</legend><div class="grid2">${S('fxb','Effet de bannière',{none:'Aucun',gradient:'Reflets lumineux',aurora:'Aurore',stars:'Étoiles',sparkles:'Poussière d’étoiles',wave:'Vague lumineuse',sunset:'Dégradé coucher de soleil',scanlines:'Lignes rétro',glitch:'Glitch'})}${S('fxa','Effet de photo de profil',{none:'Aucun',glow:'Halo lumineux',float:'Flottement doux',rainbow:'Anneau arc-en-ciel',pulse:'Pulsation',orbit:'Cadre arc-en-ciel',tilt:'Ombre flottante'})}${S('fxt','Effet du pseudo',{none:'Aucun',rainbow:'Arc-en-ciel',neon:'Néon'})}${S('avShape','Forme de la photo',{circle:'Cercle',rounded:'Carré arrondi',square:'Carré'})}<div class="row"><label>Hauteur de bannière (px)</label><input type="number" min="90" max="360" data-p="bannerHeight" value="${esc(P.bannerHeight||160)}"></div><div class="row"><label>Intensité de l’effet de bannière</label><input type="range" min="0" max="1" step=".05" data-p="bannerOverlay" value="${esc(P.bannerOverlay??.62)}"></div>
   ${S('profileCardStyle','Style de la carte',{default:'Classique',minimal:'Minimaliste',glass:'Verre dépoli',neon:'Néon',retro:'Fenêtre rétro',gradient:'Dégradé doux'})}
   ${C('avatarBorder','Couleur du contour de la photo')}
   <div class="row"><label>Épaisseur du contour avatar (px)</label><input type="number" min="0" max="12" data-p="avatarBorderWidth" value="${esc(P.avatarBorderWidth??4)}"></div>
   <div class="row"><label>Taille de la photo de profil (px)</label><input type="number" min="64" max="180" data-p="avatarSize" value="${esc(P.avatarSize||112)}"></div>
   ${S('avatarShadow','Ombre de la photo',{soft:'Douce',glow:'Halo lumineux',none:'Aucune'})}
   <div class="row"><label>Taille du pseudo (px)</label><input type="number" min="18" max="48" data-p="nameSize" value="${esc(P.nameSize||26)}"></div>
   ${S('nameAlign','Alignement du pseudo',{left:'Gauche',center:'Centré',right:'Droite'})}
   <div class="row"><label>Position horizontale de la bannière (%)</label><input type="range" min="0" max="100" data-p="bannerPosX" value="${esc(P.bannerPosX??50)}"></div>
   <div class="row"><label>Position verticale de la bannière (%)</label><input type="range" min="0" max="100" data-p="bannerPosY" value="${esc(P.bannerPosY??50)}"></div>
   <div class="row"><label>Arrondi de la bannière (px)</label><input type="number" min="0" max="40" data-p="bannerRadius" value="${esc(P.bannerRadius||0)}"></div>
  </div></fieldset>
  <fieldset><legend>Badges à afficher</legend><p class="muted">Coche les badges que tu possèdes et que tu souhaites afficher sur ton profil.</p><div id="profileBadgeChoices"></div></fieldset>
  <fieldset><legend>Confidentialité</legend><label><input type="checkbox" data-p="dm"${P.dm!==false?' checked':''}> Autoriser les messages privés</label><br><label><input type="checkbox" data-p="stats"${P.stats!==false?' checked':''}> Afficher mes statistiques (date d’inscription, connexion, modifications)</label></fieldset>
  ${mine?`<fieldset><legend>Mot de passe</legend><div class="row"><label>Nouveau mot de passe (vide = inchangé, 6 caractères minimum)</label><input type="password" id="pn"></div></fieldset>`:''}
  <button id="ps" class="big">Enregistrer</button> <a class="btn sec" href="#/user/${u.id}">Annuler</a>`);
  const ownedBadges=P.badgesOwned||[];P.badgesShow=P.badgesShow||[];
  const bd=$('#profileBadgeChoices');const drawBadgeChoices=()=>{const choices=(db.settings.profileBadges||[]).filter(b=>ownedBadges.includes(b.id));bd.innerHTML=choices.length?choices.map(b=>`<label style="display:inline-flex;gap:.35rem;align-items:center;margin:.3rem .8rem .3rem 0"><input type="checkbox" data-bshow="${esc(b.id)}"${P.badgesShow.includes(b.id)?' checked':''}> ${b.image&&fileURLs[b.image]?`<img src="${esc(fileURLs[b.image])}" style="width:24px;height:24px;object-fit:contain;vertical-align:middle">`:esc(b.icon||'🏅')} ${esc(b.name)}</label>`).join(''):'<span class="muted">Aucun badge débloqué pour le moment.</span>';bd.querySelectorAll('[data-bshow]').forEach(c=>c.onchange=()=>{P.badgesShow=c.checked?[...new Set([...P.badgesShow,c.dataset.bshow])]:P.badgesShow.filter(x=>x!==c.dataset.bshow)})};drawBadgeChoices();
  const grab=()=>document.querySelectorAll('#main [data-p]').forEach(e=>{db.auth.users[u.id].p[e.dataset.p]=e.type==='checkbox'?e.checked:e.value});   // copie les champs dans le profil
  const img=async(key,max,sq)=>{const n=await chooseImageName();if(!n)return;grab();try{const f=await imageNameAsFile(n),d=await smallImg(f,max,sq);if(key==='avatar')u.avatar=d;else P.bannerImg=d;save();profileEdit(u)}catch(e){alert('Image illisible : '+e.message)}};
  $('#pa').onclick=()=>img('avatar',192,true);$('#pb').onclick=()=>img('banner',1600,false);
  $('#pbg').onclick=async()=>{const n=await chooseImageName();if(!n)return;grab();try{const f=await imageNameAsFile(n);P.profileBgImg=await smallImg(f,1600,false);save();profileEdit(u)}catch(e){alert('Image illisible : '+e.message)}};
  $('#pr').onclick=()=>{grab();u.avatar='';save();profileEdit(u)};$('#pbr').onclick=()=>{grab();P.bannerImg='';save();profileEdit(u)};$('#pbgr').onclick=()=>{grab();P.profileBgImg='';save();profileEdit(u)};
  $('#ps').onclick=async()=>{
    grab();u=db.auth.users[u.id];const n=mine?$('#pn').value:'';
    if(n){if(n.length<6)return alert('Mot de passe : 6 caractères minimum.');const r=await sb.auth.updateUser({password:n});if(r.error)return alert(r.error.message)}
    save();chrome();go('#/user/'+u.id);
  };
}

/* ---------- Rôles et membres (admin) ---------- */
function rolesPage(){
  const A=db.auth,admins=()=>Object.values(A.users).filter(x=>roleOf(x).admin).length;
  const ro=(sel)=>Object.values(A.roles).map(r=>`<option value="${r.id}"${r.id===sel?' selected':''}>${esc(r.name)}</option>`).join('');
  setMain(`<h1 class="title">Rôles et membres</h1>
  <fieldset><legend>Inscriptions</legend><label><input type="checkbox" id="ro"${A.open?' checked':''}> Autoriser la création de nouveaux comptes</label>
   <div class="row"><label>Rôle donné aux nouveaux comptes</label><select id="rd">${ro(A.defRole)}</select></div></fieldset>
  <h2>Rôles</h2>${Object.values(A.roles).map(r=>`<fieldset data-r="${r.id}"><legend>${esc(r.name)}</legend>
   <input type="text" data-f="name" value="${esc(r.name)}" style="width:200px"${r.admin?' disabled':''}> <input type="color" data-f="color" value="${esc(r.color)}">
   <div class="grid2">${Object.entries(PERMS).map(([k,l])=>`<label><input type="checkbox" data-pm="${k}"${r.admin||r.perms[k]?' checked':''}${r.admin?' disabled':''}> ${l}</label>`).join('')}</div>
   ${r.admin?'<p class="muted">Rôle administrateur : toutes les permissions, non modifiable.</p>':'<button class="dng" data-del>Supprimer ce rôle</button>'}</fieldset>`).join('')}
  <p><button class="sec" id="nr">＋ Nouveau rôle</button> <button id="sr">Enregistrer les rôles</button></p>
  <h2>Membres</h2><table class="list">${Object.values(A.users).map(u=>`<tr data-u="${u.id}"><td>${av(u,28)} <a href="#/user/${u.id}">${esc(u.pseudo)}</a></td>
   <td><select data-ur>${ro(u.role)}</select></td><td><details><summary>Badges</summary>${(db.settings.profileBadges||[]).filter(b=>b.mode==='manual').map(b=>`<label style="display:block;font-weight:400"><input type="checkbox" data-ugbadge="${esc(b.id)}"${(u.p.badgesOwned||[]).includes(b.id)?' checked':''}> ${b.image&&fileURLs[b.image]?`<img src="${esc(fileURLs[b.image])}" style="width:24px;height:24px;object-fit:contain;vertical-align:middle">`:esc(b.icon||'🏅')} ${esc(b.name)}</label>`).join('')||'<small class="muted">Aucun badge manuel</small>'}</details></td><td><a href="#" data-rm class="red">supprimer</a></td></tr>`).join('')}</table>`);
  const grab=()=>{   // lit le formulaire et met à jour les rôles
    document.querySelectorAll('fieldset[data-r]').forEach(f=>{const r=A.roles[f.dataset.r];r.color=f.querySelector('[data-f=color]').value;
      if(!r.admin){r.name=f.querySelector('[data-f=name]').value.trim()||r.name;r.perms={};f.querySelectorAll('[data-pm]').forEach(c=>{if(c.checked)r.perms[c.dataset.pm]=true})}});
    A.open=$('#ro').checked;A.defRole=$('#rd').value;
  };
  $('#sr').onclick=()=>{grab();save();chrome();rolesPage();alert('Rôles enregistrés !')};
  $('#nr').onclick=()=>{grab();const id=rid();A.roles[id]={id,name:'Nouveau rôle',color:'#2e9e5b',perms:{msg:true,groups:true}};save();rolesPage()};
  document.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>{
    const id=b.closest('fieldset').dataset.r;if(id===A.defRole)return alert('C’est le rôle donné aux nouveaux comptes : choisis-en un autre d’abord.');
    if(!confirm('Supprimer ce rôle ? Ses membres passeront au rôle par défaut.'))return;
    grab();Object.values(A.users).forEach(u=>{if(u.role===id)u.role=A.defRole});delete A.roles[id];save();chrome();rolesPage()});
  document.querySelectorAll('[data-ur]').forEach(s=>s.onchange=()=>{
    const u=A.users[s.closest('tr').dataset.u],old=u.role;u.role=s.value;
    if(!admins()){u.role=old;s.value=old;return alert('Il doit rester au moins un administrateur.')}
    save();chrome()});
  document.querySelectorAll('[data-ugbadge]').forEach(c=>c.onchange=()=>{const u=A.users[c.closest('tr').dataset.u],id=c.dataset.ugbadge;u.p.badgesOwned=u.p.badgesOwned||[];u.p.badgesShow=u.p.badgesShow||[];u.p.badgesOwned=c.checked?[...new Set([...u.p.badgesOwned,id])]:u.p.badgesOwned.filter(x=>x!==id);if(!c.checked)u.p.badgesShow=u.p.badgesShow.filter(x=>x!==id);save()});
  document.querySelectorAll('[data-rm]').forEach(a=>a.onclick=e=>{e.preventDefault();const u=A.users[a.closest('tr').dataset.u];
    if(u.id===uid)return alert('Tu ne peux pas supprimer ton propre compte ici.');
    if(roleOf(u).admin&&admins()<2)return alert('Il doit rester au moins un administrateur.');
    if(!confirm('Supprimer le compte de '+u.pseudo+' ?'))return;
    delete A.users[u.id];Object.values(A.convs).forEach(c=>{c.members=c.members.filter(x=>x!==u.id);if(c.type==='dm'||!c.members.length)delete A.convs[c.id]});save();chrome();rolesPage()});
}

/* ---------- Messages privés et groupes ---------- */
/* Une conversation = {id, type:'dm'|'group', name, members:[ids], creator, msgs:[{id,from,ts,text}], read:{id:dernier_vu}} */
const lastTs=c=>c.msgs.length?c.msgs[c.msgs.length-1].ts:c.created;
const myConvs=()=>Object.values(db.auth.convs).filter(c=>c.members.includes(uid)).sort((a,b)=>lastTs(b)-lastTs(a));
const isUnread=c=>c.msgs.some(m=>m.from!==uid&&m.ts>(c.read[uid]||0));
const convName=c=>{if(c.type==='group')return c.name;const o=db.auth.users[c.members.find(x=>x!==uid)];return o?o.pseudo:'(supprimé)'};
/* Ouvre (ou crée) la conversation privée avec un membre */
async function startDM(id){
  await reloadDB();const A=db.auth;
  let c=Object.values(A.convs).find(c=>c.type==='dm'&&c.members.includes(uid)&&c.members.includes(id));
  if(!c){const k=rid();c=A.convs[k]={id:k,type:'dm',name:'',members:[uid,id],creator:uid,created:Date.now(),msgs:[],read:{}};save()}
  go('#/messages/'+c.id);
}
/* Fenêtre de création / gestion d’un groupe (nom + cases à cocher des membres) */
function groupModal(c){
  const ov=modalBox(`<h3 style="margin-top:0">${c?'Gérer le groupe':'Nouveau groupe'}</h3><div class="row"><label>Nom du groupe</label><input type="text" id="gn" value="${esc(c?c.name:'')}"></div>
   <div class="row"><label>Membres</label>${Object.values(db.auth.users).filter(u=>u.id!==uid).map(u=>`<label style="font-weight:400;display:flex;gap:.4rem;align-items:center"><input type="checkbox" value="${u.id}"${c&&c.members.includes(u.id)?' checked':''}> ${av(u,22)} ${esc(u.pseudo)}</label>`).join('')||'<p class="muted">Aucun autre membre.</p>'}</div>
   <button id="gok">Enregistrer</button> <button class="sec" id="gno">Annuler</button>${c?' <button class="dng" id="gdel">Supprimer le groupe</button>':''}`);
  ov.querySelector('#gno').onclick=()=>ov.remove();
  ov.querySelector('#gok').onclick=async()=>{
    const n=ov.querySelector('#gn').value.trim(),ids=[...ov.querySelectorAll('input[type=checkbox]:checked')].map(x=>x.value);
    if(!n)return alert('Donne un nom au groupe.');if(!ids.length)return alert('Choisis au moins un membre.');
    await reloadDB();let g=c&&db.auth.convs[c.id];
    if(!g){const k=rid();g=db.auth.convs[k]={id:k,type:'group',creator:uid,created:Date.now(),msgs:[],read:{}}}
    g.name=n;g.members=[uid,...ids];save();ov.remove();go('#/messages/'+g.id);
  };
  const d=ov.querySelector('#gdel');if(d)d.onclick=async()=>{if(!confirm('Supprimer ce groupe et ses messages ?'))return;await reloadDB();delete db.auth.convs[c.id];save();ov.remove();go('#/messages')};
}
/* Page de messagerie : liste des conversations à gauche, discussion à droite */
function messagesPage(cid){
  if(!can('msg'))return denied();
  let cur=cid||'',first=true;
  setMain(`<h1 class="title">Messages</h1><div class="chat"><div class="clist"><button id="nd">＋ Message</button> ${can('groups')?'<button class="sec" id="ng">＋ Groupe</button>':''}<div id="cl"></div></div>
   <div class="cview"><div id="ct"></div><div id="cm"></div><form id="cf" hidden><button type="button" class="sec" id="ep">😊</button><input type="text" id="mt" placeholder="Écrire un message…" autocomplete="off"><button>Envoyer</button></form></div></div>`);
  const draw=()=>{
    const A=db.auth,c=A.convs[cur];
    $('#cl').innerHTML=myConvs().map(x=>`<a href="#/messages/${x.id}" class="${x.id===cur?'on':''}" style="${isUnread(x)?'font-weight:700':''}">${x.type==='group'?'👥':'💬'} ${esc(convName(x))}</a>`).join('')||'<p class="muted">Aucune conversation.</p>';
    if(!c||!c.members.includes(uid)){$('#ct').innerHTML='<p class="muted">Choisis une conversation ou crées-en une.</p>';$('#cm').innerHTML='';$('#cf').hidden=true;return}
    $('#ct').innerHTML=`<h3 style="margin:0 0 .4rem">${esc(convName(c))} ${c.type==='group'?`<span class="muted">(${c.members.length} membres)</span> ${c.creator===uid||can('roles')?'<button class="sec" id="gm">Gérer</button>':''} <button class="sec" id="gl">Quitter</button>`:''}</h3>`;
    const box=$('#cm'),atEnd=box.scrollTop+box.clientHeight>=box.scrollHeight-30;
    box.innerHTML=c.msgs.map(m=>{const u=A.users[m.from]||{pseudo:'(supprimé)'};return `<div class="msg">${av(u,32)}<div><b>${esc(u.pseudo)}</b> <span class="muted">${fmt(m.ts)}</span>${m.from===uid||can('roles')?` <a href="#" data-dm="${m.id}">×</a>`:''}<p>${emo(esc(m.text).replace(/\n/g,'<br>'))}</p></div></div>`}).join('')||'<p class="muted">Aucun message pour l’instant.</p>';
    if(atEnd||first)box.scrollTop=box.scrollHeight;first=false;$('#cf').hidden=false;
    if(isUnread(c)){c.read[uid]=Date.now();save();chrome()}   // marque comme lu
  };
  msgRedraw=draw;draw();
  $('#cf').onsubmit=async e=>{   // envoi d’un message
    e.preventDefault();const t=$('#mt').value.trim();if(!t)return;
    await reloadDB();const c=db.auth.convs[cur];if(!c||!c.members.includes(uid))return;
    c.msgs.push({id:rid(),from:uid,ts:Date.now(),text:t.slice(0,2000)});c.read[uid]=Date.now();save();$('#mt').value='';draw();
  };
  $('#cm').onclick=async e=>{   // suppression d’un message
    const a=e.target.closest('[data-dm]');if(!a)return;e.preventDefault();
    await reloadDB();const c=db.auth.convs[cur];c.msgs=c.msgs.filter(m=>m.id!==a.dataset.dm);save();draw()};
  $('#ct').onclick=async e=>{
    if(e.target.id==='gm')groupModal(db.auth.convs[cur]);
    if(e.target.id==='gl'&&confirm('Quitter ce groupe ?')){await reloadDB();const c=db.auth.convs[cur];c.members=c.members.filter(x=>x!==uid);if(!c.members.length)delete db.auth.convs[cur];save();go('#/messages')}};
  $('#nd').onclick=()=>{   // choix du membre à contacter
    const ov=modalBox('<h3 style="margin-top:0">Écrire à…</h3>'+Object.values(db.auth.users).filter(u=>u.id!==uid&&(u.p.dm!==false||can('roles'))).map(u=>`<a class="mem" href="#" data-u="${u.id}">${av(u,32)} ${esc(u.pseudo)}</a>`).join(''));
    ov.querySelectorAll('[data-u]').forEach(a=>a.onclick=e=>{e.preventDefault();ov.remove();startDM(a.dataset.u)});
  };
  if($('#ng'))$('#ng').onclick=()=>groupModal(null);
  $('#ep').onclick=()=>{   // sélecteur d'émojis (classiques + personnalisés)
    let pn=$('#epan');if(pn){pn.remove();return}
    pn=document.createElement('div');pn.id='epan';pn.className='epan';
    pn.innerHTML=STD.map(x=>`<span data-e="${x}">${x}</span>`).join('')+Object.keys(db.emojis).map(n=>`<img class="emo" data-e=":${n}:" src="${esc(db.emojis[n].data)}" title=":${n}:">`).join('');
    pn.onclick=e=>{const t=e.target.dataset.e;if(!t)return;const i=$('#mt');i.setRangeText(t,i.selectionStart,i.selectionEnd,'end');i.focus()};
    $('#cf').before(pn)};
}

/* ---------- Utilitaires ---------- */
// Normalise un titre de page (majuscule, espaces)
const norm=t=>{t=String(t).replace(/_/g,' ').trim().replace(/\s+/g,' ');return t?t[0].toUpperCase()+t.slice(1):t};
const slug=t=>encodeURIComponent(t.replace(/ /g,'_'));
const fmt=ts=>new Date(ts).toLocaleString('fr-FR');
const home=()=>norm(db.settings.home||'Accueil')||'Accueil';

/* ---------- Modèles ---------- */
let stash=[],pageBg=null,ctxView=false;
const hold=h=>{stash.push(h);return '\u0001'+(stash.length-1)+'\u0002'};
// Découpe les arguments d'un modèle {{Nom|a|b=c}} sans casser les liens/modèles imbriqués
function splitArgs(s){
  const parts=[];let cur='',d=0,b=0;
  for(let i=0;i<s.length;i++){const c=s[i],n=s[i+1];
    if(c==='{'&&n==='{'){d++;cur+='{{';i++;continue}
    if(c==='}'&&n==='}'){d--;cur+='}}';i++;continue}
    if(c==='['&&n==='['){b++;cur+='[[';i++;continue}
    if(c===']'&&n===']'){b--;cur+=']]';i++;continue}
    if(c==='|'&&d===0&&b===0){parts.push(cur);cur='';continue}
    cur+=c}
  parts.push(cur);return parts;
}
function imgName(v){v=(v||'').trim();const m=v.match(/\[\[(?:Fichier|File|Image):([^\]|]+)/i);return m?m[1].trim():v}
// Remplace chaque {{modèle}} du texte par son résultat
function expand(text,depth){
  if(depth>6)return text;
  let out='',i=0;
  while(i<text.length){
    if(text[i]==='{'&&text[i+1]==='{'&&text[i+2]!=='{'){
      let d=0,j=i;
      while(j<text.length){
        if(text[j]==='{'&&text[j+1]==='{'){d++;j+=2}
        else if(text[j]==='}'&&text[j+1]==='}'){d--;j+=2;if(d===0)break}
        else j++;
      }
      if(d!==0){out+=text.slice(i);break}
      out+=callTemplate(text.slice(i+2,j-2),depth);
      i=j;
    }else{out+=text[i];i++}
  }
  return out;
}
// Exécute un modèle : Bandeau, Infobox, Note, Cadre, Masquer, YouTube, Fond, Flottant ou modèle personnalisé
function callTemplate(inner,depth){
  const parts=splitArgs(inner);
  const name=norm(parts[0].replace(/^\s*(?:Modèle|Template):/i,''));
  const pos=[],named={},order=[];
  parts.slice(1).forEach(p=>{
    const m=p.match(/^\s*([^=\[\]{}\n]+?)\s*=([\s\S]*)$/);
    if(m){const v=expand(m[2],depth+1).trim();named[m[1].trim().toLowerCase()]=v;order.push([m[1].trim(),v])}
    else pos.push(expand(p,depth+1).trim());
  });
  const g=(...ks)=>{for(const k of ks)if(named[k]!==undefined&&named[k]!=='')return named[k];return''};
  const ln=name.toLowerCase();
  if(ln==='bandeau'){
    const fond=esc(g('couleur')||'#ffd23f'),bord=esc(g('bordure')||'#c9a000'),ct=g('couleur-texte');
    const img=imgName(g('image')),sub=g('sous-texte','soustexte');
    const bgName=imgName(g('fond-image','image-fond','background'));
    const bgUrl=bgName&&fileURLs[bgName]?fileURLs[bgName]:'';
    const fxMap={neon:'fx-neon',retro:'fx-retro',gradient:'fx-gradient',scanlines:'fx-scanlines',glass:'fx-glass',pulse:'fx-pulse'};
    const txMap={neon:'bandeau-text-neon',retro:'bandeau-text-retro',gradient:'bandeau-text-gradient',glitch:'bandeau-text-glitch'};
    const fx=fxMap[(g('effet')||'').toLowerCase()]||'',tx=txMap[(g('effet-texte','effet-typo')||'').toLowerCase()]||'';
    const requestedFont=g('police','font'),imported=(db.settings.customFonts||[]).find(f=>f.id===requestedFont);
    const allowed=['Arial','Georgia','Verdana','Courier New','Tahoma','Trebuchet MS','Impact','Comic Sans MS','Consolas'];
    const font=imported?fontFamily(imported.id,db.settings.customFonts):(allowed.includes(requestedFont)?requestedFont:'');
    // Opacité du voile coloré sur l'image de fond (0 = invisible, 100 = opaque).
    // Le paramètre |opacite| du modèle Bandeau permet de régler cette valeur.
    const rawOpacity=g('opacite');
    const overlayOpacity=Math.max(0,Math.min(100,rawOpacity===''?40:Number(rawOpacity)));
    const overlayColor=fond.length===7?`rgba(${parseInt(fond.slice(1,3),16)},${parseInt(fond.slice(3,5),16)},${parseInt(fond.slice(5,7),16)},${overlayOpacity/100})`:`rgba(255,210,63,${overlayOpacity/100})`;
    // L'image reste sur le bandeau ; un calque distinct applique la couleur avec une vraie alpha RGBA.
    const bgStyle=bgUrl?`background-image:url("${esc(bgUrl)}");`:`background-color:${fond};`;
    return hold(`<div class="bandeau ${fx}" style="${bgStyle}border-color:${bord};color:${esc(ct||'#222')};${ct?'text-shadow:1px 1px 2px rgba(0,0,0,.7);':''}${font?`font-family:${esc(font)};`:''}">${bgUrl?`<span class="bandeau-overlay" style="background:${overlayColor};"></span>`:''}${img?`<div class="bi">${fileTag(img,'80px')}</div>`:''}<div class="bt ${tx}"><b>${inline(g('texte')||pos[0]||'')}</b>${sub?`<span>${inline(sub)}</span>`:''}</div></div>`);
  }
  if(ln==='fond'){
    if(ctxView)pageBg={image:g('image')?imgName(g('image')):undefined,couleur:g('couleur')||undefined,mode:g('mode')||undefined,assombrir:g('assombrir'),transparence:g('transparence')};
    return '';
  }
  if(ln==='flottant'||ln==='colonne'){
    let side='droite',cont=g('contenu');const words=/^(droite|gauche|centre|right|left|center)$/i;
    pos.forEach(p=>{if(words.test(p))side=p;else if(!cont)cont=p});
    side=(g('côté','cote')||side).toLowerCase();const w=parseInt(g('largeur'))||260;
    const st=/gauche|left/.test(side)?'float:left;clear:left;margin:.3rem 1.2rem 1rem 0;':/centre|center/.test(side)?'margin:.6rem auto;':'float:right;clear:right;margin:.3rem 0 1rem 1.2rem;';
    return hold(`<div class="flot" style="${st}width:${w}px">${inline(cont||'').replace(/\n/g,'<br>')}</div>`);
  }
  if(ln==='note')return hold(`<div class="note">${inline(pos[0]||g('texte'))}</div>`);
  if(ln==='cadre')return hold(`<div class="cadre" style="background:${esc(g('couleur')||'#e8f0fe')};border-color:${esc(g('bordure')||'#3366cc')};color:#222">${inline(pos[0]||g('texte'))}</div>`);
  if(ln==='masquer')return hold(`<details class="mask"><summary>${inline(g('titre')||'Afficher')}</summary>${inline(pos[0]||g('texte'))}</details>`);
  if(ln==='style'||ln==='texte'){
    const requestedFont=g('police','font');
    const allowed=['Arial','Georgia','Verdana','Courier New','Tahoma','Trebuchet MS','Impact','Comic Sans MS','Consolas'];
    const imported=(db.settings.customFonts||[]).find(f=>f.id===requestedFont);
    const font=imported?fontFamily(imported.id,db.settings.customFonts):(allowed.includes(requestedFont)?requestedFont:'inherit');
    const color=/^#[0-9a-f]{6}$/i.test(g('couleur','color'))?g('couleur','color'):'inherit';
    const content=(g('contenu','texte')||pos[0]||'').replace(/&#124;/g,'|');
    const effectMap={neon:'bandeau-text-neon',retro:'bandeau-text-retro',gradient:'bandeau-text-gradient',glitch:'bandeau-text-glitch'};const effect=effectMap[(g('effet')||'').toLowerCase()]||'';
    return hold(`<span class="${effect}" style="font-family:${esc(font)};color:${color}">${inline(content)}</span>`);
  }
  if(ln==='ganghubvideo'||ln==='ghvideo'){
    const id=g('id')||pos[0]||'';
    const v=ghStore().videos.find(x=>x.id===id)||ghStore().videos.find(x=>(x.title||'').trim().toLowerCase()===id.trim().toLowerCase());
    if(!v)return hold(`<p class="muted">Vidéo GangHub introuvable : ${esc(id)}</p>`);
    const src=ghPreview(v)||(v.legacyFile&&fileURLs[v.legacyFile])||'';
    return src?hold(`<div class="gh-wiki-embed"><b>${esc(v.title||'Vidéo GangHub')}</b>${v.legacyFile&&fileURLs[v.legacyFile]?`<video controls playsinline src="${esc(fileURLs[v.legacyFile])}"></video>`:`<iframe src="${esc(src)}" allow="autoplay; fullscreen" allowfullscreen title="${esc(v.title||'Vidéo GangHub')}"></iframe>`}</div>`):'';
  }
  if(ln==='ganggame'||ln==='jeu-externe'){
    const url=g('url')||pos[0]||'',gameId=(g('id')||'jeu-externe').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,64);
    if(!/^https:\/\//i.test(url))return hold('<p class="muted">GangGame : indique une URL HTTPS valide.</p>');
    return hold(`<div class="gang-game-embed"><iframe data-gang-game="${esc(gameId)}" src="${esc(url)}" sandbox="allow-scripts allow-same-origin allow-forms" allow="fullscreen" title="Jeu externe ${esc(gameId)}"></iframe></div>`);
  }
  if(ln==='youtube'){
    const m=(g('id')||pos[0]||'').match(/([\w-]{11})(?:[?&].*)?$/);
    return m?hold(`<iframe src="https://www.youtube-nocookie.com/embed/${m[1]}" style="width:100%;max-width:560px;aspect-ratio:16/9;border:0" allowfullscreen></iframe>`):'';
  }
  if(ln==='infobox'){
    const res=['titre','image','légende','legende','couleur','largeur','dessus','dessous'];
    const fond=esc(g('couleur')||'#cedff2'),w=parseInt(g('largeur'));
    const ml=v=>inline(v).replace(/\n/g,'<br>');
    let h=`<div class="infocol"${w?` style="width:${w}px"`:''}>`;
    if(g('dessus'))h+=`<div class="ix">${ml(g('dessus'))}</div>`;
    h+='<aside class="infobox">';
    if(g('titre'))h+=`<div class="ih" style="background:${fond};color:#222">${inline(g('titre'))}</div>`;
    const im=imgName(g('image'));if(im)h+=`<div class="ii">${fileTag(im)}</div>`;
    const cap=g('légende','legende');if(cap)h+=`<div class="ic">${inline(cap)}</div>`;
    order.filter(([k,v])=>!res.includes(k.toLowerCase())&&v!=='').forEach(([k,v])=>{
      h+=k.toLowerCase()==='section'?`<div class="is" style="background:${fond};color:#222">${inline(v)}</div>`:`<div class="ir"><b>${inline(k)}</b><span>${inline(v)}</span></div>`});
    h+='</aside>';
    if(g('dessous'))h+=`<div class="ix">${ml(g('dessous'))}</div>`;
    return hold(h+'</div>');
  }
  const page=db.pages['Modèle:'+name];
  if(!page)return `[[Modèle:${name}]]`;
  let t=page.text.replace(/<\/?(?:noinclude|includeonly)>/g,'');
  t=t.replace(/\{\{\{([^{}|]+)(?:\|([^{}]*))?\}\}\}/g,(m,k,def)=>{
    k=k.trim();const v=/^\d+$/.test(k)?pos[k-1]:named[k.toLowerCase()];
    return (v!==undefined&&v!=='')?v:(def!==undefined?def:'')});
  return expand(t,depth+1);
}
const TPL={
  bandeau:"\n{{Bandeau\n|texte=Titre du bandeau\n|sous-texte=Petit texte\n|image=\n|fond-image=\n|effet=neon\n|effet-texte=neon\n|police=Georgia\n|couleur=#ffd23f\n|bordure=#c9a000\n}}\n",
  infobox:"{{Infobox\n|dessus=\n|titre=Nom\n|image=\n|légende=\n|section=Informations\n|Autre nom=\n|Origine=\n|dessous=\n}}\n",
  note:"{{Note|Peut-être cherchais-tu [[Autre page]] ?}}\n",
  cadre:"{{Cadre|Message important|couleur=#ffe9e9|bordure=#d33}}\n",
  masquer:"{{Masquer|titre=Cliquer pour voir|Contenu caché}}\n",
  youtube:"{{YouTube|id=}}\n",
  ghvideo:"{{GangHubVideo|id=TITRE_EXACT_OU_ID_DE_LA_VIDEO}}\n",
  fenetre:"{{Fenêtre|titre=Titre|\nTon texte ici.\n* Une liste\n}}\n",
  colonnes:"{{Colonnes|largeurs=2,1|\n{{Fenêtre|titre=Gauche|Texte}}\n|\n{{Fenêtre|titre=Droite|Texte}}\n}}\n",
  accueil:"{{Colonnes|largeurs=2,1|\n{{Fenêtre|titre=Bienvenue sur le wiki !|centre=oui|\nAjoute ici ton image et ton texte.\n----\n[[Accueil]] · [[Aide:Syntaxe|Aide]]\n}}\n|\n{{Fenêtre|titre=Nouveautés|\n* Première nouveauté\n* Deuxième nouveauté\n}}\n{{Fenêtre|titre=En ce moment|Texte}}\n}}\n",
  style:"{{Style|police=Georgia|couleur=#3366cc|contenu=Ton texte}}",
  flottant:"{{Flottant|droite|largeur=250|contenu=[[Fichier:image.png|250px]]\nTexte à côté}}\n",
  fond:"{{Fond|image=|couleur=|assombrir=0|transparence=1}}\n",
  tableau:"\n{|\n|+ Titre\n! Colonne A !! Colonne B\n|-\n| case 1 || case 2\n|-\n| case 3 || case 4\n|}\n",
  galerie:"\n<gallery>\nfichier1.png|Légende\nfichier2.png|Légende\n</gallery>\n"
};

/* ---------- Parseur wikitexte ---------- */
// Génère la balise <img>/<audio>/<video> d'un [[Fichier:...]]
function fileTag(name,params){
  let w='',h='',al='',alt='';
  (params||'').split('|').forEach(p=>{p=p.trim();let m;
    if((m=p.match(/^(\d+)(?:x(\d+))?px$/i))){w=m[1];h=m[2]||''}
    else if(/^(gauche|left)$/i.test(p))al='left';
    else if(/^(droite|right)$/i.test(p))al='right';
    else if(/^(centre|center)$/i.test(p))al='center';
    else if(p)alt=p});
  const st=(w?`width:${w}px;`:'')+(h?`height:${h}px;`:'')+'max-width:100%;'+(h?'':'height:auto;')+
    (al==='left'?'float:left;margin:.3rem 1rem .5rem 0;':al==='right'?'float:right;margin:.3rem 0 .5rem 1rem;':al==='center'?'display:block;margin:.5rem auto;':'');
  let src,type;
  if(/^https?:\/\//i.test(name)){src=name;type=guessType(name)}else{src=fileURLs[name];type=fileTypes[name]||''}
  if(!src)return `<span class="red">[Fichier manquant : ${esc(name)}]</span>`;
  if(type.startsWith('audio'))return `<audio controls preload="metadata" src="${esc(src)}"></audio>`;
  if(type.startsWith('video'))return fileChunks[name]?`<video controls class="wimg" style="${st}" preload="metadata" data-video-file="${esc(name)}"></video>`:`<video controls class="wimg" style="${st}" preload="metadata" src="${esc(src)}"></video>`;
  return `<img class="wimg" style="${st}" src="${esc(src)}" alt="${esc(alt)}">`;
}
// Met en forme le texte d'une ligne : liens, gras, italique, fichiers
function inline(s){
  s=esc(s);
  s=s.replace(/\[\[(?:Fichier|File|Image|Audio|Son|Vidéo|Video):([^\]|]+)(?:\|([^\]]*))?\]\]/gi,(m,f,alt)=>hold(fileTag(unesc(f).trim(),unesc(alt||''))));
  // Les liens externes au format [URL texte] sont protégés avant la détection des URL simples.
  s=s.replace(/\[(https?:\/\/[^\s\]]+)(?:\s+([^\]]+))?\]/g,(m,u,l)=>hold(`<a href="${u}" target="_blank" rel="noopener noreferrer" class="ext">${l||u}</a>`));
  // Les URL écrites directement dans le texte deviennent elles aussi cliquables.
  s=s.replace(/https?:\/\/[^\s<]+/g,u=>{
    const clean=u.replace(/[),.!?;:]+$/,'');const tail=u.slice(clean.length);
    return `<a href="${clean}" target="_blank" rel="noopener noreferrer" class="ext">${clean}</a>${tail}`;
  });
  s=s.replace(/\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/g,(m,t,l)=>{
    const n=norm(unesc(t));return `<a href="#/wiki/${slug(n)}" class="${db.pages[n]?'':'new'}">${l||t}</a>`});
  s=s.replace(/'''(.+?)'''/g,'<b>$1</b>').replace(/''(.+?)''/g,'<i>$1</i>');
  return s;
}
// Transforme un tableau wiki {| ... |} en tableau HTML
function tableHtml(ls){
  const rows=[];let cur=null,cap='';
  const attr=/^(?:\s*\w+\s*=\s*(?:"[^"]*"|'[^']*'|\S+))+\s*\|(?!\|)/;
  for(let l of ls){l=l.trim();if(!l)continue;
    if(l.startsWith('|+')){cap=l.slice(2).trim();continue}
    if(l.startsWith('|-')){cur=null;continue}
    if(l[0]==='!'||l[0]==='|'){const h=l[0]==='!';if(!cur){cur=[];rows.push(cur)}
      l.slice(1).split(h?'!!':'||').forEach(p=>cur.push([h,p.trim().replace(attr,'').trim()]))}
  }
  return '<table class="wt">'+(cap?`<caption>${inline(cap)}</caption>`:'')+rows.map(r=>'<tr>'+r.map(([h,c])=>`<${h?'th':'td'}>${inline(c)}</${h?'th':'td'}>`).join('')+'</tr>').join('')+'</table>';
}
// Convertit tout le wikitexte d'une page en HTML (titres, listes, tableaux, sommaire, catégories)
function parse(text,title){
  stash=[];
  text=text.replace(/<nowiki>([\s\S]*?)<\/nowiki>/gi,(m,c)=>hold('<code style="white-space:pre-wrap">'+esc(c)+'</code>'));
  text=text.replace(/<gallery>([\s\S]*?)<\/gallery>/gi,(m,c)=>hold('<div class="gal">'+c.split('\n').map(l=>l.trim()).filter(Boolean).map(l=>{
    const [f,...r]=l.replace(/^(?:Fichier|File|Image):/i,'').split('|');return `<figure>${fileTag(f.trim(),'')}<figcaption>${inline(r.join('|'))}</figcaption></figure>`}).join('')+'</div>'));
  text=expand(text,0);
  const cats=[];
  text=text.replace(/\[\[(?:Catégorie|Category):([^\]|]+)(?:\|[^\]]*)?\]\]/gi,(m,c)=>{cats.push(norm(c));return''});
  const lines=text.replace(/\r/g,'').split('\n');
  let out='',para=[],stack=[],heads=[],pre=[];
  const flush=()=>{if(para.length){out+='<p>'+para.map(inline).join('<br>')+'</p>';para=[]}};
  const closeL=n=>{while(stack.length>n)out+='</'+stack.pop()+'>'};
  const flushPre=()=>{if(pre.length){out+='<pre class="wpre">'+pre.map(esc).join('\n')+'</pre>';pre=[]}};
  for(let li=0;li<lines.length;li++){
    const line=lines[li];let m;
    if(/^ \S/.test(line)&&!stack.length&&!para.length){pre.push(line.slice(1));continue}
    flushPre();
    if(!line.trim()){flush();closeL(0);continue}
    if(/^(?:\u0001\d+\u0002)+\s*$/.test(line)){flush();closeL(0);out+=line.trim();continue}
    if(line.startsWith('{|')){flush();closeL(0);const t=[];li++;while(li<lines.length&&!lines[li].startsWith('|}')){t.push(lines[li]);li++}out+=tableHtml(t);continue}
    if((m=line.match(/^(={2,5})\s*(.+?)\s*\1\s*$/))){
      flush();closeL(0);const lv=m[1].length,id='h'+heads.length;heads.push({lv,id,t:m[2]});
      out+=`<h${lv} id="${id}">${inline(m[2])}${title&&can('edit')?`<a class="edl" href="#/edit/${slug(title)}">[ modifier ]</a>`:''}</h${lv}>`;continue}
    if(/^-{4,}\s*$/.test(line)){flush();closeL(0);out+='<hr>';continue}
    if((m=line.match(/^([*#]+)\s*(.*)$/))){
      flush();const mk=m[1],d=mk.length;
      closeL(Math.min(stack.length,d));
      while(stack.length<d){const t=mk[stack.length]==='#'?'ol':'ul';stack.push(t);out+='<'+t+'>'}
      const want=mk[d-1]==='#'?'ol':'ul';
      if(stack[d-1]!==want){out+='</'+stack.pop()+'><'+want+'>';stack.push(want)}
      out+='<li>'+inline(m[2])+'</li>';continue}
    closeL(0);para.push(line);
  }
  flushPre();flush();closeL(0);
  if(heads.length>=3){
    const toc='<div class="toc"><b>Sommaire</b> [<a href="#" data-tg>masquer</a>]<ol>'+heads.filter(h=>h.lv===2).map(h=>`<li><a href="#" data-sc="${h.id}">${inline(h.t)}</a></li>`).join('')+'</ol></div>';
    const i=out.indexOf('<h');out=out.slice(0,i)+toc+out.slice(i);
  }
  let k=0;
  while(/\u0001\d+\u0002/.test(out)&&k++<8)out=out.replace(/\u0001(\d+)\u0002/g,(m,i)=>stash[i]);
  return {html:out,cats};
}
// Liste les pages citées par [[liens]] (pour "Liens" et "Pages demandées")
function linksFrom(text){
  const s=new Set(),re=/\[\[([^\]|#]+)/g;let m;
  while((m=re.exec(text))){const t=m[1].trim();if(/^(Fichier|File|Image|Audio|Son|Vidéo|Video|Catégorie|Category):/i.test(t))continue;s.add(norm(t))}
  return s;
}

/* ---------- Apparence ---------- */
function hex2rgba(h,a){h=String(h||'#fff').replace('#','');if(h.length===3)h=h.split('').map(x=>x+x).join('');const n=parseInt(h,16)||0;return `rgba(${n>>16&255},${n>>8&255},${n&255},${a})`}
// Applique les réglages à l'écran : couleurs, fond, logo, police, menu, message, pied de page
function renderSiteStats(){
  const box=$('#siteStats'),body=$('#sstBody');if(!box||!body)return;
  const settings=db&&db.settings||{};
  if(!uid||settings.siteStatsOn===false){box.hidden=true;return;}
  box.hidden=false;
  const names=Object.keys(fileSizes),used=names.reduce((n,k)=>n+(Number(fileSizes[k])||0),0),pages=Object.keys(db.pages||{}).length,members=Object.keys((db.auth&&db.auth.users)||{}).length;
  const cap=Math.max(0,Number(settings.statsCapacityMB)||0)*1048576,remaining=cap?Math.max(0,cap-used):null,ratio=cap?Math.min(100,used/cap*100):0;
  body.innerHTML=`<div class="sst-grid">
    <div class="sst-item"><small>Stockage utilisé</small><b>${fmtSize(used)}</b></div>
    <div class="sst-item"><small>Fichiers</small><b>${names.length.toLocaleString('fr-FR')}</b></div>
    <div class="sst-item"><small>Pages wiki</small><b>${pages.toLocaleString('fr-FR')}</b></div>
    <div class="sst-item"><small>Membres</small><b>${members.toLocaleString('fr-FR')}</b></div>
  </div>${cap?`<div style="margin-top:.65rem"><div style="display:flex;justify-content:space-between;gap:.5rem"><small>Restant estimé</small><b>${fmtSize(remaining)} / ${fmtSize(cap)}</b></div><div class="sst-progress"><i style="width:${ratio}%"></i></div><small class="muted">Capacité de référence définie dans les paramètres.</small></div>`:'<p class="muted" style="margin:.55rem 0 0">Capacité totale non renseignée : indique-la dans les paramètres pour afficher le stockage restant estimé.</p>'}`;
}
const statsToggle=$('#sstToggle');if(statsToggle)statsToggle.onclick=()=>{const b=$('#sstBody'),closed=b.hidden;b.hidden=!closed;statsToggle.textContent=closed?'−':'+';};

function applySettings(s){
  s=s||db.settings;
  const o=pageBg||{};
  const dk=prefs.dark,st=document.documentElement.style,set=(k,v)=>st.setProperty(k,v);
  const P=dk?{bg:'#121316',panel:'#1e1f22',text:'#e6e6e6',header:'#1e1f22',border:'#4a4d55'}:{bg:s.bg,panel:s.panel,text:s.text,header:s.header,border:s.border};
  set('--c',s.c);set('--lnk',dk?`color-mix(in srgb,${s.c} 60%,white)`:s.c);
  const po=(o.transparence!==undefined&&o.transparence!=='')?Math.min(1,Math.max(0,+o.transparence)):s.panelOpacity;
  set('--bg',o.couleur||P.bg);set('--panel',hex2rgba(P.panel,po));set('--ps',P.panel);set('--txt',P.text);
  set('--hdr',hex2rgba(P.header,po));set('--border',P.border);
  set('--sidebg',hex2rgba((!dk&&!s.sideSame)?s.sideColor:P.panel,s.sideOpacity));
  set('--font',fontFamily(s.font,s.customFonts));set('--tfont',fontFamily(s.titleFont,s.customFonts));
  document.body.classList.remove('wiki-font-neon','wiki-font-retro','wiki-font-outline');if(s.fontEffect&&s.fontEffect!=='none')document.body.classList.add('wiki-font-'+s.fontEffect);
  let ff=document.getElementById('wikiCustomFonts');if(!ff){ff=document.createElement('style');ff.id='wikiCustomFonts';document.head.appendChild(ff)}
  ff.textContent=(s.customFonts||[]).filter(x=>x.file&&fileURLs[x.file]).map(x=>`@font-face{font-family:'${String(x.name).replace(/['\\]/g,'')}';src:url('${fileURLs[x.file]}') format('${/\.woff2?$/i.test(x.file)?'woff2':/\.woff$/i.test(x.file)?'woff':/\.otf$/i.test(x.file)?'opentype':'truetype'}');font-display:swap}`).join('\n');
  set('--fs',s.fontSize+'px');set('--w',s.width>0?s.width+'px':'100%');set('--r',s.radius+'px');
  const bi=o.image!==undefined?(/^(aucune|none)$/i.test(o.image)?'':o.image):s.bgImage;
  const b=document.body.style,bgf=bi&&fileURLs[bi];
  b.backgroundImage=bgf?`url("${bgf}")`:'';
  const MM={remplir:'cover',ajuster:'contain',centre:'center',mosaique:'tile','mosaïque':'tile'};
  const mode=(o.mode&&(MM[o.mode.toLowerCase()]||o.mode))||s.bgMode;
  b.backgroundSize=mode==='cover'?'cover':mode==='contain'?'contain':'auto';
  b.backgroundRepeat=mode==='tile'?'repeat':'no-repeat';
  b.backgroundPosition='center';b.backgroundAttachment=s.bgFixed?'fixed':'scroll';
  $('#bgdim').style.background=`rgba(0,0,0,${(o.assombrir!==undefined&&o.assombrir!=='')?Math.min(.9,Math.max(0,+o.assombrir||0)):s.bgDim})`;
  const hf=s.headerImage&&fileURLs[s.headerImage];$('#top').style.backgroundImage=hf?`url("${hf}")`:'';
  document.title=s.name;$('#wname').textContent=s.name;$('#wtag').textContent=s.tagline;
  const lg=(s.logoFile&&fileURLs[s.logoFile])||s.logo;
  $('#logo').className=s.logoShape;
  $('#logo').innerHTML=lg?`<img src="${esc(lg)}" alt="">`:esc((s.name[0]||'W').toUpperCase());
  let fav=$('#fav');if(!fav){fav=document.createElement('link');fav.id='fav';fav.rel='icon';document.head.appendChild(fav)}
  fav.href=lg||'data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${s.c}"/><text x="32" y="44" font-size="36" text-anchor="middle" fill="#fff" font-family="Arial">${esc((s.name[0]||'W').toUpperCase())}</text></svg>`);
  const L=$('#layout');L.className=[s.sidePos==='right'?'sr':s.sidePos==='hidden'?'sh':'',s.sideBox?'sbox':'',s.sideLinks?'slk':''].filter(Boolean).join(' ');
  document.body.classList.remove('wiki-panel-flat','wiki-panel-shadow','wiki-panel-glass','wiki-panel-outline','wiki-header-glow','wiki-header-gradient','wiki-links-pill','aesthetic-xp','aesthetic-terminal','aesthetic-retro','aesthetic-vaporwave');
  document.body.classList.add('wiki-panel-'+(s.wikiPanelStyle||'shadow'));
  if(s.aesthetic&&s.aesthetic!=='classic')document.body.classList.add('aesthetic-'+s.aesthetic);
  renderSiteStats();renderMusicUI();renderGangDock(s);
  if(s.wikiHeaderFx&&s.wikiHeaderFx!=='none')document.body.classList.add('wiki-header-'+s.wikiHeaderFx);
  if(s.wikiLinkStyle==='pill')document.body.classList.add('wiki-links-pill');
  const nt=$('#notice');if(s.notice){nt.hidden=false;nt.innerHTML=inline(s.notice);nt.style.background=s.noticeBg;nt.style.color=s.noticeFg}else nt.hidden=true;
  $('#footer').innerHTML=inline(s.footer||'');
  $('#ccss').textContent=s.css||'';
  $('#dk').textContent=dk?'☀':'🌙';
  $('#homeLink').href='#/wiki/'+slug(home());
  const sc=$('#scr');sc.hidden=!s.scrOn;sc.textContent=s.scrIcon||'👁';sc.className=s.scrSide==='left'?'l':'r';sc.style.opacity=s.scrOpacity;
}
// Construit les liens personnalisés du menu latéral
function buildSideCustom(){
  const lines=(db.settings.sidebar||'').split('\n').map(l=>l.trim()).filter(Boolean);
  $('#sideCustom').innerHTML=lines.length?`<h4>${esc(db.settings.sidebarTitle||'Liens')}</h4>`+lines.map(l=>{
    const [t,...r]=l.split('|');const tg=(r.join('|')||t).trim(),u=/^https?:\/\//i.test(tg);
    return `<a href="${u?esc(tg):'#/wiki/'+slug(norm(tg))}"${u?' target="_blank" rel="noopener"':''}>${esc(t.trim())}</a>`}).join(''):'';
}
function touchSettings(){save();}
// Affiche l'image plein écran (bouton screamer) puis la ferme après la durée choisie
function screamer(){
  const s=db.settings,n=s.scrImage;
  if(!n||!fileURLs[n]){alert("Aucune image de screamer choisie (Paramètres → Screamer).");return}
  const ov=$('#scrOv');ov.innerHTML=`<img src="${esc(fileURLs[n])}" alt="">`;ov.hidden=false;
  let a=null,t;
  if(s.scrSound&&fileURLs[s.scrSound]){a=new Audio(fileURLs[s.scrSound]);a.volume=Math.min(1,Math.max(0,+s.scrVolume));a.play().catch(()=>{})}
  const close=()=>{clearTimeout(t);ov.hidden=true;ov.innerHTML='';if(a)a.pause()};
  t=setTimeout(close,Math.max(.5,+s.scrDuration)*1000);ov.onclick=close;
}
$('#scr').onclick=screamer;
$('#dk').onclick=()=>{prefs.dark=!prefs.dark;savePrefs();applySettings()};

/* BIBLIOTHÈQUE DE FICHIERS — import, sélection, aperçu, suppression et recadrage des médias.
   Les réglages du recadrage sont dans chooseImageName() et les styles .crop-* plus haut. */
/* ---------- Bibliothèque de fichiers ---------- */
// Miniature d'un fichier pour la bibliothèque
function thumb(n){
  const ty=fileTypes[n]||'',u=esc(fileURLs[n]||'');
  if(ty.startsWith('audio'))return '<span class="ico">🎵</span>';
  if(ty.startsWith('video'))return `<video src="${u}#t=0.1" preload="metadata" muted></video>`;
  return `<img src="${u}" alt="">`;
}
// Fenêtre "Bibliothèque" pour choisir ou importer un fichier
function openLibrary(filter,cb){
  const ov=document.createElement('div');ov.className='modal';
  ov.innerHTML=`<div class="mbox"><div class="mh"><b>📚 Bibliothèque</b><span><button class="sec" data-a="up">⬆ Importer…</button> <button class="sec" data-a="x">✕ Fermer</button></span></div><input type="text" placeholder="Filtrer par nom…"><div class="lgrid"></div></div>`;
  document.body.appendChild(ov);
  const q=ov.querySelector('input'),g=ov.querySelector('.lgrid');
  const draw=()=>{
    const s=q.value.toLowerCase();
    const names=Object.keys(fileURLs).filter(n=>(filter==='all'||(fileTypes[n]||'').startsWith(filter))&&n.toLowerCase().includes(s)).sort((a,b)=>a.localeCompare(b,'fr'));
    g.innerHTML=names.length?names.map(n=>`<div class="li" data-n="${esc(n)}">${thumb(n)}<span>${esc(n)}</span></div>`).join(''):'<p class="muted">Aucun fichier. Clique sur « Importer… ».</p>';
    g.querySelectorAll('.li').forEach(e=>e.onclick=()=>{ov.remove();cb(e.dataset.n)});
  };
  q.oninput=draw;draw();
  ov.addEventListener('click',e=>{if(e.target===ov)ov.remove()});
  ov.querySelector('[data-a=x]').onclick=()=>ov.remove();
  ov.querySelector('[data-a=up]').onclick=async()=>{
    const acc=filter==='all'?'image/*,audio/*,video/*':filter+'/*';
    const fs=await pickFiles(acc,false);if(!fs.length)return;
    const ns=await uploadFiles(fs);if(ns[0]){ov.remove();cb(ns[0])}
  };
}
// SÉLECTEUR / RECADRAGE D'IMAGE — permet de choisir une image, de prévisualiser son cadrage
// et de remplacer le fichier sélectionné lors de l'enregistrement, sans créer de doublon.
// Pour modifier les formats proposés ou les contrôles de zoom, voir le HTML de la fenêtre et cropRatio/cropZoom.
function chooseImageName(){return new Promise(resolve=>openLibrary('image',async name=>{if(!name)return resolve('');try{resolve(await cropImageToLibrary(name))}catch(e){console.error(e);alert('Impossible de recadrer cette image : '+e.message);resolve('')}}))}
async function cropImageToLibrary(name){
  const file=await imageNameAsFile(name),bmp=await createImageBitmap(file);
  return new Promise(resolve=>{
    const ov=document.createElement('div');ov.className='modal';
    ov.innerHTML=`<div class="mbox crop-box"><div class="mh"><b>✂️ Recadrer l’image</b><button class="sec" data-cancel>✕</button></div><p class="muted">Ajuste le cadrage : l’aperçu se met à jour en direct. Le résultat remplacera l’image sélectionnée dans la bibliothèque, sans créer de doublon.</p><div class="crop-preview"><canvas id="cropLivePreview"></canvas></div><div class="grid2"><label>Format<select id="cropRatio"><option value="free">Libre</option><option value="1">Carré (1:1)</option><option value="1.7778">Paysage (16:9)</option><option value="1.5">Photo (3:2)</option><option value="0.75">Portrait (3:4)</option><option value="2.5">Bannière (5:2)</option></select></label><label>Zoom<input id="cropZoom" type="range" min="1" max="3" step=".01" value="1"></label><label>Position horizontale<input id="cropX" type="range" min="0" max="100" value="50"></label><label>Position verticale<input id="cropY" type="range" min="0" max="100" value="50"></label></div><div class="crop-actions"><button class="sec" data-cancel>Annuler</button><button id="cropSave">Enregistrer le cadrage</button></div></div>`;
    document.body.appendChild(ov);const preview=ov.querySelector('.crop-preview'),canvas=ov.querySelector('#cropLivePreview'),ctx=canvas.getContext('2d'),ratio=ov.querySelector('#cropRatio'),zoom=ov.querySelector('#cropZoom'),xx=ov.querySelector('#cropX'),yy=ov.querySelector('#cropY');
    const getCrop=()=>{const r=ratio.value==='free'?bmp.width/bmp.height:Number(ratio.value);let cw=bmp.width,ch=bmp.height;if(bmp.width/bmp.height>r)cw=bmp.height*r;else ch=bmp.width/r;cw/=Number(zoom.value);ch/=Number(zoom.value);const sx=(bmp.width-cw)*Number(xx.value)/100,sy=(bmp.height-ch)*Number(yy.value)/100;return {sx,sy,cw,ch,r}};
    const renderPreview=()=>{const c=getCrop();const maxW=Math.max(1,preview.clientWidth*2);const maxH=Math.max(1,Math.round(window.innerHeight*.48*2));let w=maxW,h=Math.round(w/c.r);if(h>maxH){h=maxH;w=Math.max(1,Math.round(h*c.r))}canvas.width=w;canvas.height=h;canvas.style.width='100%';canvas.style.height='auto';preview.style.aspectRatio=String(c.r);ctx.clearRect(0,0,w,h);ctx.drawImage(bmp,c.sx,c.sy,c.cw,c.ch,0,0,w,h)};
    const resizeObserver=typeof ResizeObserver!=='undefined'?new ResizeObserver(renderPreview):null;if(resizeObserver)resizeObserver.observe(preview);
    [ratio,zoom,xx,yy].forEach(el=>el.addEventListener('input',renderPreview));ratio.onchange=renderPreview;
    const url=URL.createObjectURL(file);const cleanup=()=>{if(resizeObserver)resizeObserver.disconnect();URL.revokeObjectURL(url);bmp.close?.();};
    const cancel=()=>{cleanup();ov.remove();resolve('')};ov.querySelectorAll('[data-cancel]').forEach(b=>b.onclick=cancel);
    requestAnimationFrame(renderPreview);
    ov.querySelector('#cropSave').onclick=async()=>{
      const saveBtn=ov.querySelector('#cropSave');saveBtn.disabled=true;saveBtn.textContent='Enregistrement…';
      try{
        const c=getCrop(),max=1600,k=Math.min(1,max/Math.max(c.cw,c.ch)),outCanvas=document.createElement('canvas');outCanvas.width=Math.max(1,Math.round(c.cw*k));outCanvas.height=Math.max(1,Math.round(c.ch*k));
        outCanvas.getContext('2d').drawImage(bmp,c.sx,c.sy,c.cw,c.ch,0,0,outCanvas.width,outCanvas.height);
        const blob=await new Promise(r=>outCanvas.toBlob(r,'image/jpeg',.9));if(!blob)throw new Error('Conversion impossible');
        await rawPut(name,new File([blob],name,{type:'image/jpeg'}));
        if(fileURLs[name]&&fileURLs[name].startsWith('blob:'))URL.revokeObjectURL(fileURLs[name]);
        fileURLs[name]=URL.createObjectURL(blob);fileTypes[name]='image/jpeg';fileSizes[name]=blob.size;save();cleanup();ov.remove();resolve(name);
      }catch(e){saveBtn.disabled=false;saveBtn.textContent='Enregistrer le cadrage';alert('Impossible d’enregistrer le cadrage : '+e.message)}
    };
  });
}
async function imageNameAsFile(name){
  if(!name)return null;
  const url=fileURLs[name];if(!url)throw new Error('Image introuvable dans la bibliothèque.');
  const r=await fetch(url);if(!r.ok)throw new Error('Impossible de charger cette image.');
  const b=await r.blob();return new File([b],name,{type:b.type||'image/png'});
}

function openBannerBuilder(ta,onUpdate){
  const ov=document.createElement('div');ov.className='modal';
  ov.innerHTML=`<div class="mbox banner-builder"><div class="mh"><b>🎨 Personnaliser un bandeau</b><button class="sec" data-close>✕</button></div>
  <div class="bb-preview" id="bbPreview"><div><b id="bbTitle">Titre du bandeau</b><div id="bbSub">Sous-texte facultatif</div></div></div>
  <div class="bb-grid">
   <label>Titre<input id="bbText" value="Titre du bandeau"></label><label>Sous-texte<input id="bbSubtitle" placeholder="Sous-texte facultatif"></label>
   <label>Couleur de fond<input id="bbColor" type="color" value="#ffd23f"></label><label>Opacité du voile sur l'image de fond <input id="bbOverlayOpacity" type="range" min="0" max="100" step="1" value="40"><output id="bbOverlayOpacityValue">40%</output></label><label>Couleur du texte<input id="bbTextColor" type="color" value="#222222"></label>
   <label>Couleur de bordure<input id="bbBorder" type="color" value="#c9a000"></label><label>Effet du bandeau<select id="bbEffect"><option value="">Aucun</option><option value="neon">Néon</option><option value="retro">Rétro</option><option value="gradient">Dégradé animé</option><option value="scanlines">Lignes rétro</option><option value="glass">Verre dépoli</option><option value="pulse">Pulsation</option></select></label>
   <label>Effet du texte<select id="bbTextEffect"><option value="">Aucun</option><option value="neon">Néon</option><option value="retro">Rétro</option><option value="gradient">Dégradé</option><option value="glitch">Glitch</option></select></label>
   <label>Police<select id="bbFont"><option>Arial</option><option>Georgia</option><option>Verdana</option><option>Courier New</option><option>Tahoma</option><option>Trebuchet MS</option><option>Impact</option><option>Comic Sans MS</option><option>Consolas</option>${(db.settings.customFonts||[]).map(f=>`<option value="${esc(f.id)}">${esc(f.name)}</option>`).join('')}</select></label>
   <label>Image de fond<button type="button" class="sec" id="bbBg">Choisir une image…</button><small id="bbBgName">Aucune image</small></label>
   <label>Image illustrative<button type="button" class="sec" id="bbIcon">Choisir une image…</button><small id="bbIconName">Aucune image</small></label>
  </div><div class="bb-actions"><button class="sec" data-close>Annuler</button><button id="bbInsert">Insérer dans la page</button></div></div>`;
  document.body.appendChild(ov);let bg='',icon='';
  const $v=id=>ov.querySelector('#'+id),preview=()=>{
    const p=$v('bbPreview');
    // Met à jour en direct la transparence du voile coloré dans l'aperçu.
    const overlayValue=Number($v('bbOverlayOpacity').value);
    const selectedColor=$v('bbColor').value;
    const overlayRgba=`rgba(${parseInt(selectedColor.slice(1,3),16)},${parseInt(selectedColor.slice(3,5),16)},${parseInt(selectedColor.slice(5,7),16)},${overlayValue/100})`;
    $v('bbOverlayOpacityValue').textContent=overlayValue+'%';
    p.style.backgroundImage=bg&&fileURLs[bg]?`linear-gradient(${overlayRgba},${overlayRgba}),url("${fileURLs[bg]}")`:'';p.style.backgroundColor=selectedColor;p.style.border='3px solid '+$v('bbBorder').value;p.style.color=$v('bbTextColor').value;p.style.fontFamily=$v('bbFont').value;
    p.className='bb-preview '+({neon:'fx-neon',retro:'fx-retro',gradient:'fx-gradient',scanlines:'fx-scanlines',glass:'fx-glass',pulse:'fx-pulse'}[$v('bbEffect').value]||'');
    $v('bbTitle').textContent=$v('bbText').value||'Titre du bandeau';$v('bbSub').textContent=$v('bbSubtitle').value;
    $v('bbTitle').className=({neon:'bandeau-text-neon',retro:'bandeau-text-retro',gradient:'bandeau-text-gradient',glitch:'bandeau-text-glitch'}[$v('bbTextEffect').value]||'');
  };
  ov.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>ov.remove());
  ov.querySelectorAll('input,select').forEach(e=>e.addEventListener('input',preview));
  $v('bbBg').onclick=async()=>{bg=await chooseImageName()||bg;$v('bbBgName').textContent=bg||'Aucune image';preview()};
  $v('bbIcon').onclick=async()=>{icon=await chooseImageName()||icon;$v('bbIconName').textContent=icon||'Aucune image'};
  $v('bbInsert').onclick=()=>{
    const q=v=>String(v||'').replace(/\|/g,'&#124;').replace(/\n/g,' ');
    const lines=['{{Bandeau','|texte='+q($v('bbText').value),'|sous-texte='+q($v('bbSubtitle').value),'|couleur='+$v('bbColor').value,'|opacite='+$v('bbOverlayOpacity').value,'|couleur-texte='+$v('bbTextColor').value,'|bordure='+$v('bbBorder').value,'|effet='+$v('bbEffect').value,'|effet-texte='+$v('bbTextEffect').value,'|police='+$v('bbFont').value];
    if(bg)lines.push('|fond-image='+bg);if(icon)lines.push('|image='+icon);lines.push('}}');
    ta.setRangeText(lines.join('\n'),ta.selectionStart,ta.selectionEnd,'end');ta.focus();onUpdate();ov.remove();
  };preview();
}
/* ---------- Vues ---------- */
// Barre d'onglets d'une page (l'onglet Modifier dépend de la permission)
function tabs(t,cur){
  const base=t.replace(/^Discussion:/i,''),isD=/^Discussion:/i.test(t);
  const A=(h,l,on)=>`<a class="${on?'on':''}" href="${h}">${l}</a>`;
  return `<div class="tabs">${A('#/wiki/'+slug(base),'Page',cur==='v'&&!isD)}${A('#/wiki/'+slug('Discussion:'+base),'Discussion',isD&&cur==='v')}${can('edit')?A('#/edit/'+slug(t),'Modifier',cur==='e'):''}${A('#/history/'+slug(t),'Historique',cur==='h')}${A('#/special/links/'+slug(t),'Liens',cur==='l')}</div>`;
}
let popupTimers=[];
function popupDestination(p){
  const target=String(p.target||'').trim();
  if(p.targetType==='wiki')return '#/wiki/'+slug(norm(target));
  return /^https?:\/\//i.test(target)?target:'';
}
function renderPopups(){
  let layer=$('#ghPopupLayer');
  if(!layer){layer=document.createElement('div');layer.id='ghPopupLayer';document.body.appendChild(layer);}
  popupTimers.forEach(clearTimeout);popupTimers=[];layer.innerHTML='';
  if(!uid||!db?.settings?.popups?.length)return;
  db.settings.popups.filter(p=>p&&p.enabled!==false&&p.image&&fileURLs[p.image]).forEach(p=>{
    const timer=setTimeout(()=>{
      const href=popupDestination(p);if(!href)return;
      const el=document.createElement('div');
      el.className='gh-popup pos-'+(['center','tl','tr','bl','br','custom'].includes(p.position)?p.position:'center')+' anim-'+(['none','grow','move','float'].includes(p.animation)?p.animation:'none');
      el.style.width=Math.max(80,Math.min(900,Number(p.width)||260))+'px';
      if(p.position==='custom'){el.style.setProperty('--popup-x',Math.max(0,Math.min(100,Number(p.x)||50))+'%');el.style.setProperty('--popup-y',Math.max(0,Math.min(100,Number(p.y)||50))+'%');}
      const link=document.createElement('a');link.href=href;link.title=p.name||'Ouvrir';
      if(/^https?:\/\//i.test(href)){link.target='_blank';link.rel='noopener noreferrer';}
      const img=document.createElement('img');img.src=fileURLs[p.image];img.alt=p.name||'Pop-up';link.appendChild(img);el.appendChild(link);
      const close=document.createElement('button');close.type='button';close.className='gh-popup-close';close.textContent='×';close.setAttribute('aria-label','Fermer');close.onclick=()=>el.remove();el.appendChild(close);
      layer.appendChild(el);
    },Math.max(0,Number(p.delay)||0)*1000);
    popupTimers.push(timer);
  });
}
function setMain(h){$('#main').innerHTML=h;bindChunkedVideos($('#main'));renderSiteStats();renderPopups();window.scrollTo(0,0)}
// Affiche une page du wiki
function viewPage(t){
  const p=db.pages[t];
  if(!p){
    setMain(tabs(t,'v')+`<h1 class="title">${esc(t)}</h1><p>Cette page n'existe pas encore.</p>${can('edit')?`<p><button onclick="location.hash='#/edit/${slug(t)}'">Créer cette page</button></p>`:''}`+catMembers(t));
    return;
  }
  pageBg=null;ctxView=true;const r=parse(p.text,t);ctxView=false;if(pageBg)applySettings();
  const cats=r.cats.length?`<div class="cats"><b>Catégories :</b> ${r.cats.map(c=>`<a href="#/wiki/${slug('Catégorie:'+c)}" class="${db.pages['Catégorie:'+c]?'':'new'}">${esc(c)}</a>`).join(' · ')}</div>`:'';
  const last=p.history[0];
  setMain(tabs(t,'v')+`<h1 class="title">${esc(t)}</h1><div id="body">${r.html}</div>${catMembers(t)}${cats}<p class="muted">Dernière modification : ${fmt(last.ts)}${last.user?' par '+esc(last.user):''}</p>`);
}
// Liste les pages d'une catégorie
function catMembers(t){
  const m=t.match(/^Catégorie:(.+)$/i);if(!m)return'';
  const c=norm(m[1]);
  const list=Object.keys(db.pages).filter(k=>parse(db.pages[k].text).cats.includes(c)).sort();
  return `<h2>Pages dans la catégorie « ${esc(c)} »</h2>`+(list.length?'<ul>'+list.map(k=>`<li><a href="#/wiki/${slug(k)}">${esc(k)}</a></li>`).join('')+'</ul>':'<p class="muted">Aucune page.</p>');
}
// Éditeur de page (réservé aux rôles ayant la permission "edit")
function editPage(t){
  if(!can('edit'))return denied();
  const p=db.pages[t],baseTs=p?p.history[0].ts:0;
  setMain(tabs(t,'e')+`<h1 class="title">${p?'Modifier':'Créer'} : ${esc(t)}</h1>
  <div class="tb">
    <button class="sec" data-w="'''|'''"><b>G</b></button><button class="sec" data-w="''|''"><i>I</i></button>
    <button class="sec" data-w="&#10;== |&#32;==&#10;">Titre</button><button class="sec" data-w="[[|]]">Lien</button>
    <button class="sec" data-w="&#10;* |">Liste</button>
    <button class="sec" id="blib">📚 Bibliothèque</button><button class="sec" id="bannerBuilder">🎨 Créer un bandeau</button>
    <button class="sec" data-f="image/*">🖼 Image</button>
    <button class="sec" data-f="audio/*">🎵 Audio</button>
    <button class="sec" data-f="video/*">🎬 Vidéo</button>
    <button class="sec" data-w="&#10;[[Catégorie:|]]">Catégorie</button>
    <select id="tplsel"><option value="">＋ Insérer…</option><option value="bandeau">Bandeau</option><option value="infobox">Infobox</option><option value="note">Note</option><option value="cadre">Cadre coloré</option><option value="masquer">Texte masquable</option><option value="youtube">Vidéo YouTube</option><option value="ghvideo">Vidéo GangHub</option><option value="fenetre">Fenêtre</option><option value="colonnes">Fenêtres côte à côte</option><option value="accueil">Accueil en fenêtres</option><option value="style">Texte personnalisé</option><option value="tableau">Tableau</option><option value="galerie">Galerie</option><option value="flottant">Bloc flottant (image/texte à côté)</option><option value="fond">Fond de cette page</option></select>
  </div>
  <div class="editor-help"><b>Éditeur de page</b> — sélectionne un passage puis utilise les boutons de mise en forme. L’aperçu se met à jour automatiquement. Tu peux toujours modifier directement le texte wiki. <button type="button" class="sec" id="edhelp">Guide rapide</button></div>
  <div class="editor-tools"><button class="sec" data-wrap="'''|'''" title="Gras"><b>G</b></button><button class="sec" data-wrap="''|''" title="Italique"><i>I</i></button><button class="sec" data-wrap="__|__" title="Souligné"><u>U</u></button><button class="sec" data-insert="\n== Nouveau titre ==\n">＋ Titre</button><button class="sec" data-insert="\n* Élément de liste">☷ Liste</button><button class="sec" data-insert="\n> Citation">❝ Citation</button><button class="sec" data-insert="[[Nom de la page]]">🔗 Lien</button><label class="sec">Police <select id="selFont"><option value="Arial">Arial</option><option value="Georgia">Georgia</option><option value="Verdana">Verdana</option><option value="Courier New">Courier New</option><option value="Tahoma">Tahoma</option><option value="Trebuchet MS">Trebuchet MS</option><option value="Impact">Impact</option><option value="Comic Sans MS">Comic Sans</option><option value="Consolas">Consolas</option>${(db.settings.customFonts||[]).map(f=>`<option value="${esc(f.id)}">${esc(f.name)} (importée)</option>`).join()}</select></label><label class="sec">Couleur <input id="selColor" type="color" value="#3366cc" style="width:34px;padding:0;vertical-align:middle"></label><button class="sec" id="applyTextStyle">Appliquer au passage</button><button class="sec" data-insert="\n{| class=\"wt\"\n! En-tête 1 !! En-tête 2\n|-\n| Cellule 1 || Cellule 2\n|}\n">▦ Tableau</button></div>
  <div class="editor-grid"><div><label for="ta"><b>Contenu de la page</b></label><textarea id="ta" placeholder="Écris ici… Tu peux aussi glisser-déposer une image ou un audio.">${esc(p?p.text:'')}</textarea></div><div><label><b>Aperçu en direct</b></label><div id="livePrev" class="editor-preview preview"></div></div></div>
  <div class="row"><label>Résumé de la modification</label><input type="text" id="sum" placeholder="Qu'as-tu changé ?"></div>
  <div class="row"><button id="sv">Enregistrer</button> <button class="sec" id="pv">Prévisualiser</button> <button class="sec" onclick="location.hash='#/wiki/${slug(t)}'">Annuler</button>
  ${p&&can('delete')?` <button class="sec" id="rn">Renommer</button> <button class="dng" id="dl">Supprimer</button>`:''}</div>
  <div id="prev"></div>`);
  const ta=$('#ta');
  $('#bannerBuilder').onclick=()=>openBannerBuilder(ta,updateLive);
  const ins=txt=>{ta.setRangeText(txt,ta.selectionStart,ta.selectionEnd,'end');ta.focus()};
  const wrapStyleSelection=()=>{
    const start=ta.selectionStart,end=ta.selectionEnd;
    if(start===end)return alert('Sélectionne d’abord le passage à personnaliser.');
    const selected=ta.value.slice(start,end);
    const font=$('#selFont').value,color=$('#selColor').value;
    const safe=selected.replace(/\\\\/g,'\\\\\\\\').replace(/\\|/g,'&#124;');
    const markup=`{{Style|police=${font}|couleur=${color}|contenu=${safe}}}`;
    ta.setRangeText(markup,start,end,'end');ta.focus();updateLive();
  };
  $('#applyTextStyle').onclick=wrapStyleSelection;
  document.querySelectorAll('[data-wrap]').forEach(b=>b.onclick=()=>{const [a,z]=b.dataset.wrap.split('|'),s=ta.selectionStart,e=ta.selectionEnd;ta.setRangeText(a+ta.value.slice(s,e)+z,s,e,'end');ta.focus();updateLive()});
  document.querySelectorAll('[data-insert]').forEach(b=>b.onclick=()=>{ins(b.dataset.insert.replace(/\\n/g,'\n'));updateLive()});
  $('#edhelp').onclick=()=>alert(`Guide rapide :\n== Titre == : titre de section\n'''texte''' : gras\n''texte'' : italique\n[[Nom]] : lien interne\n* élément : liste\n[[Fichier:nom.png]] : image\nUtilise l’aperçu à droite pour vérifier le résultat.`);
  document.querySelectorAll('[data-w]').forEach(b=>b.onclick=()=>{
    const [a,z]=b.dataset.w.split('|');const s=ta.selectionStart,e=ta.selectionEnd;
    ta.setRangeText(a+ta.value.slice(s,e)+z,s,e,'end');ta.focus();updateLive()});
  $('#tplsel').onchange=e=>{if(e.target.value){ins(TPL[e.target.value]);e.target.value='';updateLive()}};
  const insertFiles=async list=>{const names=await uploadFiles(list);if(names.length){ins(names.map(n=>`[[Fichier:${n}]]`).join('\n\n')+'\n');updateLive()}};
  document.querySelectorAll('[data-f]').forEach(b=>b.onclick=async()=>{const fs=await pickFiles(b.dataset.f,true);if(fs.length)insertFiles(fs)});
  $('#blib').onclick=()=>openLibrary('all',n=>{ins(`[[Fichier:${n}]]`);updateLive()});
  ta.ondragover=e=>{e.preventDefault();ta.classList.add('drop')};
  ta.ondragleave=()=>ta.classList.remove('drop');
  ta.ondrop=e=>{e.preventDefault();ta.classList.remove('drop');if(e.dataTransfer.files.length)insertFiles([...e.dataTransfer.files])};
  const updateLive=()=>{pageBg=null;ctxView=true;const h=parse(ta.value).html;ctxView=false;$('#livePrev').innerHTML=h;applySettings()};ta.addEventListener('input',updateLive);updateLive();
  $('#pv').onclick=()=>{updateLive();$('#prev').innerHTML='';};
  const doSave=()=>{
    if(!can('edit'))return denied();
    const txt=ta.value;
    if(p&&p.text===txt){location.hash='#/wiki/'+slug(t);return}
    const cur=db.pages[t];
    if(cur&&cur.history[0].ts>baseTs&&!confirm('Quelqu\'un a modifié cette page pendant que tu l\'éditais.\nÉcraser sa version avec la tienne ?'))return;
    if(!prefs.user){const u=prompt('Quel pseudo afficher pour tes modifications ?\n(modifiable dans Paramètres)','');if(u){prefs.user=u.trim();savePrefs()}}
    const rev={ts:Date.now(),summary:$('#sum').value||(p?'':'Création'),text:txt,user:prefs.user||''};
    db.pages[t]={text:txt,history:[rev,...(cur?cur.history:[])].slice(0,60)};
    save();location.hash='#/wiki/'+slug(t);
  };
  $('#sv').onclick=doSave;
  ta.onkeydown=e=>{if((e.ctrlKey||e.metaKey)&&e.key==='s'){e.preventDefault();doSave()}};
  if(p&&can('delete')){
    $('#dl').onclick=()=>{if(confirm('Supprimer définitivement « '+t+' » ?')){delPage(t);location.hash='#/'}};
    $('#rn').onclick=()=>{const n=norm(prompt('Nouveau titre :',t)||'');if(!n||n===t)return;if(db.pages[n]){alert('Ce titre existe déjà.');return}
      const pg=db.pages[n]=db.pages[t];pg.history[0]={...pg.history[0],ts:Date.now(),summary:'Renommée depuis « '+t+' »'};
      delPage(t);save();location.hash='#/wiki/'+slug(n)};
  }
}
function delPage(t){delete db.pages[t];save();}
// Historique des versions d'une page (voir / restaurer)
function historyPage(t){
  const p=db.pages[t];
  if(!p){setMain(tabs(t,'h')+`<h1 class="title">Historique : ${esc(t)}</h1><p>Page inexistante.</p>`);return}
  setMain(tabs(t,'h')+`<h1 class="title">Historique : ${esc(t)}</h1><table class="list"><tr><th>Date</th><th>Auteur</th><th>Résumé</th><th></th></tr>`+
    p.history.map((r,i)=>`<tr><td>${fmt(r.ts)}</td><td>${esc(r.user||'')}</td><td>${esc(r.summary||'')}</td><td>${i?`<a href="#" data-rv="${i}">voir</a>${can('edit')?` · <a href="#" data-rs="${i}">restaurer</a>`:''}`:'<i>version actuelle</i>'}</td></tr>`).join('')+'</table><div id="rvbox"></div>');
  document.querySelectorAll('[data-rv]').forEach(a=>a.onclick=e=>{e.preventDefault();$('#rvbox').innerHTML='<div class="preview" id="body">'+parse(p.history[a.dataset.rv].text).html+'</div>'});
  document.querySelectorAll('[data-rs]').forEach(a=>a.onclick=e=>{e.preventDefault();const r=p.history[a.dataset.rs];
    p.text=r.text;p.history.unshift({ts:Date.now(),summary:'Restauration de la version du '+fmt(r.ts),text:r.text,user:prefs.user||''});save();location.hash='#/wiki/'+slug(t)});
}
function filePreview(n){
  const ty=fileTypes[n]||'',u=esc(fileURLs[n]);
  if(ty.startsWith('audio'))return `<audio controls preload="metadata" src="${u}" style="max-width:260px"></audio>`;
  if(ty.startsWith('video'))return fileChunks[n]?`<video controls preload="metadata" data-video-file="${esc(n)}" style="height:70px"></video>`:`<video controls preload="metadata" src="${u}" style="height:70px"></video>`;
  return `<img src="${u}" style="height:50px;max-width:120px;object-fit:contain">`;
}
// Pages spéciales : récentes, toutes, hasard, liens, demandées, créer, fichiers, paramètres, rôles
function special(arg){
  const [name,...r]=arg.split('/'),param=norm(r.join('/'));
  const need={new:'edit',upload:'upload',files:'upload',settings:'settings',roles:'roles'}[name];   // permission requise par page spéciale
  if(need&&!can(need))return denied();
  if(name==='roles')return rolesPage();
  if(name==='recent'){
    const all=[];for(const k in db.pages)db.pages[k].history.forEach(x=>all.push({k,...x}));
    all.sort((a,b)=>b.ts-a.ts);
    setMain(`<h1 class="title">Modifications récentes</h1>`+(all.length?`<table class="list">`+all.slice(0,100).map(x=>`<tr><td>${fmt(x.ts)}</td><td><a href="#/wiki/${slug(x.k)}">${esc(x.k)}</a></td><td>${esc(x.user||'')}</td><td class="muted">${esc(x.summary||'')}</td></tr>`).join('')+'</table>':'<p>Rien pour l\'instant.</p>'));
  }else if(name==='all'){
    const ks=Object.keys(db.pages).sort((a,b)=>a.localeCompare(b,'fr'));
    setMain(`<h1 class="title">Toutes les pages (${ks.length})</h1><ul>`+ks.map(k=>`<li><a href="#/wiki/${slug(k)}">${esc(k)}</a></li>`).join('')+'</ul>');
  }else if(name==='random'){
    const ks=Object.keys(db.pages);location.replace('#/wiki/'+slug(ks[Math.floor(Math.random()*ks.length)]||home()));
  }else if(name==='links'){
    const from=Object.keys(db.pages).filter(k=>k!==param&&linksFrom(db.pages[k].text).has(param)).sort();
    setMain(tabs(param,'l')+`<h1 class="title">Pages qui pointent vers « ${esc(param)} »</h1>`+(from.length?'<ul>'+from.map(k=>`<li><a href="#/wiki/${slug(k)}">${esc(k)}</a></li>`).join('')+'</ul>':'<p class="muted">Aucune page ne pointe vers celle-ci.</p>'));
  }else if(name==='wanted'){
    const cnt={};for(const k in db.pages)linksFrom(db.pages[k].text).forEach(t=>{if(!db.pages[t])cnt[t]=(cnt[t]||0)+1});
    const ks=Object.keys(cnt).sort((a,b)=>cnt[b]-cnt[a]);
    setMain(`<h1 class="title">Pages demandées</h1><p class="muted">Liens rouges : pages citées mais pas encore créées.</p>`+(ks.length?'<ul>'+ks.map(k=>`<li><a class="new" href="#/edit/${slug(k)}">${esc(k)}</a> <span class="muted">(${cnt[k]} lien${cnt[k]>1?'s':''})</span></li>`).join('')+'</ul>':'<p>Aucune ! 🎉</p>'));
  }else if(name==='new'){
    setMain(`<h1 class="title">Créer une page</h1><div class="row"><label>Titre de la page</label><input type="text" id="nt" placeholder="Ex : Mon premier article"></div><button id="go">Créer</button>`);
    const go=()=>{const n=norm($('#nt').value);if(n)location.hash='#/edit/'+slug(n)};
    $('#go').onclick=go;$('#nt').onkeydown=e=>{if(e.key==='Enter')go()};$('#nt').focus();
  }else if(name==='upload'||name==='files'){filesPage()}
  else if(name==='settings'){settingsPage()}
}
// Gestion des fichiers (import, liste, suppression)
function filesPage(){
  let filt='all',q='';
  setMain(`<h1 class="title">Fichiers</h1>
  <div class="dz" id="dz"><button class="big" id="pick">📁 Choisir des fichiers…</button>
    <p class="muted">Images, audio (mp3, wav, ogg…) et vidéo. Tu peux aussi glisser-déposer ici. Les fichiers sont ajoutés dès que tu les choisis.</p>
    <label class="muted"><input type="checkbox" id="opt"> Réduire automatiquement les grosses images (max 1600 px) pour économiser de la place</label></div>
  <div class="muted" id="quota"></div>
  <div class="row"><select id="ft"><option value="all">Tous les types</option><option value="image">Images</option><option value="audio">Audio</option><option value="video">Vidéo</option></select> <input type="text" id="fq" placeholder="Rechercher un fichier…" style="width:220px"></div>
  <div id="flist"></div>`);
  $('#opt').checked=prefs.optimg;$('#opt').onchange=e=>{prefs.optimg=e.target.checked;savePrefs()};
  const draw=()=>{
    const fl=Object.keys(fileURLs).filter(n=>(filt==='all'||(fileTypes[n]||'').startsWith(filt))&&n.toLowerCase().includes(q)).sort((a,b)=>a.localeCompare(b,'fr'));
    $('#flist').innerHTML=`<h2>${fl.length} fichier${fl.length>1?'s':''}</h2>`+(fl.length?'<table class="list">'+fl.map(f=>`<tr><td>${filePreview(f)}</td><td><code>[[Fichier:${esc(f)}]]</code><br><span class="muted">${fmtSize(fileSizes[f])}</span></td><td><a href="#" data-cp="${esc(f)}">copier le code</a> · <a href="#" data-df="${esc(f)}">supprimer</a></td></tr>`).join('')+'</table>':'<p class="muted">Aucun fichier.</p>');
    document.querySelectorAll('[data-df]').forEach(a=>a.onclick=async e=>{e.preventDefault();const n=a.dataset.df;if(!confirm('Supprimer « '+n+' » ?'))return;await deleteFile(n);draw()});
    document.querySelectorAll('[data-cp]').forEach(a=>a.onclick=e=>{e.preventDefault();const c='[[Fichier:'+a.dataset.cp+']]';
      (navigator.clipboard?navigator.clipboard.writeText(c):Promise.reject()).then(()=>a.textContent='copié ✓').catch(()=>prompt('Copie ce code :',c))});
  };
  draw();
  $('#ft').onchange=e=>{filt=e.target.value;draw()};$('#fq').oninput=e=>{q=e.target.value.toLowerCase();draw()};
  const go=async list=>{const n=await uploadFiles(list);if(n.length)filesPage()};
  $('#pick').onclick=async()=>{const fs=await pickFiles('image/*,audio/*,video/*',true);if(fs.length)go(fs)};
  const dz=$('#dz');
  dz.ondragover=e=>{e.preventDefault();dz.classList.add('on')};dz.ondragleave=()=>dz.classList.remove('on');
  dz.ondrop=e=>{e.preventDefault();dz.classList.remove('on');if(e.dataTransfer.files.length)go([...e.dataTransfer.files])};
  $('#quota').textContent='Les fichiers sont hébergés dans Supabase Storage, pas dans le stockage du navigateur.';
}

/* ---------- Paramètres ---------- */
// Page des paramètres du wiki (réservée à la permission "settings")
function settingsPage(){
  const cfg=JSON.parse(JSON.stringify(db.settings));
  const sel=(k,o)=>`<select data-k="${k}">${Object.entries(o).map(([v,l])=>`<option value="${v}">${l}</option>`).join('')}</select>`;
  const F=(l,h,hint)=>`<div class="row"><label>${l}</label>${h}${hint?`<div class="muted">${hint}</div>`:''}</div>`;
  const T=(k,ex='')=>`<input type="text" data-k="${k}" ${ex}>`;
  const N=(k,min,max,step=1,type='number')=>`<input type="${type}" data-k="${k}" min="${min}" max="${max}" step="${step}">`;
  const C=k=>`<input type="color" data-k="${k}">`;
  const CK=(k,l)=>`<label style="font-weight:400"><input type="checkbox" data-k="${k}"> ${l}</label>`;
  const PK=(k,f)=>`<div class="pick" data-p="${k}" data-f="${f}"></div>`;
  setMain(`<h1 class="title">Paramètres du wiki</h1>
  <fieldset><legend>Identité</legend>
    ${F('Nom du wiki',T('name'))}${F('Slogan',T('tagline'))}
    ${F('Page d\'accueil',T('home'),'Titre de la page affichée par le lien « Accueil ».')}
    ${F('Logo (et icône d\'onglet)',PK('logoFile','image'))}
    ${F('Forme du logo',sel('logoShape',{round:'Rond',square:'Carré',none:'Sans cadre'}))}
    ${F('Bandeau d\'en-tête (image derrière le titre)',PK('headerImage','image'))}
  </fieldset>
  <fieldset><legend>Couleurs et thèmes</legend>
    <div class="row"><label>Thèmes prêts à l'emploi</label>${Object.keys(PRESETS).map(k=>`<button class="sec" data-pr="${k}"><span class="pre" style="background:${PRESETS[k].c}"></span> ${k}</button>`).join(' ')}</div>
    <div class="grid2">${F('Couleur principale (liens, boutons)',C('c'))}${F('Fond de page',C('bg'))}${F('Fond du contenu',C('panel'))}${F('Texte',C('text'))}${F('En-tête',C('header'))}${F('Bordures',C('border'))}</div>
    ${F('Transparence du contenu (pour voir l\'image de fond)',N('panelOpacity',0.2,1,0.05,'range'),'Le bouton 🌙 en haut permet à chaque visiteur de passer en mode sombre sur son appareil.')}
  </fieldset>
  <fieldset><legend>Image de fond</legend>
    ${F('Image de fond du site',PK('bgImage','image'))}
    <div class="grid2">${F('Affichage',sel('bgMode',{cover:'Remplir l\'écran',contain:'Ajuster entièrement',center:'Centré, taille réelle',tile:'Mosaïque'}))}${F('Assombrir l\'image',N('bgDim',0,0.85,0.05,'range'))}</div>
    ${CK('bgFixed','Image fixe quand on fait défiler')}
  </fieldset>
  <fieldset><legend>Mise en page et police</legend>
    <div class="grid2">
    ${F('Police du texte',sel('font',FONTS_L()))}${F('Police des titres',sel('titleFont',FONTS_L()))}
    ${F('Effet sur les textes',sel('fontEffect',{none:'Aucun',neon:'Lumineux néon',retro:'Ombre rétro',outline:'Contour'}))}
    ${F('Taille du texte (px)',N('fontSize',11,24))}${F('Largeur max. du site (px, 0 = pleine largeur)',N('width',0,3000,50))}
    ${F('Arrondi des coins (px)',N('radius',0,20))}${F('Menu latéral',sel('sidePos',{left:'À gauche',right:'À droite',hidden:'Masqué'}))}</div>
  </fieldset>
  <fieldset><legend>Effets visuels du wiki</legend>
    <div class="grid2">${F('Ambiance générale',sel('aesthetic',{classic:'Classique',xp:'Fenêtre Windows XP',terminal:'Terminal informatique',retro:'Ordinateur rétro',vaporwave:'Vaporwave'}))}${F('Style des panneaux',sel('wikiPanelStyle',{flat:'Plat',shadow:'Ombre douce',glass:'Verre dépoli',outline:'Contour accentué'}))}${F('Effet de l’en-tête',sel('wikiHeaderFx',{none:'Aucun',glow:'Halo de couleur',gradient:'Dégradé subtil'}))}${F('Style des liens du menu',sel('wikiLinkStyle',{default:'Classique',pill:'Pastilles arrondies'}))}</div>
    <p class="muted">Choisis une ambiance complète (XP, terminal, rétro…) ou garde le style classique. Les couleurs peuvent ensuite être ajustées séparément.</p>
  </fieldset>
  <fieldset><legend>Mini tableau de bord en bas à droite</legend>
    ${CK('siteStatsOn','Afficher les statistiques du wiki')}
    ${F('Capacité de stockage de référence (Mo)',N('statsCapacityMB',0,1000000,100),'Facultatif : indique ici la capacité totale de ton espace Supabase pour calculer un restant estimé. Mets 0 si tu ne connais pas cette capacité. Le poids utilisé est calculé à partir des fichiers du wiki.')}
  </fieldset>
  <fieldset><legend>Polices personnalisées</legend><p class="muted">Importe une police .woff2, .woff, .ttf ou .otf. Elle sera disponible pour le wiki et les profils.</p><div id="fontList"></div><div class="row"><label>Nom affiché</label><input id="fontName" type="text" placeholder="Ex. Ma police"></div><button type="button" class="sec" id="fontAdd">＋ Importer une police</button></fieldset>
  <fieldset><legend>Badges de profil</legend><p class="muted">Crée des badges automatiques (conditions) ou manuels (attribués par un administrateur).</p><div id="badgeList"></div><div class="grid2"><div class="row"><label>Nom du badge</label><input id="badgeName" type="text" placeholder="Contributeur"></div><div class="row"><label>Icône / emoji (si aucune image)</label><input id="badgeIcon" type="text" value="🏅" maxlength="8"></div><div class="row"><label>Couleur</label><input id="badgeColor" type="color" value="#3366cc"></div><div class="row"><label>Image du badge (facultatif)</label><button type="button" class="sec" id="badgeImage">🖼 Importer une image</button> <span id="badgeImageName" class="muted">Aucune image</span><button type="button" class="sec" id="badgeImageClear">Retirer</button><label style="font-weight:400"><input type="checkbox" id="badgeShowName" checked> Afficher le nom à côté de l’image</label></div><div class="row"><label>Attribution</label><select id="badgeMode"><option value="auto">Automatique sous condition</option><option value="manual">Manuelle par un admin</option></select></div></div><div id="badgeCondition" class="grid2"><div class="row"><label>Condition</label><select id="badgeCond"><option value="contributions">Nombre de modifications</option><option value="pages">Nombre de pages modifiées</option><option value="account_days">Ancienneté du compte (jours)</option><option value="profile_bio">Longueur de la bio (caractères)</option><option value="tags">Nombre de centres d’intérêt</option><option value="role">Rôle précis</option></select></div><div class="row"><label>Seuil / valeur</label><input id="badgeValue" type="text" value="10"></div><input type="hidden" id="badgeGameId"><input type="hidden" id="badgeAchievement"></div><button type="button" class="sec" id="badgeAdd">＋ Créer le badge</button></fieldset>
  <fieldset><legend>Menu, bandeau et pied de page</legend>
    ${F('Liens personnalisés dans le menu',`<textarea class="sm" data-k="sidebar" placeholder="Nom affiché|Titre de page ou https://lien&#10;Discord|https://discord.gg/xxx&#10;Règles|Règles"></textarea>`,'Une ligne par lien : nom|cible. La cible est un titre de page ou une adresse https://.')}
    ${F('Titre de cette section du menu',T('sidebarTitle'))}
    <div class="row">${CK('sideBox','Mettre le menu latéral dans un carré (comme le contenu)')}<br>${CK('sideSame','Carré de la même couleur que le fond du contenu')}<br>${CK('sideLinks','Chaque lien du menu dans son propre carré (boutons)')}</div>
    <div class="grid2">${F('Couleur du carré (si différente)',C('sideColor'))}${F('Transparence du carré',N('sideOpacity',0.2,1,0.05,'range'))}</div>
    ${F('Message affiché en haut de toutes les pages',T('notice'),'Laisse vide pour ne rien afficher. Les liens [[Page]] fonctionnent.')}
    <div class="grid2">${F('Couleur du fond du message',C('noticeBg'))}${F('Couleur du texte du message',C('noticeFg'))}</div>
    ${F('Pied de page',T('footer'),'Ex : © 2026 Ma communauté – [[Règles]]')}
  </fieldset>
  <fieldset><legend>Bouton screamer</legend>
    <p class="muted">Ajoute un petit bouton sur le côté de l'écran. Quand quelqu'un clique dessus, ton image s'affiche en plein écran quelques secondes (avec un son si tu en choisis un). Il ne se déclenche jamais tout seul.</p>
    ${CK('scrOn','Afficher le bouton')}
    ${F('Image du screamer',PK('scrImage','image'))}${F('Son (facultatif)',PK('scrSound','audio'))}
    <div class="grid2">${F('Durée d\'affichage (secondes)',N('scrDuration',0.5,15,0.5))}${F('Volume (0 à 1)',N('scrVolume',0,1,0.1,'range'))}
    ${F('Icône du bouton',T('scrIcon'))}${F('Côté de l\'écran',sel('scrSide',{right:'Droite',left:'Gauche'}))}${F('Discrétion du bouton',N('scrOpacity',0.15,1,0.05,'range'))}</div>
    <button class="sec" id="scrTest">Tester</button>
  </fieldset>
  ${can('roles')?`<fieldset><legend>Pop-ups du wiki (administrateur)</legend>
    <p class="muted">Crée des images cliquables qui apparaissent sur les pages du wiki. Choisis leur destination, emplacement, taille, délai et animation. Seuls les administrateurs peuvent les configurer.</p>
    <div id="popupList" class="row"></div>
    <div class="grid2">
      <div class="row"><label>Nom du pop-up</label><input id="popupName" type="text" placeholder="Ex. Annonce spéciale"></div>
      <div class="row"><label>Image</label><button type="button" class="sec" id="popupImagePick">🖼 Choisir une image</button> <span id="popupImageName" class="muted">Aucune image</span></div>
      <div class="row"><label>Destination</label><select id="popupTargetType"><option value="wiki">Page du wiki</option><option value="external">Site extérieur</option></select><input id="popupTarget" type="text" placeholder="Titre de page ou https://exemple.com"></div>
      <div class="row"><label>Emplacement</label><select id="popupPosition"><option value="center">Milieu de l’écran</option><option value="tl">En haut à gauche</option><option value="tr">En haut à droite</option><option value="bl">En bas à gauche</option><option value="br">En bas à droite</option><option value="custom">Position personnalisée (%)</option></select></div>
      <div class="row"><label>Position horizontale X (%)</label><input id="popupX" type="number" min="0" max="100" value="50"></div>
      <div class="row"><label>Position verticale Y (%)</label><input id="popupY" type="number" min="0" max="100" value="50"></div>
      <div class="row"><label>Animation</label><select id="popupAnimation"><option value="none">Aucune (fixe)</option><option value="grow">Grossir / rétrécir</option><option value="move">Bouger horizontalement</option><option value="float">Flotter verticalement</option></select></div>
      <div class="row"><label>Largeur de l’image (px)</label><input id="popupWidth" type="number" min="80" max="900" value="260"></div>
      <div class="row"><label>Délai avant apparition (secondes)</label><input id="popupDelay" type="number" min="0" max="120" value="0"></div>
    </div>
    <label style="font-weight:400"><input type="checkbox" id="popupEnabled" checked> Pop-up activé</label>
    <p><button type="button" class="sec" id="popupAdd">＋ Ajouter le pop-up</button> <button type="button" class="sec" id="popupCancelEdit" hidden>Annuler la modification</button></p>
  </fieldset>`:''}
  <fieldset><legend>Comptes, membres et rôles</legend>
    ${F('Photo de profil par défaut (pour les membres sans photo)',PK('avatarDefault','image'))}
    ${CK('membersShow','Afficher la liste des membres à droite')}
    <p><a class="btn" href="#/special/roles">Gérer les rôles, les permissions et les membres →</a></p>
  </fieldset>
  <fieldset><legend>Émojis personnalisés (chat)</legend><p class="muted">Les membres les utilisent en écrivant :nom: ou via le bouton 😊.</p><div id="emol"></div>
    <div class="row"><input type="text" id="en" placeholder="nom (lettres, chiffres, -)" style="width:200px"> <button class="sec" id="ea">Choisir l’image et ajouter</button></div></fieldset>
  ${can('roles')?`<fieldset><legend>Modules communautaires</legend><p class="muted">L’administrateur choisit quels modules sont visibles par les membres connectés.</p>${CK('musicPublic','Afficher Musique à tous les membres')}${CK('libraryPublic','Afficher Bibliothèque à tous les membres')}${CK('ganghubPublic','Afficher GangHub à tous les membres')}<p class="muted">Choisis une image pour chaque raccourci. Les images seront affichées dans des boutons carrés. Laisse vide pour garder le bouton sans image.</p><div class="grid2">${F('Image du bouton Musique',PK('dockMusicImage','image'))}${F('Image du bouton Bibliothèque',PK('dockLibraryImage','image'))}${F('Image du bouton GangHub',PK('dockGanghubImage','image'))}</div><p class="muted">Si une option est désactivée, seul l’administrateur voit le bouton correspondant.</p></fieldset>`:''}
  <fieldset><legend>GangHub — personnalisation et hôtes</legend>
    <p class="muted">Les réglages visuels et les hôtes sont gérés ici, jamais depuis l’interface publique de GangHub. Les modifications sont sauvegardées avec le bouton général en bas de page.</p>
    <div class="grid2">
      <div class="row"><label>Nom affiché</label><input id="ghSetName" type="text"></div>
      <div class="row"><label>Couleur principale</label><input id="ghSetPrimary" type="color"></div>
      <div class="row"><label>Couleur de fond</label><input id="ghSetBackground" type="color"></div>
      <div class="row"><label>Couleur du texte</label><input id="ghSetText" type="color"></div>
      <div class="row"><label>Couleur des boutons</label><input id="ghSetButton" type="color"></div>
      <div class="row"><label>Largeur des cartes (px)</label><input id="ghSetWidth" type="number" min="150" max="520"></div>
      <div class="row"><label>Colonnes (maximum 8)</label><input id="ghSetColumns" type="number" min="1" max="8"></div>
      <div class="row"><label>Miniatures</label><select id="ghSetThumb"><option value="rounded">Arrondies</option><option value="square">Carrées</option></select></div>
      <div class="row"><label>Lecteur vidéo</label><select id="ghSetPlayer"><option value="standard">Standard</option><option value="compact">Compact</option></select></div>
      <div class="row"><label>Organisation de l’accueil</label><select id="ghSetLayout"><option value="latest">Ajout récent</option><option value="alphabetical">Ordre alphabétique</option></select></div>
    </div>
    <label style="font-weight:400"><input type="checkbox" id="ghSetDescriptions"> Afficher les descriptions des vidéos</label>
    <hr><h3>Gestion des hôtes GangHub</h3>
    <p class="muted">Un hôte est une étiquette d’organisation : son nom ou son adresse ne connecte pas Google. La lecture dépend des permissions de partage Drive de chaque fichier.</p>
    <div class="grid2"><div class="row"><label>Nom de l’hôte</label><input id="ghHostName" type="text" placeholder="Mon Drive principal"></div><div class="row"><label>Adresse Google (facultative)</label><input id="ghHostEmail" type="email" placeholder="exemple@gmail.com"></div></div>
    <button type="button" class="sec" id="ghHostAdd">＋ Ajouter un hôte</button><div id="ghHostList"></div>
  </fieldset>
  <fieldset><legend>CSS personnalisé (avancé)</legend>
    <textarea class="sm" data-k="css" style="min-height:140px" placeholder="/* Ton CSS ici, ex : #main{box-shadow:0 0 20px #000} */"></textarea>
  </fieldset>
  <p><button id="ss" class="big">Enregistrer les paramètres</button> <span class="muted">Les modifications s'affichent en aperçu tout de suite, mais ne sont gardées qu'après « Enregistrer ».</span></p>

  <fieldset><legend>Zone dangereuse</legend><p class="muted">Remet le wiki à zéro (pages et fichiers supprimés sur cet appareil). Fais une sauvegarde avant !</p>
    <button class="dng" id="rst">Réinitialiser le wiki</button></fieldset>`);
  function FONTS_L(){return Object.assign({system:'Système (moderne)',serif:'Serif (Georgia)',mono:'Machine à écrire',comic:'Comic',impact:'Impact',verdana:'Verdana',trebuchet:'Trebuchet'},Object.fromEntries((cfg.customFonts||[]).map(f=>[f.id,f.name+' (importée)'])))}
  const els=[...document.querySelectorAll('#main [data-k]')];
  const setVals=()=>els.forEach(e=>{const v=cfg[e.dataset.k];if(e.type==='checkbox')e.checked=!!v;else e.value=v})
  const collect=()=>{const s=Object.assign({},cfg);els.forEach(e=>{const k=e.dataset.k;s[k]=e.type==='checkbox'?e.checked:(e.type==='number'||e.type==='range')?(Number(e.value)||0):e.value});return s};
  setVals();
  const preview=()=>applySettings(collect());
  els.forEach(e=>e.addEventListener('input',preview));
  document.querySelectorAll('[data-pr]').forEach(b=>b.onclick=()=>{Object.assign(cfg,PRESETS[b.dataset.pr]);cfg.panelOpacity=cfg.panelOpacity;setVals();preview()});
  const rp=el=>{
    const k=el.dataset.p,f=el.dataset.f,n=cfg[k];
    el.innerHTML=`<span class="pv">${n&&fileURLs[n]?thumb(n):''}</span><span class="muted">${esc(n||'aucun')}</span> <button class="sec" data-a="lib">📚 Bibliothèque</button> <button class="sec" data-a="up">⬆ Importer</button>${n?' <button class="sec" data-a="rm">Retirer</button>':''}`;
    el.querySelector('[data-a=lib]').onclick=()=>openLibrary(f,x=>{cfg[k]=x;rp(el);preview()});
    el.querySelector('[data-a=up]').onclick=async()=>{const fs=await pickFiles(f+'/*',false);if(!fs.length)return;const ns=await uploadFiles(fs);if(ns[0]){cfg[k]=ns[0];rp(el);preview()}};
    const rm=el.querySelector('[data-a=rm]');if(rm)rm.onclick=()=>{cfg[k]='';rp(el);preview()};
  };
  document.querySelectorAll('#main .pick').forEach(rp);
  const drawFonts=()=>{$('#fontList').innerHTML=(cfg.customFonts||[]).map(f=>`<div class="chip">🔤 ${esc(f.name)} <small>(${esc(f.file)})</small> <a href="#" data-fontdel="${esc(f.id)}">×</a></div>`).join('')||'<span class="muted">Aucune police importée.</span>';$('#fontList').querySelectorAll('[data-fontdel]').forEach(a=>a.onclick=e=>{e.preventDefault();const f=cfg.customFonts.find(x=>x.id===a.dataset.fontdel);cfg.customFonts=cfg.customFonts.filter(x=>x.id!==a.dataset.fontdel);if(cfg.font===f?.id)cfg.font='system';if(cfg.titleFont===f?.id)cfg.titleFont='serif';refreshFontOptions();setVals();drawFonts();preview()})};drawFonts();
  const refreshFontOptions=()=>{['font','titleFont'].forEach(k=>{const el=document.querySelector(`#main select[data-k="${k}"]`);if(!el)return;const val=el.value;el.innerHTML=Object.entries(FONTS_L()).map(([v,l])=>`<option value="${v}">${l}</option>`).join('');el.value=val})};refreshFontOptions();
  $('#fontAdd').onclick=async()=>{const name=$('#fontName').value.trim();if(!name)return alert('Donne un nom à cette police.');const f=(await pickFiles('.woff,.woff2,.ttf,.otf',false))[0];if(!f)return;if(!/\.(woff2?|ttf|otf)$/i.test(f.name))return alert('Format accepté : WOFF, WOFF2, TTF ou OTF.');const ns=await uploadFiles([f]);if(!ns[0])return;cfg.customFonts=cfg.customFonts||[];const id='font_'+rid();cfg.customFonts.push({id,name,file:ns[0]});$('#fontName').value='';refreshFontOptions();setVals();drawFonts();preview()};
  const drawBadges=()=>{$('#badgeList').innerHTML=(cfg.profileBadges||[]).map(b=>`<div class="chip">${b.image&&fileURLs[b.image]?`<img src="${esc(fileURLs[b.image])}" style="width:24px;height:24px;object-fit:contain;vertical-align:middle">`:esc(b.icon||'🏅')} <b>${esc(b.name)}</b> · ${b.mode==='auto'?'Automatique':'Manuel'} <a href="#" data-bdel="${esc(b.id)}">×</a></div>`).join('')||'<span class="muted">Aucun badge créé.</span>';$('#badgeList').querySelectorAll('[data-bdel]').forEach(a=>a.onclick=e=>{e.preventDefault();const id=a.dataset.bdel;cfg.profileBadges=cfg.profileBadges.filter(b=>b.id!==id);Object.values(db.auth.users).forEach(u=>{u.p.badgesOwned=(u.p.badgesOwned||[]).filter(x=>x!==id);u.p.badgesShow=(u.p.badgesShow||[]).filter(x=>x!==id)});drawBadges()})};drawBadges();
  let newBadgeImage='';$('#badgeImage').onclick=async()=>{const n=await chooseImageName();if(n){newBadgeImage=n;$('#badgeImageName').textContent=n;}};$('#badgeImageClear').onclick=()=>{newBadgeImage='';$('#badgeImageName').textContent='Aucune image'};
  $('#badgeMode').onchange=()=>{$('#badgeCondition').hidden=$('#badgeMode').value==='manual'};$('#badgeAdd').onclick=()=>{const name=$('#badgeName').value.trim();if(!name)return alert('Donne un nom au badge.');cfg.profileBadges=cfg.profileBadges||[];cfg.profileBadges.push({id:'badge_'+rid(),name,icon:$('#badgeIcon').value.trim()||'🏅',image:newBadgeImage,color:$('#badgeColor').value,showName:$('#badgeShowName').checked,mode:$('#badgeMode').value,condition:$('#badgeCond').value,value:$('#badgeValue').value.trim(),gameId:$('#badgeGameId').value.trim(),achievement:$('#badgeAchievement').value.trim(),description:name});newBadgeImage='';$('#badgeImageName').textContent='Aucune image';$('#badgeName').value='';drawBadges()};
  const ghCfg=Object.assign({name:'GangHub',primary:'#e62117',background:'#0f0f0f',text:'#f1f1f1',button:'#272727',cardWidth:260,columns:4,thumbStyle:'rounded',showDescriptions:true,playerStyle:'standard',homeLayout:'latest',hosts:[],videos:[],playlists:[],channels:[]},cfg.ganghub||{});
  ['Name','Primary','Background','Text','Button','Width','Columns','Thumb','Player','Layout','Descriptions'].forEach(k=>{const el=$('#ghSet'+k);if(!el)return;const key={Name:'name',Primary:'primary',Background:'background',Text:'text',Button:'button',Width:'cardWidth',Columns:'columns',Thumb:'thumbStyle',Player:'playerStyle',Layout:'homeLayout',Descriptions:'showDescriptions'}[k];if(el.type==='checkbox')el.checked=!!ghCfg[key];else el.value=ghCfg[key]??'';el.oninput=el.onchange=()=>{ghCfg[key]=el.type==='checkbox'?el.checked:(['cardWidth','columns'].includes(key)?Number(el.value):el.value);};});
  const drawGhHosts=()=>{$('#ghHostList').innerHTML=ghCfg.hosts.map(h=>`<div class="chip"><b>${esc(h.name)}</b> ${h.email?`<small>${esc(h.email)}</small>`:''} <small>ID : ${esc(h.id)}</small> <a href="#" data-ghhost-edit="${esc(h.id)}">Modifier</a> · <a href="#" data-ghhost-del="${esc(h.id)}">Supprimer</a></div>`).join('')||'<span class="muted">Aucun hôte enregistré.</span>';$('#ghHostList').querySelectorAll('[data-ghhost-edit]').forEach(a=>a.onclick=e=>{e.preventDefault();const h=ghCfg.hosts.find(x=>x.id===a.dataset.ghhostEdit);if(!h)return;const n=prompt('Nom de l’hôte :',h.name);if(n===null)return;const em=prompt('Adresse Google (facultative) :',h.email||'');if(em===null)return;if(n.trim()){h.name=n.trim();h.email=em.trim();drawGhHosts()}});$('#ghHostList').querySelectorAll('[data-ghhost-del]').forEach(a=>a.onclick=e=>{e.preventDefault();if(!confirm('Supprimer cet hôte ? Les vidéos associées resteront enregistrées.'))return;ghCfg.hosts=ghCfg.hosts.filter(h=>h.id!==a.dataset.ghhostDel);drawGhHosts()})};
  drawGhHosts();$('#ghHostAdd').onclick=()=>{const name=$('#ghHostName').value.trim();if(!name)return alert('Indique un nom pour cet hôte.');ghCfg.hosts.push({id:'ghhost_'+rid(),name,email:$('#ghHostEmail').value.trim()});$('#ghHostName').value='';$('#ghHostEmail').value='';drawGhHosts()};
  if(can('roles')){
    cfg.popups=Array.isArray(cfg.popups)?cfg.popups:[];
    let popupImage='',popupEditId='';
    const popupList=$('#popupList');
    const resetPopupForm=()=>{popupEditId='';popupImage='';$('#popupName').value='';$('#popupImageName').textContent='Aucune image';$('#popupTargetType').value='wiki';$('#popupTarget').value='';$('#popupPosition').value='center';$('#popupX').value=50;$('#popupY').value=50;$('#popupAnimation').value='none';$('#popupWidth').value=260;$('#popupDelay').value=0;$('#popupEnabled').checked=true;$('#popupAdd').textContent='＋ Ajouter le pop-up';$('#popupCancelEdit').hidden=true;};
    const drawPopups=()=>{popupList.innerHTML=cfg.popups.map(p=>`<div class="chip" style="display:flex;align-items:center;gap:8px;margin:.35rem 0"><b>${esc(p.name||'Pop-up')}</b><small>${p.enabled===false?'Désactivé':'Actif'} · ${esc(p.position||'center')} · ${esc(p.animation||'none')}</small><a href="#" data-pedit="${esc(p.id)}">Modifier</a> · <a href="#" data-pdel="${esc(p.id)}">Supprimer</a></div>`).join('')||'<span class="muted">Aucun pop-up configuré.</span>';
      popupList.querySelectorAll('[data-pedit]').forEach(a=>a.onclick=e=>{e.preventDefault();const p=cfg.popups.find(x=>x.id===a.dataset.pedit);if(!p)return;popupEditId=p.id;popupImage=p.image||'';$('#popupName').value=p.name||'';$('#popupImageName').textContent=popupImage||'Aucune image';$('#popupTargetType').value=p.targetType||'wiki';$('#popupTarget').value=p.target||'';$('#popupPosition').value=p.position||'center';$('#popupX').value=p.x??50;$('#popupY').value=p.y??50;$('#popupAnimation').value=p.animation||'none';$('#popupWidth').value=p.width||260;$('#popupDelay').value=p.delay||0;$('#popupEnabled').checked=p.enabled!==false;$('#popupAdd').textContent='Enregistrer les modifications';$('#popupCancelEdit').hidden=false;});
      popupList.querySelectorAll('[data-pdel]').forEach(a=>a.onclick=e=>{e.preventDefault();if(!confirm('Supprimer ce pop-up ?'))return;cfg.popups=cfg.popups.filter(x=>x.id!==a.dataset.pdel);drawPopups();preview();});
    };
    $('#popupImagePick').onclick=async()=>{const n=await chooseImageName();if(n){popupImage=n;$('#popupImageName').textContent=n;}};
    $('#popupAdd').onclick=()=>{const name=$('#popupName').value.trim()||'Pop-up';const target=$('#popupTarget').value.trim();const type=$('#popupTargetType').value;if(!popupImage||!fileURLs[popupImage])return alert('Choisis une image disponible dans la bibliothèque.');if(!target)return alert('Indique une destination.');if(type==='external'&&!/^https?:\/\//i.test(target))return alert('Le lien externe doit commencer par http:// ou https://');const item={id:popupEditId||'popup_'+rid(),name,image:popupImage,targetType:type,target,position:$('#popupPosition').value,x:Number($('#popupX').value)||50,y:Number($('#popupY').value)||50,animation:$('#popupAnimation').value,width:Number($('#popupWidth').value)||260,delay:Number($('#popupDelay').value)||0,enabled:$('#popupEnabled').checked};if(popupEditId){const i=cfg.popups.findIndex(x=>x.id===popupEditId);if(i>=0)cfg.popups[i]=item;}else cfg.popups.push(item);resetPopupForm();drawPopups();preview();};
    $('#popupCancelEdit').onclick=resetPopupForm;
    drawPopups();
  }
  emoManage();
  $('#scrTest').onclick=()=>{const old=db.settings;db.settings=collect();screamer();db.settings=old};
  $('#ss').onclick=()=>{
    const s=collect();s.ganghub=ghCfg;s.sidebar=s.sidebar.trim();s.customFonts=cfg.customFonts||[];s.profileBadges=cfg.profileBadges||[];s.musicAlbums=cfg.musicAlbums||[];s.popups=cfg.popups||[];db.settings=s;touchSettings();applySettings();buildSideCustom();renderPopups();alert('Paramètres enregistrés !');
  };
  $('#rst').onclick=async()=>{if(confirm('Tout effacer ?')&&confirm('Vraiment sûr ?')){
    const ka=db.auth,ke=db.emojis;db=fresh();db.auth=ka;db.emojis=ke;save();await clearFiles();   // on garde les comptes lors d'une réinitialisation
    await loadMaps();buildSideCustom();applySettings();location.hash='#/';route()}};
}

/* ---------- Routage ---------- */
// Routeur : lit l'adresse (#/...) et affiche la bonne vue (bloqué si non connecté)
function route(){
  if(!ready||!uid)return;   // pas de contenu sans connexion
  if(pendingPull&&!editing()){pendingPull=false;pull().then(()=>{buildSideCustom();chrome();if(!editing())route()})}   // données reçues pendant une édition
  pageBg=null;msgRedraw=null;applySettings();chrome();renderSiteStats();
  const h=decodeURIComponent(location.hash.replace(/^#\/?/,''));
  const [a,...rest]=h.split('/');const arg=rest.join('/');
  if(!h)return viewPage(home());
  if(a==='wiki')return viewPage(norm(arg)||home());
  if(a==='edit')return editPage(norm(arg));
  if(a==='history')return historyPage(norm(arg));
  if(a==='special')return special(arg);
  if(a==='user')return profilePage(arg);
  if(a==='messages')return messagesPage(arg);
  if(a==='search')return searchPage(arg);
  viewPage(norm(h));
}
// Résultats de recherche
function searchPage(q){
  const ql=q.toLowerCase();
  const res=Object.keys(db.pages).map(k=>{const tx=db.pages[k].text,i=tx.toLowerCase().indexOf(ql),ti=k.toLowerCase().includes(ql);
    return (i>=0||ti)?{k,sn:i>=0?tx.slice(Math.max(0,i-40),i+80):'',ti}:null}).filter(Boolean).sort((a,b)=>b.ti-a.ti);
  setMain(`<h1 class="title">Recherche : « ${esc(q)} »</h1>`+(res.length?res.map(r=>`<p><a href="#/wiki/${slug(r.k)}"><b>${esc(r.k)}</b></a><br><span class="muted">${esc(r.sn)}…</span></p>`).join(''):`<p>Aucun résultat.</p><p><a class="new" href="#/edit/${slug(norm(q))}">Créer la page « ${esc(norm(q))} »</a></p>`));
}
window.addEventListener('hashchange',route);
document.addEventListener('click',e=>{
  const t=e.target.closest('[data-tg]');
  if(t){e.preventDefault();const ol=t.parentNode.querySelector('ol');const hd=ol.style.display==='none';ol.style.display=hd?'':'none';t.textContent=hd?'masquer':'afficher';return}
  const a=e.target.closest('[data-sc]');if(a){e.preventDefault();document.getElementById(a.dataset.sc).scrollIntoView({behavior:'smooth'})}
});
$('#search').onsubmit=e=>{e.preventDefault();const q=$('#q').value.trim();if(q)location.hash='#/search/'+encodeURIComponent(q)};

/* ---------- Sauvegardes / partage ---------- */
$('#exp').onclick=async e=>{
  e.preventDefault();if(!can('backup'))return denied();const bz=busy('Création de la sauvegarde…');
  try{download(await bundleBlob({prog:bz.set}),'wiki-sauvegarde-'+new Date().toISOString().slice(0,10)+'.json')}
  catch(x){alert('Échec de la sauvegarde : '+x.message)}finally{bz.done()}
};
$('#exph').onclick=async e=>{
  e.preventDefault();if(!can('backup'))return denied();
  let total=0,vid=0;
  Object.keys(fileSizes).forEach(n=>{total+=fileSizes[n];if((fileTypes[n]||'').startsWith('video'))vid+=fileSizes[n]});
  let skipVideo=false;
  if(total>60*1048576){
    if(!confirm('Tes fichiers pèsent '+fmtSize(total)+'. Intégrés dans un fichier HTML, ils le rendraient énorme et pourraient faire planter l\'ordinateur de ceux qui l\'ouvrent.\n\nOK = exporter le HTML SANS les vidéos\nAnnuler = ne rien exporter (utilise plutôt « Exporter (sauvegarde .json) », prévu pour les gros fichiers)'))return;
    skipVideo=true;
    if(total-vid>150*1048576){alert('Même sans les vidéos, les images et les sons pèsent '+fmtSize(total-vid)+' : trop lourd pour un fichier HTML. Utilise « Exporter (sauvegarde .json) ».');return}
  }
  const bz=busy('Création du fichier à partager…');
  try{
    const c=document.documentElement.cloneNode(true);
    c.querySelector('#main').innerHTML='';c.querySelector('#logo').innerHTML='';c.querySelector('#notice').innerHTML='';c.querySelector('#footer').innerHTML='';c.querySelector('#sideCustom').innerHTML='';c.querySelector('#scrOv').innerHTML='';c.querySelector('#members').innerHTML='';c.querySelector('#me').innerHTML='';c.querySelector('#auth').innerHTML='';
    const MK='@@EM'+'BED@@';
    c.querySelector('#embedded').textContent=MK;
    const html='<!DOCTYPE html>\n'+c.outerHTML,k=html.indexOf(MK);
    const js=await bundleBlob({html:true,filter:skipVideo?(n=>!(fileTypes[n]||'').startsWith('video')):null,prog:bz.set});
    download(new Blob([html.slice(0,k),js,html.slice(k+MK.length)],{type:'text/html'}),'wiki-a-partager.html');
  }catch(x){alert('Échec : '+x.message)}finally{bz.done()}
};
$('#imp').onclick=e=>{e.preventDefault();if(!can('backup'))return denied();$('#impfile').click()};
$('#impfile').onchange=async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;
  const bz=busy('Lecture de la sauvegarde…');let d;
  try{d=await readBackup(f,bz.set)}catch(x){bz.done();return alert('Fichier invalide : '+x.message)}
  bz.done();
  if(!confirm('Remplacer le wiki actuel par cette sauvegarde ?'))return;
  const b2=busy('Restauration…');
  try{
    db=ensure({settings:d.settings,pages:d.pages,auth:db.auth,emojis:db.emojis});
    await clearFiles();const ns=Object.keys(d.files);let k=0;
    for(const n of ns){await rawPut(n,d.files[n].blob);b2.set(++k/ns.length)}
    await loadMaps();
    save();buildSideCustom();applySettings();location.hash='#/';route();
  }catch(x){alert('Erreur pendant la restauration : '+x.message)}finally{b2.done()}
};

/* ---------- Fusion de plusieurs sauvegardes ---------- */
// Lit un fichier de sauvegarde (.json ou .html)
async function readBackup(f,prog){
  let d;
  if(/\.html?$/i.test(f.name)){
    if(f.size>200*1048576)throw new Error('fichier HTML trop gros pour être lu sans risque');
    const m=(await f.text()).match(/<script id="embedded" type="application\/json">([\s\S]*?)<\/script>/);
    if(!m||!m[1].trim())throw new Error('aucune donnée de wiki dans ce fichier');
    d=JSON.parse(m[1].trim());
    const fl={};
    for(const n in (d.files||{})){try{const b=entryToBlob(d.files[n]);fl[n]={blob:b,type:b.type}}catch(e){}}
    d.files=fl;
  }else d=await parseBackup(f,{prog});
  if(!d||typeof d.pages!=='object'||!d.pages)throw new Error('format non reconnu');
  d.files=d.files||{};
  Object.keys(d.pages).forEach(t=>{
    const p=d.pages[t];
    if(!p||typeof p.text!=='string'){delete d.pages[t];return}
    if(!Array.isArray(p.history)||!p.history.length)p.history=[{ts:f.lastModified||Date.now(),summary:'Import',text:p.text}];
    p.history.sort((a,b)=>b.ts-a.ts);
  });
  return d;
}
async function sameBytes(a,b){
  if(a.size!==b.size)return false;
  const CH=4194304;
  for(let p=0;p<a.size;p+=CH){
    const [x,y]=await Promise.all([a.slice(p,p+CH).arrayBuffer(),b.slice(p,p+CH).arrayBuffer()]);
    const u=new Uint8Array(x),v=new Uint8Array(y);
    for(let i=0;i<u.length;i++)if(u[i]!==v[i])return false;
  }
  return true;
}
// Prépare la fusion des pages de plusieurs sauvegardes
function planPages(srcs){
  const all=[{name:'Ce wiki',pages:db.pages},...srcs.map(s=>({name:s.name,pages:s.data.pages}))];
  const titles=new Set();all.forEach(a=>Object.keys(a.pages).forEach(t=>titles.add(t)));
  const plan={pages:{},added:[],updated:[],conflicts:[]};
  titles.forEach(t=>{
    const vers=all.filter(a=>a.pages[t]).map(a=>({name:a.name,p:a.pages[t]}));
    const ets=v=>(t===home()||t==='Accueil')&&v.p.history.length===1&&v.p.history[0].summary==='Création'&&/^Bienvenue sur ce wiki vierge\./.test(v.p.text)?0:v.p.history[0].ts;
    vers.sort((x,y)=>ets(y)-ets(x));
    const win=vers[0];let hist=[];
    vers.forEach(v=>{hist=mergeHist(hist,v.p.history)});
    const wset=new Set(win.p.history.map(r=>r.ts)),others=[];
    vers.slice(1).forEach(v=>{
      if(v.p.text===win.p.text||ets(v)===0)return;
      const vset=new Set(v.p.history.map(r=>r.ts));
      if([...wset].some(x=>!vset.has(x))&&[...vset].some(x=>!wset.has(x))&&!others.some(o=>o.text===v.p.text))
        others.push({name:v.name,text:v.p.text,ts:v.p.history[0].ts});
    });
    plan.pages[t]={text:win.p.text,history:hist};
    const local=db.pages[t];
    if(!local)plan.added.push(t);else if(local.text!==win.p.text)plan.updated.push(t);
    if(others.length)plan.conflicts.push({t,win:win.name,others});
  });
  plan.updated=plan.updated.filter(t=>!plan.conflicts.some(c=>c.t===t));
  return plan;
}
// Prépare la fusion des fichiers (doublons ignorés, noms en conflit renommés)
async function planFiles(srcs){
  const known=new Map();
  for(const n of Object.keys(fileURLs))known.set(n,null);
  const getB=async k=>{
    const cached=known.get(k);if(cached)return cached;
    const r=await fetch(await getPlayableFileURL(k));if(!r.ok)throw new Error('Impossible de lire le fichier distant '+k);
    return r.blob();
  };
  const uq=n=>{if(!known.has(n))return n;const m=n.match(/^(.*?)(\.[^.]*)?$/);let i=2,c;do{c=m[1]+' ('+(i++)+')'+(m[2]||'')}while(known.has(c));return c};
  const fp={add:[],dup:0,renamed:[]};
  for(const s of srcs){
    const files=s.data.files||{};
    for(const n of Object.keys(files)){
      const b=files[n]&&files[n].blob;if(!b)continue;
      if(!known.has(n)){known.set(n,b);fp.add.push({n,b,from:s.name});continue}
      if(await sameBytes(await getB(n),b)){fp.dup++;continue}
      let same=false;
      for(const [k,v] of known){if(k!==n&&(v?v.size:fileSizes[k])===b.size&&await sameBytes(await getB(k),b)){same=true;break}}
      if(same){fp.dup++;continue}
      const nn=uq(n);known.set(nn,b);fp.add.push({n:nn,b,from:s.name});fp.renamed.push({from:s.name,old:n,nn});
    }
  }
  return fp;
}
// Applique la fusion préparée
async function applyMerge(srcs,plan,fp,opt){
  if(opt.backup){
    download(await bundleBlob({}),'wiki-avant-fusion-'+new Date().toISOString().slice(0,10)+'.json');
  }
  Object.keys(plan.pages).forEach(t=>{
    db.pages[t]=plan.pages[t];
  });
  if(opt.copies)plan.conflicts.forEach(c=>c.others.forEach(o=>{
    const lab=o.name==='Ce wiki'?'ma version':'version de '+o.name.replace(/\.[^.]+$/,'');
    let nt=norm(c.t+' ('+lab+')'),i=2;while(db.pages[nt])nt=norm(c.t+' ('+lab+' '+(i++)+')');
    db.pages[nt]={text:o.text,history:[{ts:o.ts,summary:'Version conservée lors d\'une fusion',text:o.text}]};
  }));
  for(const f of fp.add){
    await rawPut(f.n,f.b);
  }
  if(opt.settingsFrom>=0){db.settings=Object.assign({},DEF,srcs[opt.settingsFrom].data.settings||{});}
  else if(norm(db.settings.home||'Accueil')==='Accueil'){
    const hs=srcs.find(s=>s.data.settings&&s.data.settings.home&&norm(s.data.settings.home)!=='Accueil');
    if(hs){db.settings.home=hs.data.settings.home;}
  }
  save();buildSideCustom();applySettings();route();
}
// Fenêtre de confirmation de la fusion
function showMergeModal(srcs,errs,plan,fp){
  const ov=document.createElement('div');ov.className='modal';
  const lst=(a,n=25)=>a.slice(0,n).map(esc).join(', ')+(a.length>n?' … (+'+(a.length-n)+')':'');
  const nothing=!plan.added.length&&!plan.updated.length&&!plan.conflicts.length&&!fp.add.length;
  ov.innerHTML=`<div class="mbox"><div class="mh"><b>Fusion de ${srcs.length} sauvegarde${srcs.length>1?'s':''} avec ce wiki</b></div>
  ${errs.length?`<p class="red">Fichiers ignorés : ${errs.map(esc).join(' ; ')}</p>`:''}
  <table class="list">${srcs.map(s=>`<tr><td>${esc(s.name)}</td><td class="muted">${Object.keys(s.data.pages).length} pages, ${Object.keys(s.data.files||{}).length} fichiers</td></tr>`).join('')}</table>
  <h3>Ce qui va se passer</h3>
  ${nothing?'<p>Rien de nouveau : ton wiki contient déjà tout.</p>':''}
  <ul>
   <li><b>${plan.added.length}</b> page(s) nouvelle(s) ajoutée(s)${plan.added.length?' : '+lst(plan.added):''}</li>
   <li><b>${plan.updated.length}</b> page(s) remplacée(s) par une version plus récente${plan.updated.length?' : '+lst(plan.updated):''}</li>
   <li><b>${plan.conflicts.length}</b> page(s) modifiée(s) séparément des deux côtés : la version la plus récente est gardée, l'autre reste dans l'historique${plan.conflicts.length?' : '+lst(plan.conflicts.map(c=>c.t)):''}</li>
   <li><b>${fp.add.length}</b> fichier(s) ajouté(s), <b>${fp.dup}</b> doublon(s) identique(s) ignoré(s)</li>
   ${fp.renamed.length?`<li>Fichiers de même nom mais différents (le tien est gardé, l'autre ajouté sous un nouveau nom) : ${lst(fp.renamed.map(r=>r.old+' → '+r.nn+' ('+r.from+')'))}</li>`:''}
  </ul>
  <div class="row"><label>Apparence du wiki (couleurs, fond, logo…)</label><select id="mset"><option value="-1">Garder mon apparence actuelle</option>${srcs.map((s,i)=>s.data.settings?`<option value="${i}">Prendre celle de ${esc(s.name)}</option>`:'').join('')}</select></div>
  <div class="row"><label style="font-weight:400"><input type="checkbox" id="mbk" checked> Télécharger d'abord une sauvegarde de mon wiki actuel (recommandé)</label><br>
  <label style="font-weight:400"><input type="checkbox" id="mcf"> Pour les pages modifiées des deux côtés, créer aussi une page à part avec l'autre version</label></div>
  <p class="muted">Une sauvegarde ne garde pas la trace des suppressions : une page supprimée chez toi reviendra si elle existe dans un des fichiers.</p>
  <button id="mgo">Fusionner</button> <button class="sec" id="mno">Annuler</button></div>`;
  document.body.appendChild(ov);
  ov.querySelector('#mno').onclick=()=>ov.remove();
  ov.addEventListener('click',e=>{if(e.target===ov)ov.remove()});
  ov.querySelector('#mgo').onclick=async()=>{
    const b=ov.querySelector('#mgo');b.disabled=true;b.textContent='Fusion…';
    try{
      await applyMerge(srcs,plan,fp,{backup:ov.querySelector('#mbk').checked,copies:ov.querySelector('#mcf').checked,settingsFrom:+ov.querySelector('#mset').value});
      ov.remove();alert('Fusion terminée : '+plan.added.length+' page(s) ajoutée(s), '+plan.updated.length+' mise(s) à jour, '+plan.conflicts.length+' conflit(s), '+fp.add.length+' fichier(s) ajouté(s).');
    }catch(x){b.disabled=false;b.textContent='Fusionner';alert('Erreur pendant la fusion : '+x.message)}
  };
}
$('#mrg').onclick=async e=>{
  e.preventDefault();if(!can('backup'))return denied();
  const fs=await pickFiles('.json,.html,.htm,application/json,text/html',true);if(!fs.length)return;
  const srcs=[],errs=[];
  const bz=busy('Lecture des sauvegardes…');let plan,fp;
  try{
    for(let q=0;q<fs.length;q++){const f=fs[q];try{srcs.push({name:f.name,data:await readBackup(f,p=>bz.set((q+p)/fs.length))})}catch(x){errs.push(f.name+' ('+x.message+')')}}
    if(srcs.length){plan=planPages(srcs);fp=await planFiles(srcs)}
  }finally{bz.done()}
  if(!srcs.length)return alert('Aucun fichier valide.\n'+errs.join('\n'));
  showMergeModal(srcs,errs,plan,fp);
};

initMusicPlayer();
document.addEventListener('DOMContentLoaded',()=>init().catch(e=>{$('#main').innerHTML='<p class="red">Impossible de charger le wiki depuis Supabase : '+esc(e.message||e)+'</p>'}));
