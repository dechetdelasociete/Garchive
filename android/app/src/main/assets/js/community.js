/* Garchive — modules communautaires sécurisés. Requiert la migration SQL et l'Edge Function community-api. */
(()=>{
'use strict';
const defaults={gamesEnabled:true,pdEnabled:true,gamesName:'Jeux',pdName:'PDMarket',gamesIcon:'♟',pdIcon:'◉',gamesPublic:true,pdPublic:true,gamesRoles:[],pdRoles:[],forceOpaquePages:false};
const cfg=()=>Object.assign({},defaults,db&&db.settings&&db.settings.community||{});
const meUser=()=>db&&db.auth&&db.auth.users&&db.auth.users[uid];
const isAdmin=()=>!!(meUser()&&roleOf(meUser())&&roleOf(meUser()).admin);
const eh=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uname=id=>(db&&db.auth&&db.auth.users&&db.auth.users[id]&&db.auth.users[id].pseudo)||'Membre';
const allowed=k=>{const c=cfg(),role=meUser()&&meUser().role;return isAdmin()||(c[k+'Enabled']!==false&&(c[k+'Public']||(c[k+'Roles']||[]).includes(role)))};
let state=null,loading=null,channel=null,refreshTimer=null,activeMatchId=null;
async function api(action,args){if(!sb)throw Error('Connexion Supabase indisponible.');const r=await sb.functions.invoke('community-api',{body:Object.assign({action},args||{})});if(r.error){let m=r.error.message||'Erreur serveur';try{const b=await r.error.context.json();if(b.error)m=b.error}catch(_){}throw Error(m)}if(r.data&&r.data.error)throw Error(r.data.error);return r.data||{}}
async function load(force){if(loading&&!force)return loading;loading=api('state').then(x=>(state=x)).finally(()=>loading=null);return loading}
const date=s=>{try{return new Date(s).toLocaleString('fr-FR',{dateStyle:'short',timeStyle:'short'})}catch(_){return ''}};
const percent=(n,t)=>t?Math.round(n*100/t):0;
function dock(){const d=document.getElementById('gangDock');if(!d||!db||!db.settings)return;const c=cfg();[['games','games','games'],['pd','pd','pdmarket']].forEach(a=>{const k=a[0],id='community-'+k+'-toggle';let b=document.getElementById(id);if(!b){b=document.createElement('button');b.id=id;b.type='button';b.innerHTML='<span class="dock-label"></span>';b.onclick=()=>go('#/'+a[2]);d.appendChild(b)}const role=meUser()&&meUser().role;b.hidden=!(c[k+'Enabled']&&(c[k+'Public']||(c[k+'Roles']||[]).includes(role)||isAdmin()));b.querySelector('.dock-label').textContent=(c[k+'Icon']||'')+' '+(c[k+'Name']||k)})}
const baseApply=applySettings;
applySettings=function(s){baseApply(s);const c=cfg();if(c.forceOpaquePages){const st=document.documentElement.style,root=getComputedStyle(document.documentElement);st.setProperty('--panel',root.getPropertyValue('--ps').trim()||'#fff');['--hdr','--sidebg'].forEach(k=>{const v=root.getPropertyValue(k).trim(),m=v.match(/rgba?\(\s*([\d.]+)[, ]+([\d.]+)[, ]+([\d.]+)/i);st.setProperty(k,m?'rgb('+m[1]+' '+m[2]+' '+m[3]+' / 1)':(v||'#fff'))})}dock()};
const baseProfile=profilePage;
profilePage=function(arg){baseProfile(arg);const a=arg.split('/');if(a[1]==='edit')return;const id=a[0];load().then(x=>{const p=(x.profiles||[]).find(v=>v.user_id===id),card=document.querySelector('#main .pcard .pidentity');if(!p||!card)return;if(!card.querySelector('.community-elo'))card.insertAdjacentHTML('beforeend','<div class="community-elo"><span>♟ ELO</span><b>'+(Number(p.chess_elo)||1000)+'</b></div>');if(p.best_prediction&&!document.querySelector('#main .pd-best'))document.querySelector('#main .pcard .pbody').insertAdjacentHTML('beforeend','<section class="pd-best"><small>MON MEILLEUR PARI</small><b>'+eh(p.best_prediction.title)+'</b><span>'+eh(p.best_prediction.option)+'</span></section>')}).catch(e=>console.warn(e))};
const baseRoute=route;
route=function(){const h=decodeURIComponent(location.hash.replace(/^#\/?/,'')).split('?')[0];if(h==='games'){activeMatchId=null;return games()}if(h==='pdmarket'){activeMatchId=null;return market()}baseRoute()};
window.removeEventListener('hashchange',baseRoute);window.addEventListener('hashchange',route);
function errorBox(e){const n=document.querySelector('#main .community-error');if(n)n.textContent=e.message||String(e);else alert(e.message||String(e))}
function loadingPage(t){setMain('<h1 class="title">'+eh(t)+'</h1><p class="muted">Chargement…</p>')}
function sendChatInvite(target,id){if(typeof startDM!=='function')return;startDM(target).then(()=>{const c=Object.values(db.auth.convs||{}).find(v=>v.type==='dm'&&v.members.includes(uid)&&v.members.includes(target));if(!c)return;c.msgs.push({id:rid(),from:uid,ts:Date.now(),text:'♟ Invitation à une partie d’échecs Garchive. Ouvre Jeux pour accepter ou refuser (invitation '+id+').' });c.read[uid]=Date.now();save()}).catch(console.warn)}
async function games(){
 if(!allowed('games'))return setMain('<h1 class="title">Jeux</h1><p>Section désactivée ou accès non autorisé.</p>');
 loadingPage(cfg().gamesName);
 try{
 const x=await load(true),inv=x.invites||[],matches=x.matches||[],profiles=x.profiles||[];
 const incoming=inv.filter(v=>v.to_user===uid&&v.status==='pending'),outgoing=inv.filter(v=>v.from_user===uid&&v.status==='pending');
 const active=matches.filter(v=>v.status==='active'),history=matches.filter(v=>v.status==='finished');
 const ranking=profiles.slice().sort((a,b)=>(b.chess_elo||1000)-(a.chess_elo||1000));
 let h='<h1 class="title">♟ '+eh(cfg().gamesName)+'</h1><p class="muted">Parties d’échecs entre membres. Une victoire rapporte 100 points ELO.</p>';
 h+='<section class="community-panel"><h2>Défier un membre</h2><div class="community-inline"><select id="chessTarget"><option value="">Choisir un membre…</option>'+Object.values(db.auth.users).filter(u=>u.id!==uid).sort((a,b)=>a.pseudo.localeCompare(b.pseudo,'fr')).map(u=>'<option value="'+eh(u.id)+'">'+eh(u.pseudo)+'</option>').join('')+'</select><button id="chessInvite">Inviter via Chaturbate</button></div><p class="community-error"></p></section>';
 h+='<div class="community-columns"><section class="community-panel"><h2>Invitations reçues</h2>'+(incoming.map(v=>'<div class="community-line"><span>'+eh(v.from_name||uname(v.from_user))+' te défie</span><button data-accept="'+v.id+'">Accepter</button><button class="sec" data-decline="'+v.id+'">Refuser</button></div>').join('')||'<p class="muted">Aucune invitation.</p>')+'</section><section class="community-panel"><h2>Invitations envoyées</h2>'+(outgoing.map(v=>'<p>'+eh(v.to_name||uname(v.to_user))+' · En attente</p>').join('')||'<p class="muted">Aucune invitation.</p>')+'</section></div>';
 h+='<section class="community-panel"><h2>Parties en cours</h2>'+(active.map(v=>'<div class="community-line"><span>'+eh(v.white_name)+' (blancs) contre '+eh(v.black_name)+' (noirs)</span><button data-match="'+v.id+'">Ouvrir</button></div>').join('')||'<p class="muted">Aucune partie.</p>')+'</section>';
 h+='<div class="community-columns"><section class="community-panel"><h2>Classement ELO</h2>'+(ranking.map((v,i)=>'<div class="community-line"><span>'+(i+1)+'. '+eh(v.pseudo||uname(v.user_id))+'</span><b>'+(v.chess_elo||1000)+'</b></div>').join('')||'<p class="muted">Classement en attente des premières parties.</p>')+'</section><section class="community-panel"><h2>Historique</h2>'+(history.slice(0,20).map(v=>'<p>'+eh(v.white_name)+' – '+eh(v.black_name)+' · '+eh(v.result||'Nulle')+' · '+date(v.finished_at)+'</p>').join('')||'<p class="muted">Aucune partie terminée.</p>')+'</section></div>';
 setMain(h);
 document.getElementById('chessInvite').onclick=async()=>{const target=document.getElementById('chessTarget').value;if(!target)return;try{const r=await api('invite_chess',{target_user:target});sendChatInvite(target,r.invite.id);await load(true);games()}catch(e){errorBox(e)}};
 document.querySelectorAll('[data-accept],[data-decline]').forEach(b=>b.onclick=async()=>{try{await api('respond_invite',{invite_id:b.dataset.accept||b.dataset.decline,accept:b.hasAttribute('data-accept')});await load(true);games()}catch(e){errorBox(e)}});
 document.querySelectorAll('[data-match]').forEach(b=>b.onclick=()=>board(b.dataset.match));
 }catch(e){setMain('<h1 class="title">Jeux</h1><p class="community-error">'+eh(e.message)+'</p><p class="muted">Installe la migration SQL et déploie community-api dans Supabase.</p>')}
}
const glyph={K:'♔',Q:'♕',R:'♖',B:'♗',N:'♘',P:'♙',k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'};
function pieces(fen){const out=[];fen.split(' ')[0].split('/').forEach(row=>{for(const c of row){if(/[1-8]/.test(c)){for(let i=0;i<Number(c);i++)out.push('')}else out.push(glyph[c]||'')}});return out}
async function board(id){
 activeMatchId=id;
 try{
 const x=await load(true),m=x.matches.find(v=>v.id===id);if(!m)return games();
 const white=m.white_user===uid,turn=m.fen.split(' ')[1]==='w'?m.white_user:m.black_user,op=white?m.black_name:m.white_name;
 let selected=null,legal=[];
 const draw=()=>{const a=pieces(m.fen),el=document.getElementById('chessBoard');if(!el)return;const order=white?[...Array(64).keys()]:[...Array(64).keys()].reverse();el.innerHTML=order.map(i=>'<button class="chess-square '+((Math.floor(i/8)+i%8)%2?'dark ':'')+(selected===i?'selected ':'')+(legal.some(v=>v.to===String.fromCharCode(97+i%8)+(8-Math.floor(i/8)))?'legal':'')+'" data-square="'+i+'">'+(a[i]||'')+'</button>').join('');el.querySelectorAll('[data-square]').forEach(b=>b.onclick=()=>tap(Number(b.dataset.square)));const s=document.getElementById('chessStatus');if(s)s.textContent=m.status==='finished'?'Partie terminée · '+(m.result||'Nulle'):(turn===uid?'À toi de jouer.':'En attente du coup adverse…')};
 setMain('<h1 class="title">♟ '+eh(m.white_name)+' contre '+eh(m.black_name)+'</h1><p class="muted">Tu joues les '+(white?'blancs':'noirs')+' · Adversaire : '+eh(op)+'</p><div class="community-chess-layout"><div><div id="chessBoard" class="chess-board"></div><p id="chessStatus" class="muted"></p></div><aside class="community-panel"><h2>Partie</h2><p>Statut : '+(m.status==='active'?'En cours':'Terminée')+'</p><p>Coups : '+eh(m.pgn||'Aucun')+'</p>'+(m.status==='active'?'<button class="dng" id="chessResign">Abandonner</button>':'')+'<button class="sec" id="backGames">← Retour</button></aside></div>');
 document.getElementById('backGames').onclick=()=>{activeMatchId=null;games()};
 const resign=document.getElementById('chessResign');if(resign)resign.onclick=async()=>{if(!confirm('Abandonner cette partie ?'))return;try{await api('resign',{match_id:id});await load(true);board(id)}catch(e){alert(e.message)}};
 async function tap(i){if(m.status!=='active'||turn!==uid)return;const to=String.fromCharCode(97+i%8)+(8-Math.floor(i/8));if(selected===null){if(!pieces(m.fen)[i])return;try{const r=await api('legal_moves',{match_id:id,square:to});selected=i;legal=r.moves||[];draw()}catch(e){alert(e.message)}return}const from=String.fromCharCode(97+selected%8)+(8-Math.floor(selected/8));if(selected===i){selected=null;legal=[];draw();return}if(!legal.some(v=>v.to===to)){selected=null;legal=[];draw();return}try{let promotion='q';if((to.endsWith('8')||to.endsWith('1'))&&['♙','♟'].includes(pieces(m.fen)[selected])){promotion=(prompt('Promotion : q (dame), r (tour), b (fou), n (cavalier)','q')||'q').toLowerCase();if(!['q','r','b','n'].includes(promotion))promotion='q'}await api('move',{match_id:id,from,to,promotion});selected=null;legal=[];await load(true);board(id)}catch(e){alert(e.message);selected=null;legal=[];await load(true);board(id)}}
 draw();
 }catch(e){setMain('<h1 class="title">Partie</h1><p class="community-error">'+eh(e.message)+'</p><button id="backGames">Retour</button>');document.getElementById('backGames').onclick=games}
}
async function market(){
 if(!allowed('pd'))return setMain('<h1 class="title">PDMarket</h1><p>Section désactivée ou accès non autorisé.</p>');
 loadingPage(cfg().pdName);
 try{
 const x=await load(true),polls=x.polls||[];
 let h='<h1 class="title">◉ '+eh(cfg().pdName)+'</h1><p class="muted">Prédictions communautaires, sans argent ni mise.</p><section class="community-panel"><h2>Créer une proposition</h2><input id="pdTitle" maxlength="180" placeholder="Question ou proposition"><textarea id="pdOptions" rows="4" placeholder="Une option par ligne (2 à 8 options)"></textarea><button id="pdCreate">Publier</button><p class="community-error"></p></section>';
 h+='<div class="pd-list">'+(polls.filter(p=>p.status==='open').map(p=>pollHtml(p)).join('')||'<p class="muted">Aucune proposition ouverte.</p>')+'</div><section class="community-panel"><h2>Propositions terminées</h2>'+(polls.filter(p=>p.status==='closed').map(p=>pollHtml(p)).join('')||'<p class="muted">Aucune.</p>')+'</section>';
 setMain(h);
 document.getElementById('pdCreate').onclick=async()=>{const title=document.getElementById('pdTitle').value.trim(),options=document.getElementById('pdOptions').value.split('\n').map(v=>v.trim()).filter(Boolean);try{await api('create_poll',{title,options});await load(true);market()}catch(e){errorBox(e)}};
 document.querySelectorAll('[data-vote]').forEach(b=>b.onclick=async()=>{try{await api('vote',{poll_id:b.dataset.poll,option_id:b.dataset.vote});await load(true);market()}catch(e){errorBox(e)}});
 document.querySelectorAll('[data-resolve]').forEach(b=>b.onclick=async()=>{const s=document.getElementById('winner_'+b.dataset.resolve);try{await api('resolve_poll',{poll_id:b.dataset.resolve,option_id:s.value});await load(true);market()}catch(e){errorBox(e)}});
 }catch(e){setMain('<h1 class="title">PDMarket</h1><p class="community-error">'+eh(e.message)+'</p><p class="muted">Installe la migration SQL et déploie community-api dans Supabase.</p>')}
}
function pollHtml(p){
 const votes=p.votes||[],total=votes.length,mine=votes.find(x=>x.user_id===uid),my=mine&&mine.option_id;
 const counts=(p.options||[]).map(o=>({option:o,count:votes.filter(v=>v.option_id===o.id).length}));
 const max=counts.reduce((n,x)=>Math.max(n,x.count),0);
 let h='<article class="community-panel"><h2>'+eh(p.title)+'</h2><p class="muted">Proposition de '+eh(uname(p.author_id))+' · '+total+' vote(s) · '+date(p.created_at)+'</p>';
 counts.forEach(({option,count})=>{
  const list=votes.filter(v=>v.option_id===option.id),majority=total>0&&count===max;
  h+='<div class="pd-option"><div class="pd-option-head"><span>'+eh(option.label)+(majority?'<small class="pd-majority"> · Majorité actuelle</small>':'')+'</span><b>'+percent(count,total)+'%</b></div><div class="pd-bar"><i style="width:'+percent(count,total)+'%"></i></div>'+(p.status==='open'?'<button class="sec" data-poll="'+p.id+'" data-vote="'+option.id+'">'+(my===option.id?'Ton vote ✓':'Voter')+'</button>':'')+'<small>'+count+' vote(s) · '+(list.map(v=>eh(v.pseudo||'Membre')).join(', ')||'Personne')+'</small></div>';
 });
 if(p.status==='closed')h+='<p><b>Résultat retenu :</b> '+eh((p.options||[]).find(o=>o.id===p.winner_option_id)?.label||'—')+'</p>';
 if(isAdmin()&&p.status==='open')h+='<div class="community-admin"><label>Résultat officiel <select id="winner_'+p.id+'">'+(p.options||[]).map(o=>'<option value="'+o.id+'">'+eh(o.label)+'</option>').join('')+'</select></label><button data-resolve="'+p.id+'">Déclarer le résultat</button></div>';
 return h+'</article>';
}
const baseSettings=settingsPage;
settingsPage=function(){baseSettings();if(!can('roles'))return;const c=cfg(),roles=Object.values(db.auth.roles||{}).filter(r=>!r.admin),box=document.createElement('fieldset');box.className='community-settings';const checks=k=>roles.map(r=>'<label class="community-role"><input type="checkbox" data-community-role="'+k+'" value="'+eh(r.id)+'" '+((c[k]||[]).includes(r.id)?'checked':'')+'> '+eh(r.name)+'</label>').join('')||'<small class="muted">Aucun rôle personnalisé.</small>';box.innerHTML='<legend>Modules communautaires</legend><p class="muted">Personnalise les noms, icônes et accès. Les administrateurs gardent toujours l’accès.</p><div class="community-settings-grid"><section><h3>Jeux</h3><label><input id="cmGames" type="checkbox" '+(c.gamesEnabled?'checked':'')+'> Activer</label><label>Nom <input id="cmGamesName" maxlength="30" value="'+eh(c.gamesName)+'"></label><label>Icône <input id="cmGamesIcon" maxlength="8" value="'+eh(c.gamesIcon)+'"></label><label><input id="cmGamesPublic" type="checkbox" '+(c.gamesPublic?'checked':'')+'> Tous les membres</label><div class="community-role-list"><b>Ouvert aussi aux rôles :</b>'+checks('gamesRoles')+'</div></section><section><h3>PDMarket</h3><label><input id="cmPd" type="checkbox" '+(c.pdEnabled?'checked':'')+'> Activer</label><label>Nom <input id="cmPdName" maxlength="30" value="'+eh(c.pdName)+'"></label><label>Icône <input id="cmPdIcon" maxlength="8" value="'+eh(c.pdIcon)+'"></label><label><input id="cmPdPublic" type="checkbox" '+(c.pdPublic?'checked':'')+'> Tous les membres</label><div class="community-role-list"><b>Ouvert aussi aux rôles :</b>'+checks('pdRoles')+'</div></section></div><label class="community-opaque"><input id="cmOpaque" type="checkbox" '+(c.forceOpaquePages?'checked':'')+'> Rendre opaques les panneaux sur toutes les pages sans changer les couleurs</label><button id="cmSave">Enregistrer</button>';document.querySelector('#main').appendChild(box);document.getElementById('cmSave').onclick=()=>{const n=Object.assign({},cfg(),{gamesEnabled:document.getElementById('cmGames').checked,gamesName:document.getElementById('cmGamesName').value.trim()||'Jeux',gamesIcon:document.getElementById('cmGamesIcon').value.trim()||'♟',gamesPublic:document.getElementById('cmGamesPublic').checked,pdEnabled:document.getElementById('cmPd').checked,pdName:document.getElementById('cmPdName').value.trim()||'PDMarket',pdIcon:document.getElementById('cmPdIcon').value.trim()||'◉',pdPublic:document.getElementById('cmPdPublic').checked,forceOpaquePages:document.getElementById('cmOpaque').checked});n.gamesRoles=[...box.querySelectorAll('[data-community-role="gamesRoles"]:checked')].map(e=>e.value);n.pdRoles=[...box.querySelectorAll('[data-community-role="pdRoles"]:checked')].map(e=>e.value);db.settings.community=n;save();applySettings();settingsPage();alert('Réglages enregistrés.')}}
const baseMessagesPage=messagesPage;
messagesPage=function(cid){
 baseMessagesPage(cid);
 if(!can('msg'))return;
 const render=msgRedraw;if(!render)return;
 const enhanced=()=>{
  render();
  const conv=db.auth.convs[cid||''];if(!conv)return;
  document.querySelectorAll('#cm .msg').forEach((box,i)=>{
   const message=conv.msgs[i];if(!message||message.from===uid)return;
   const match=String(message.text||'').match(/invitation ([0-9a-f-]{36})/i);if(!match)return;
   const id=match[1],inviteState=(state&&state.invites||[]).find(v=>v.id===id);if(inviteState&&inviteState.status!=='pending')return;if(box.querySelector('[data-community-invite]'))return;
   const controls=document.createElement('div');controls.className='community-chat-invite';controls.dataset.communityInvite=id;
   const yes=document.createElement('button');yes.type='button';yes.textContent='Accepter la partie';
   const no=document.createElement('button');no.type='button';no.className='sec';no.textContent='Refuser';
   yes.onclick=async()=>{yes.disabled=true;no.disabled=true;try{await api('respond_invite',{invite_id:id,accept:true});await load(true);go('#/games')}catch(e){alert(e.message);yes.disabled=false;no.disabled=false}};
   no.onclick=async()=>{yes.disabled=true;no.disabled=true;try{await api('respond_invite',{invite_id:id,accept:false});await load(true);enhanced()}catch(e){alert(e.message);yes.disabled=false;no.disabled=false}};
   controls.append(yes,no);box.appendChild(controls);
  });
 };
 msgRedraw=enhanced;enhanced();
};
function realtime(){if(channel||!sb)return;channel=sb.channel('garchive-community-live').on('postgres_changes',{event:'*',schema:'public',table:'community_profiles'},refresh).on('postgres_changes',{event:'*',schema:'public',table:'community_polls'},refresh).on('postgres_changes',{event:'*',schema:'public',table:'community_votes'},refresh).on('postgres_changes',{event:'*',schema:'public',table:'community_chess_invites'},refresh).on('postgres_changes',{event:'*',schema:'public',table:'community_chess_matches'},refresh).subscribe()}
function refresh(){clearTimeout(refreshTimer);refreshTimer=setTimeout(async()=>{try{await load(true);const h=location.hash.replace(/^#\/?/,'').split('/')[0];if(h==='games'){if(activeMatchId)board(activeMatchId);else games()}else if(h==='pdmarket')market();else if(h==='user')route()}catch(e){console.warn(e)}},250)}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{dock();realtime()});else{dock();realtime()}
setTimeout(()=>{dock();realtime()},900);
})();