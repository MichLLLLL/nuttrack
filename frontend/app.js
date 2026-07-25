/* ══ GoonTracker — app.js v8 (amis + stats + cartes journal) ═══════ */
const API = '/api';
let token = null, userId = null;
let sessionsUser = [], sessionsTt = [], allUsers = [], myFriends = [];
let myObjectif = parseInt(localStorage.getItem('objectif') || '3');
let mapWorld = null, mapStats = null;
let currentModalFriendId = null;

const $ = id => document.getElementById(id);
const auth = () => ({ Authorization: `Bearer ${token}` });

const JOURS_FULL    = ['dimanche','lundi','mardi','mercredi','jeudi','vendredi','samedi'];
const MONTHS        = ['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
const JOURS_LUN_DIM = ['Lun','Mar','Mer','Jeu','Ven','Sam','Dim'];
const JOURS_LUN_IDX = [1,2,3,4,5,6,0];
const MOIS_COURTS   = ['jan','fév','mar','avr','mai','juin','juil','aoû','sep','oct','nov','déc'];

// ── INIT ──────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  token  = localStorage.getItem('token');
  userId = localStorage.getItem('userId') ? parseInt(localStorage.getItem('userId')) : null;
  if (token && userId) { await showApp(); return; }
  try {
    const r = await fetch(`${API}/auth/auto-login`, { method: 'POST' });
    if (r.ok) { const d = await r.json(); setSession(d); await showApp(); }
  } catch {}
});

function setSession(d) {
  token = d.token; userId = d.userId;
  localStorage.setItem('token', token);
  localStorage.setItem('userId', String(userId));
}

// ── AUTH ──────────────────────────────────────────────────────────────
function switchMode(m) {
  $('ptLogin').classList.toggle('active', m === 'login');
  $('ptReg').classList.toggle('active', m === 'register');
  $('loginBlock').style.display    = m === 'login'    ? 'flex' : 'none';
  $('registerBlock').style.display = m === 'register' ? 'flex' : 'none';
  $('authError').textContent = '';
}
$('loginBtn').addEventListener('click', async () => {
  const r = await fetch(`${API}/auth/login`, {
    method:'POST', headers:{'Content-Type':'application/json'},
    body: JSON.stringify({ username: $('loginUsername').value.trim(), password: $('loginPassword').value })
  });
  const d = await r.json();
  if (r.ok) { setSession(d); await showApp(); }
  else $('authError').textContent = d.error || 'Identifiants incorrects.';
});
$('regBtn').addEventListener('click', async () => {
  const r = await fetch(`${API}/auth/register`, {
    method:'POST', headers:{'Content-Type':'application/json'},
    body: JSON.stringify({ username: $('regUsername').value.trim(), password: $('regPassword').value })
  });
  const d = await r.json(); const err = $('authError');
  if (r.ok) { err.style.color='#22c55e'; err.textContent='✅ Compte créé ! Connecte-toi.'; switchMode('login'); }
  else       { err.style.color='#ef4444'; err.textContent = d.error || 'Erreur.'; }
});
function deconnexion() {
  localStorage.clear(); token=null; userId=null;
  destroyMaps();
  $('app').style.display='none'; $('auth').style.display='flex';
}

// ── SHOW APP ──────────────────────────────────────────────────────────
async function showApp() {
  $('auth').style.display='none'; $('app').style.display='flex';
  await loadAll();
  navigateTo('dashboard');
}

async function loadAll() {
  const [s, u] = await Promise.all([
    fetch(`${API}/sessions/all`).then(r=>r.json()).catch(()=>[]),
    fetch(`${API}/users/all`, { headers: auth() }).then(r=>r.json()).catch(()=>[])
  ]);
  sessionsTt   = Array.isArray(s) ? s : [];
  allUsers     = Array.isArray(u) ? u : [];
  sessionsUser = sessionsTt.filter(x => x.userId === userId);
  const me = allUsers.find(u => u.userId === userId);
  if (me) {
    $('sbUsername').textContent = me.username;
    $('avTextarea').value = me.av || '';
    $('shareCode').textContent = me.userId;
  }
  await loadFriends();
  renderAll();
}

async function loadFriends() {
  try {
    const [fr, pend] = await Promise.all([
      fetch(`${API}/friends/mine`, { headers: auth() }).then(r=>r.json()).catch(()=>[]),
      fetch(`${API}/friends/pending`, { headers: auth() }).then(r=>r.json()).catch(()=>[])
    ]);
    myFriends = Array.isArray(fr) ? fr : [];
    renderPending(Array.isArray(pend) ? pend : []);
    // Badge sur l'onglet
    const badge = $('friendBadge');
    const pendCount = Array.isArray(pend) ? pend.length : 0;
    if (pendCount > 0) { badge.style.display='inline'; badge.textContent=pendCount; }
    else badge.style.display='none';
  } catch {}
}

function renderAll() {
  renderDashboard();
  renderLeaderboard();
  renderStats();
  renderTimeline();
  renderProfil();
}

// ── NAVIGATION ────────────────────────────────────────────────────────
document.querySelectorAll('.sn-btn').forEach(b =>
  b.addEventListener('click', () => navigateTo(b.dataset.page)));

function navigateTo(page) {
  document.querySelectorAll('.sn-btn').forEach(b =>
    b.classList.toggle('active', b.dataset.page === page));
  document.querySelectorAll('.page').forEach(p =>
    p.classList.toggle('active', p.id === `page-${page}`));
  requestAnimationFrame(() => {
    if (mapWorld) mapWorld.invalidateSize();
    if (mapStats)  mapStats.invalidateSize();
  });
}

// ── HELPERS ───────────────────────────────────────────────────────────
function msToR(ms) {
  if (!ms||ms<=0) return '—';
  const h=Math.floor(ms/3600000),m=Math.floor((ms%3600000)/60000),s=Math.floor((ms%60000)/1000);
  if(h>0) return `${h}h ${m}m`; if(m>0) return `${m}m ${s}s`; return `${s}s`;
}
function msToHM(ms) {
  if (!ms||ms<=0) return '—';
  const h=Math.floor(ms/3600000),m=Math.floor((ms%3600000)/60000);
  return `${h}h ${String(m).padStart(2,'0')}min`;
}
function longestAbsti(ts) {
  if (ts.length<2) return 0;
  const s=[...ts].sort((a,b)=>b-a); let max=0;
  for(let i=0;i<s.length-1;i++) max=Math.max(max,s[i]-s[i+1]);
  return max;
}
function absDays(ts) { return Math.round(longestAbsti(ts)/86400000); }
function starsStr(n) { return '★'.repeat(Math.round(n))+'☆'.repeat(5-Math.round(n)); }
function dateLabel(d) {
  const diff=Math.floor((Date.now()-new Date(d).getTime())/86400000);
  if(diff===0) return "Aujourd'hui"; if(diff===1) return "Hier";
  return new Date(d).toLocaleDateString('fr-FR',{day:'numeric',month:'long'});
}
function buildStats() {
  return allUsers.map(u => {
    const s=sessionsTt.filter(x=>x.userId===u.userId);
    const ts=s.map(x=>new Date(x.date).getTime());
    return { ...u, nbses:s.length,
      avgRating:s.length?s.reduce((a,x)=>a+x.rating,0)/s.length:0,
      maxDur:s.length?Math.max(...s.map(x=>x.duration||0)):0,
      nofapDays:absDays(ts), sessions:s };
  });
}

// ── DASHBOARD ─────────────────────────────────────────────────────────
function renderDashboard() {
  const ts=sessionsUser.map(s=>new Date(s.date).getTime());
  const streak=ts.length?Math.floor((Date.now()-Math.max(...ts))/86400000):0;
  const rec=absDays(ts);
  $('heroStreak').textContent=streak; $('sbStreakMini').textContent=streak;
  $('heroRecord').textContent=rec||'—';
  $('heroTotal').textContent=sessionsUser.length;
  const totalMs=sessionsUser.reduce((a,s)=>a+(s.duration||0),0);
  $('heroTemps').textContent=totalMs>0?msToHM(totalMs):'—';
  const avg=sessionsUser.length?sessionsUser.reduce((a,s)=>a+s.rating,0)/sessionsUser.length:0;
  $('heroAvg').textContent=sessionsUser.length?avg.toFixed(1)+' ⭐':'—';
  renderObjectif();
  renderWeeklyHeatmap('heatmap', sessionsUser);
  renderFact('factText');
}

function renderObjectif() {
  $('objVal').textContent=myObjectif; $('objMax').textContent=myObjectif;
  const wk=sessionsUser.filter(s=>new Date(s.date).getTime()>Date.now()-7*86400000).length;
  $('objCur').textContent=wk;
  const pct=Math.min(100,myObjectif>0?wk/myObjectif*100:0);
  const bar=$('objBar'); bar.style.width=(wk>myObjectif?100:pct)+'%';
  let color,shadow,emoji,label;
  if(wk>myObjectif){color='#dc2626';shadow='#dc262655';emoji='💀';label='LIMITE DÉPASSÉE';}
  else if(pct>=80){color='#ef4444';shadow='#ef444455';emoji='🚨';label='danger imminent';}
  else if(pct>=50){color='#f97316';shadow='#f9731655';emoji='⚠️';label='attention…';}
  else if(pct>=20){color='#eab308';shadow='#eab30855';emoji='😐';label='tu gères';}
  else{color='#22c55e';shadow='#22c55e55';emoji='😊';label='tu es en sécurité';}
  bar.style.backgroundColor=color; bar.style.boxShadow=`0 0 12px ${shadow}`;
  $('objEmoji').textContent=emoji; $('objDangerLabel').textContent=label; $('objDangerLabel').style.color=color;
}
function changeObj(delta){myObjectif=Math.max(1,myObjectif+delta);localStorage.setItem('objectif',myObjectif);renderObjectif();}

// ── HEATMAP HEBDO (accueil : 6×2, avec chiffres) ──────────────────────
function renderWeeklyHeatmap(elId, sessions) {
  const el=$(elId); if(!el) return; el.innerHTML='';
  const WEEKS=12, now=new Date(); now.setHours(23,59,59,999);
  const weekCounts=[], weekLabels=[];
  for(let w=WEEKS-1;w>=0;w--){
    const wEnd=new Date(now); wEnd.setDate(now.getDate()-w*7);
    const wStart=new Date(wEnd); wStart.setDate(wEnd.getDate()-6); wStart.setHours(0,0,0,0);
    const count=sessions.filter(s=>{const t=new Date(s.date).getTime();return t>=wStart.getTime()&&t<=wEnd.getTime();}).length;
    weekCounts.push(count);
    weekLabels.push(`${wStart.getDate()} ${MOIS_COURTS[wStart.getMonth()]}`);
  }
  const maxCount=Math.max(...weekCounts,1);
  weekCounts.forEach((n,i)=>{
    const level=n===0?0:Math.ceil((n/maxCount)*6);
    const sq=document.createElement('div'); sq.className='hm-week-sq'; sq.dataset.level=level;
    const tip=document.createElement('div'); tip.className='hm-sq-tip';
    tip.textContent=`${weekLabels[i]} — ${n} session${n!==1?'s':''}`;
    sq.appendChild(tip);
    const num=document.createElement('div'); num.className='hm-sq-num'; num.textContent=n;
    sq.appendChild(num);
    const lbl=document.createElement('div'); lbl.className='hm-sq-label'; lbl.textContent=weekLabels[i];
    sq.appendChild(lbl);
    el.appendChild(sq);
  });
}

// ── HEATMAP JOUR PAR JOUR (modale amis : 12 sem × 7 jours, sans chiffre) ──
function renderDailyHeatmap(elId, sessions) {
  const el=$(elId); if(!el) return; el.innerHTML='';
  const WEEKS=12, today=new Date(); today.setHours(23,59,59,999);
  const start=new Date(today); start.setDate(today.getDate()-WEEKS*7+1);
  const counts={};
  sessions.forEach(s=>{const k=new Date(s.date).toDateString();counts[k]=(counts[k]||0)+1;});
  for(let w=0;w<WEEKS;w++){
    const col=document.createElement('div'); col.className='hd-week';
    for(let d=0;d<7;d++){
      const date=new Date(start); date.setDate(start.getDate()+w*7+d);
      const cell=document.createElement('div'); cell.className='hd-day';
      if(date<=today){
        const n=counts[date.toDateString()]||0;
        if(n>0) cell.dataset.v=Math.min(4,n);
        cell.dataset.tip=`${date.toLocaleDateString('fr-FR')}: ${n} sess.`;
      } else { cell.style.opacity='0'; }
      col.appendChild(cell);
    }
    el.appendChild(col);
  }
}

// ── STAT DU JOUR ──────────────────────────────────────────────────────
const FACTS_TPL=[
  d=>`${d.pctTue}% des gooners préfèrent le mardi 👀`,
  d=>`La note moyenne sur l'app est de ${d.avgAll}/5 ⭐`,
  d=>`L'intervalle moyen entre sessions : ${d.avgInt} jours`,
  d=>`Le jour le plus populaire : le ${d.topDay} 📅`,
  d=>`${d.total} sessions enregistrées au total 🍆`,
  d=>`Record d'abstinence : ${d.maxAb} jours 🏆`,
  d=>`${d.geoCount} sessions géolocalisées sur ${d.total} 🌍`,
];
function renderFact(elId){
  const el=$(elId); if(!el) return;
  if(!sessionsTt.length){el.textContent='Pas encore de données !';return;}
  const dc={};
  sessionsTt.forEach(s=>{const j=JOURS_FULL[new Date(s.date).getDay()];dc[j]=(dc[j]||0)+1;});
  const topDay=Object.entries(dc).sort((a,b)=>b[1]-a[1])[0]?.[0]||'lundi';
  const avgAll=(sessionsTt.reduce((a,s)=>a+s.rating,0)/sessionsTt.length).toFixed(1);
  const ts=sessionsTt.map(s=>new Date(s.date).getTime()).sort((a,b)=>b-a);
  let g=0,gc=0; for(let i=0;i<ts.length-1;i++){g+=ts[i]-ts[i+1];gc++;}
  const avgInt=gc>0?(g/gc/86400000).toFixed(1):0;
  const maxAb=absDays(ts);
  const pctTue=Math.round((dc['mardi']||0)/sessionsTt.length*100);
  const geoCount=sessionsTt.filter(s=>s.lat!=null).length;
  const idx=Math.floor(Date.now()/86400000)%FACTS_TPL.length;
  el.textContent=FACTS_TPL[idx]({pctTue,avgAll,avgInt,topDay,total:sessionsTt.length,maxAb,geoCount});
}

// ── LEADERBOARD ───────────────────────────────────────────────────────
function renderLeaderboard(){
  renderFact('factTextLb');
  renderRank($('triSelect').value);
}
function renderRank(type){
  const stats=buildStats(),t=parseInt(type);
  let sorted,valFn;
  if(t===1){sorted=[...stats].sort((a,b)=>a.nbses-b.nbses);valFn=u=>`${u.nbses} sess.`;}
  else if(t===2){sorted=[...stats].sort((a,b)=>b.nofapDays-a.nofapDays);valFn=u=>`${u.nofapDays} j.`;}
  else if(t===3){sorted=[...stats].sort((a,b)=>b.avgRating-a.avgRating);valFn=u=>`${u.avgRating.toFixed(1)}⭐`;}
  else{sorted=[...stats].sort((a,b)=>b.maxDur-a.maxDur);valFn=u=>msToR(u.maxDur);}
  const pos=sorted.findIndex(u=>u.userId===userId)+1;
  $('myPos').textContent=`${pos} / ${sorted.length}`;
  const pod=$('podium'); pod.innerHTML='';
  const podOrder=[1,0,2],crowns=['🥇','🥈','🥉'],avs=['😎','🤓','😏','🧐','🥸','😤'];
  podOrder.forEach(idx=>{
    const u=sorted[idx]; if(!u) return;
    const col=document.createElement('div'); col.className='podium-col';
    col.innerHTML=`<div class="pod-avatar">${avs[idx%avs.length]}<span class="pod-crown">${crowns[idx]}</span></div>
      <div class="pod-name">${u.username}</div><div class="pod-block p${idx+1}">${idx+1}</div>
      <div class="pod-val">${valFn(u)}</div>`;
    col.addEventListener('click',()=>openModal(u.userId));
    pod.appendChild(col);
  });
  const list=$('classement'); list.innerHTML='';
  sorted.slice(3).forEach((u,i)=>{
    const li=document.createElement('li'); li.className=u.userId===userId?'is-me':'';
    li.innerHTML=`<span class="li-pos">${i+4}</span><span class="li-name">${u.username}${u.userId===userId?' (toi)':''}</span><span class="li-val">${valFn(u)}</span>`;
    li.addEventListener('click',()=>openModal(u.userId));
    list.appendChild(li);
  });
}
$('triSelect').addEventListener('change',e=>renderRank(e.target.value));

// ── STATS ─────────────────────────────────────────────────────────────
function renderStats(){
  const totalMs=sessionsUser.reduce((a,s)=>a+(s.duration||0),0);
  $('statsTempsPerdu').textContent=totalMs>0?msToHM(totalMs):'0h 00min';
  if(totalMs>0){
    const bob=Math.round(totalMs/(22*60*1000));
    $('statsBobLine').textContent=bob>0?`= ${bob} épisode${bob>1?'s':''} de Bob l'Éponge gâchés 🧽`:'';
  } else $('statsBobLine').textContent='';
  renderRecords(); renderEvo(); renderWeird(); renderAch(); renderDayChart();
  renderEvolutionChart();
}

function renderRecords(){
  if(!sessionsUser.length){$('recordsList').innerHTML='<p style="color:var(--muted);font-size:.8rem;padding:.4rem">Logge des sessions d\'abord !</p>';return;}
  const ts=sessionsUser.map(s=>new Date(s.date).getTime());
  const ab=absDays(ts);
  const maxDur=Math.max(...sessionsUser.map(s=>s.duration||0));
  const dayCounts={};sessionsUser.forEach(s=>{const k=new Date(s.date).toDateString();dayCounts[k]=(dayCounts[k]||0)+1;});
  let maxWk=0;
  for(let i=0;i<12;i++){const a=Date.now()-(i+1)*7*86400000,b=Date.now()-i*7*86400000;maxWk=Math.max(maxWk,sessionsUser.filter(s=>{const t=new Date(s.date).getTime();return t>=a&&t<b;}).length);}
  const rows=[
    ['🏅 Record abstinence',ab+' jours'],
    ['⭐ Meilleure note',Math.max(...sessionsUser.map(s=>s.rating))+'/5'],
    ['⏱ Plus longue durée',msToR(maxDur)],
    ['🔥 Max en 1 jour',Math.max(...Object.values(dayCounts))+' sessions'],
    ['📅 Max en 1 semaine',maxWk+' sessions'],
  ];
  $('recordsList').innerHTML=rows.map(([l,v])=>`<div class="record-row"><span class="rr-label">${l}</span><span class="rr-val">${v}</span></div>`).join('');
}

function renderEvo(){
  const now=Date.now(),w7=7*86400000;
  const tw=sessionsUser.filter(s=>new Date(s.date).getTime()>now-w7);
  const lw=sessionsUser.filter(s=>{const t=new Date(s.date).getTime();return t>now-2*w7&&t<=now-w7;});
  const metrics=[
    {lbl:'Sessions',now:tw.length,prev:lw.length,fmt:n=>n},
    {lbl:'Note moyenne',now:tw.length?tw.reduce((a,s)=>a+s.rating,0)/tw.length:0,prev:lw.length?lw.reduce((a,s)=>a+s.rating,0)/lw.length:0,fmt:n=>n.toFixed(1)},
  ];
  $('evoList').innerHTML=metrics.map(m=>{
    const delta=m.now-m.prev,pct=m.prev>0?Math.round(Math.abs(delta)/m.prev*100):0;
    const dir=delta>0?'up':delta<0?'down':'same',arrow=delta>0?'↑ +':delta<0?'↓ −':'→ ';
    return `<div class="evo-item"><span class="evo-lbl">${m.lbl} (cette semaine)</span><div class="evo-right"><span class="evo-now">${m.fmt(m.now)}</span><span class="evo-badge ${dir}">${arrow}${pct}%</span></div></div>`;
  }).join('');
}

function renderWeird(){
  if(!sessionsUser.length){$('weirdGrid').innerHTML='';return;}
  const hc={},mc={},dc2={},cc={};
  sessionsUser.forEach(s=>{
    hc[new Date(s.date).getHours()]=(hc[new Date(s.date).getHours()]||0)+1;
    mc[new Date(s.date).getMonth()]=(mc[new Date(s.date).getMonth()]||0)+1;
    const j=JOURS_FULL[new Date(s.date).getDay()];dc2[j]=(dc2[j]||0)+1;
    if(s.city)cc[s.city]=(cc[s.city]||0)+1;
  });
  const ts=sessionsUser.map(s=>new Date(s.date).getTime()).sort((a,b)=>b-a);
  let gaps=[];for(let i=0;i<ts.length-1;i++)gaps.push(ts[i]-ts[i+1]);
  const avgGap=gaps.length?(gaps.reduce((a,b)=>a+b,0)/gaps.length/86400000).toFixed(1):0;
  const topCity=Object.entries(cc).sort((a,b)=>b[1]-a[1])[0]?.[0]||'—';
  const items=[
    ['⏰ Heure favorite',(Object.entries(hc).sort((a,b)=>b[1]-a[1])[0]?.[0]??'—')+'h00'],
    ['📅 Mois le + actif',MONTHS[Object.entries(mc).sort((a,b)=>b[1]-a[1])[0]?.[0]]||'—'],
    ['🔄 Intervalle moyen',avgGap+' jours'],
    ['📆 Jour favori',Object.entries(dc2).sort((a,b)=>b[1]-a[1])[0]?.[0]||'—'],
    ['⏱ Durée moy.',msToR(sessionsUser.reduce((a,s)=>a+(s.duration||0),0)/sessionsUser.length)],
    ['🌆 Ville favorite',topCity],
  ];
  $('weirdGrid').innerHTML=items.map(([l,v])=>`<div class="weird-cell"><div class="wc-lbl">${l}</div><div class="wc-val">${v}</div></div>`).join('');
}

// Succès orientés RÉDUCTION — valoriser l'abstinence, pas le volume
const ACHS=[
  {em:'🌱',lbl:'Première session loggée',       fn:u=>u.length>=1},
  {em:'📊',lbl:'Honest tracker (10 sessions)',   fn:u=>u.length>=10},
  {em:'🧘',lbl:'7 jours sans — belle série !',  fn:u=>longestAbsti(u.map(s=>new Date(s.date).getTime()))>=7*86400000},
  {em:'💪',lbl:'14 jours sans — tu carbures !', fn:u=>longestAbsti(u.map(s=>new Date(s.date).getTime()))>=14*86400000},
  {em:'🏆',lbl:'30 jours sans — légendaire',    fn:u=>longestAbsti(u.map(s=>new Date(s.date).getTime()))>=30*86400000},
  {em:'🎯',lbl:'Objectif respecté 1 semaine',   fn:u=>{
    const wk=u.filter(s=>new Date(s.date).getTime()>Date.now()-7*86400000).length;
    return wk<=myObjectif;
  }},
  {em:'📉',lbl:'Moins que la semaine dernière', fn:u=>{
    const now=Date.now(),w7=7*86400000;
    const tw=u.filter(s=>new Date(s.date).getTime()>now-w7).length;
    const lw=u.filter(s=>{const t=new Date(s.date).getTime();return t>now-2*w7&&t<=now-w7;}).length;
    return lw>0&&tw<lw;
  }},
  {em:'⭐',lbl:'Note parfaite — au moins tu kiffes',fn:u=>u.some(s=>s.rating>=5)},
  {em:'📝',lbl:'Introspectif (10 commentaires)', fn:u=>u.filter(s=>s.com?.trim()).length>=10},
  {em:'🌍',lbl:'Session géolocalisée',           fn:u=>u.some(s=>s.lat!=null)},
  {em:'🔇',lbl:'Semaine de silence complète',    fn:u=>u.filter(s=>new Date(s.date).getTime()>Date.now()-7*86400000).length===0},
  {em:'🧊',lbl:'NoNut en cours (streak > 0)',    fn:u=>{
    const ts=u.map(s=>new Date(s.date).getTime());
    return ts.length>0&&Math.floor((Date.now()-Math.max(...ts))/86400000)>0;
  }},
];
function renderAch(){
  $('achGrid').innerHTML=ACHS.map(a=>{const ok=a.fn(sessionsUser);return `<div class="ach-item ${ok?'unlocked':'locked'}"><span class="ach-em">${a.em}</span><span class="ach-text">${a.lbl}</span></div>`;}).join('');
}

function renderDayChart(){
  const counts=Array(7).fill(0);
  sessionsUser.forEach(s=>{const idx=JOURS_LUN_IDX.indexOf(new Date(s.date).getDay());if(idx>=0)counts[idx]++;});
  const max=Math.max(...counts,1);
  $('dayChart').innerHTML=JOURS_LUN_DIM.map((j,i)=>`<div class="dc-col"><div class="dc-bar" style="height:${counts[i]/max*100}%" data-n="${counts[i]}"></div><div class="dc-lbl">${j}</div></div>`).join('');
}

// ── CARTES LEAFLET (JOURNAL) ──────────────────────────────────────────
function destroyMaps(){
  if(mapWorld){mapWorld.remove();mapWorld=null;}
  if(mapStats){mapStats.remove();mapStats=null;}
}
function clusterSessions(sessions,grid=0.5){
  const clusters={};
  sessions.forEach(s=>{
    if(s.lat==null||s.lng==null)return;
    const clat=Math.round(s.lat/grid)*grid,clng=Math.round(s.lng/grid)*grid;
    const key=`${clat},${clng}`;
    if(!clusters[key])clusters[key]={lat:clat,lng:clng,count:0,cities:new Set()};
    clusters[key].count++;
    if(s.city)clusters[key].cities.add(s.city);
  });
  return Object.values(clusters).map(c=>({...c,cities:[...c.cities]}));
}
function buildMap(containerId,sessions){
  if(containerId==='worldMap'&&mapWorld){mapWorld.remove();mapWorld=null;}
  if(containerId==='statsMap'&&mapStats){mapStats.remove();mapStats=null;}
  const el=$(containerId); if(!el)return null;
  const map=L.map(containerId,{center:[20,10],zoom:2,scrollWheelZoom:true,preferCanvas:true});
  L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png',{
    attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> &copy; <a href="https://carto.com/">CARTO</a>',
    subdomains:'abcd',maxZoom:19,
  }).addTo(map);
  const clusters=clusterSessions(sessions),maxCount=Math.max(...clusters.map(c=>c.count),1);
  clusters.forEach(c=>{
    const pct=c.count/maxCount,radius=8+(Math.log1p(c.count)/Math.log1p(maxCount))*44;
    const circle=L.circleMarker([c.lat,c.lng],{radius,color:'#6d28d9',weight:2,fillColor:'#8b5cf6',fillOpacity:0.35+pct*0.5}).addTo(map);
    circle.bindPopup(`<b style="font-family:Nunito,sans-serif;font-size:14px;color:#6d28d9">📍 ${c.cities.slice(0,2).join(' / ')||'Zone inconnue'}</b><br><span style="color:#777">${c.count} session${c.count>1?'s':''}</span>`);
  });
  if(clusters.length===0){
    const info=L.control({position:'topright'});
    info.onAdd=()=>{const d=L.DomUtil.create('div');d.style.cssText='background:#fff;padding:8px 14px;border-radius:10px;font:700 12px "Nunito Sans",sans-serif;color:#9090a8;border:2px solid #e8e8f0';d.textContent='📭 Pas encore de sessions géolocalisées';return d;};
    info.addTo(map);
  } else {
    const bounds=L.latLngBounds(clusters.map(c=>[c.lat,c.lng]));
    map.fitBounds(bounds.pad(0.4),{maxZoom:7,animate:false});
  }
  return map;
}

// ── TIMELINE ──────────────────────────────────────────────────────────
function renderTimeline(filter='all'){
  const el=$('timelineList'); el.innerHTML='';
  let s=[...sessionsUser].sort((a,b)=>new Date(b.date)-new Date(a.date));
  if(filter!=='all'){const cut=Date.now()-parseInt(filter)*86400000;s=s.filter(x=>new Date(x.date).getTime()>cut);}
  if(!s.length){el.innerHTML='<p style="color:var(--muted);text-align:center;padding:2rem;font-weight:700">Aucune session ici.</p>';}
  else {
    let last='';
    s.forEach((x,i)=>{
      const lbl=dateLabel(x.date);
      if(lbl!==last){const h=document.createElement('div');h.className='tl-date-head';h.textContent=lbl;el.appendChild(h);last=lbl;}
      const dur=x.duration?msToR(x.duration):null;
      const geo=x.city?`<span>📍 ${x.city}</span>`:(x.lat!=null?'<span>📍 Géolocalisée</span>':'');
      const entry=document.createElement('div');entry.className='tl-entry';
      entry.innerHTML=`<div class="tl-gutter"><div class="tl-pip"></div>${i<s.length-1?'<div class="tl-line"></div>':''}</div>
        <div class="tl-card">
          <div class="tl-top"><span class="tl-stars">${starsStr(x.rating)}</span><span class="tl-time">${new Date(x.date).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'})}</span></div>
          <div class="tl-meta">${dur?`<span>⏱ ${dur}</span>`:''}${geo}</div>
          ${x.com?.trim()?`<div class="tl-com">${x.com}</div>`:''}
        </div>`;
      el.appendChild(entry);
    });
  }
  // Construire les cartes après que le journal soit visible
  requestAnimationFrame(()=>{
    mapWorld=buildMap('worldMap',sessionsTt);
    mapStats=buildMap('statsMap',sessionsUser);
  });
}
document.querySelectorAll('.tf').forEach(b=>b.addEventListener('click',()=>{
  document.querySelectorAll('.tf').forEach(x=>x.classList.remove('active'));
  b.classList.add('active'); renderTimeline(b.dataset.f);
}));

// ── AMIS ──────────────────────────────────────────────────────────────
function renderProfil(){
  const me=allUsers.find(u=>u.userId===userId); if(!me) return;
  $('mpName').textContent=me.username;
  const days=Math.round((Date.now()-new Date(me.date).getTime())/86400000);
  $('mpSince').textContent=`Membre depuis ${days} jour${days>1?'s':''}`;
  $('mpTotal').textContent=sessionsUser.length;
  const avg=sessionsUser.length?sessionsUser.reduce((a,s)=>a+s.rating,0)/sessionsUser.length:0;
  $('mpAvg').textContent=avg.toFixed(1);
  $('mpAbsti').textContent=absDays(sessionsUser.map(s=>new Date(s.date).getTime()))+'j';
  renderFriendList();
  renderFriendComparison();
  renderChallenges();
}

function renderFriendList(){
  const el=$('agentList'); el.innerHTML='';
  const noMsg=$('noFriendsMsg');
  $('friendCount').textContent=myFriends.length?`(${myFriends.length})`:'';
  if(!myFriends.length){noMsg.style.display='block';return;}
  noMsg.style.display='none';
  const avs=['😎','🤓','😏','🧐','🥸','😤','😵','🤯','😈','🫠'];
  myFriends.forEach((u,i)=>{
    const uStats=buildStats().find(x=>x.userId===u.userId);
    const div=document.createElement('div'); div.className='agent-row';
    div.innerHTML=`<span class="ar-em">${avs[i%avs.length]}</span>
      <span class="ar-name">${u.username}</span>
      <span class="ar-stat">${uStats?uStats.nbses+' sess. · ★'+uStats.avgRating.toFixed(1):'—'}</span>`;
    div.addEventListener('click',()=>openModal(u.userId));
    el.appendChild(div);
  });
}

function renderPending(pending){
  const card=$('pendingCard'),list=$('pendingList');
  if(!pending.length){card.style.display='none';return;}
  card.style.display='flex';
  list.innerHTML='';
  pending.forEach(p=>{
    if(!p.from) return;
    const item=document.createElement('div'); item.className='pending-item';
    item.innerHTML=`<span class="pi-name">👤 ${p.from.username}</span>
      <div class="pi-btns">
        <button class="pi-btn accept">Accepter ✓</button>
        <button class="pi-btn decline">Refuser ✗</button>
      </div>`;
    item.querySelector('.accept').addEventListener('click',()=>respondFriend(p.from.userId,'accepted'));
    item.querySelector('.decline').addEventListener('click',()=>respondFriend(p.from.userId,'declined'));
    list.appendChild(item);
  });
}

async function respondFriend(fromId, action){
  const r=await fetch(`${API}/friends/respond`,{
    method:'POST',headers:{'Content-Type':'application/json',...auth()},
    body:JSON.stringify({fromUserId:fromId,action})
  });
  if(r.ok){await loadFriends();renderProfil();}
}

// Ajouter un ami
$('addFriendBtn').addEventListener('click',async()=>{
  const input=$('addFriendInput').value.trim();
  const res=$('addFriendResult');
  res.className='af-result'; res.textContent='';
  if(!input){res.className='af-result err';res.textContent='Entre un identifiant.';return;}
  const toId=parseInt(input);
  if(isNaN(toId)){res.className='af-result err';res.textContent='Identifiant invalide.';return;}
  const r=await fetch(`${API}/friends/request`,{
    method:'POST',headers:{'Content-Type':'application/json',...auth()},
    body:JSON.stringify({toUserId:toId})
  });
  const d=await r.json();
  if(r.ok){res.className='af-result ok';res.textContent='✅ Demande envoyée !';$('addFriendInput').value='';}
  else{res.className='af-result err';res.textContent=d.error||'Erreur.';}
});

// Copier le lien de partage
function copyShareLink(){
  const me=allUsers.find(u=>u.userId===userId);
  if(!me) return;
  navigator.clipboard.writeText(String(me.userId)).then(()=>{
    const btn=$('shareCopyBtn');
    btn.textContent='Copié ✓'; btn.classList.add('copied');
    setTimeout(()=>{btn.textContent='Copier';btn.classList.remove('copied');},2000);
  }).catch(()=>{
    // Fallback si clipboard API non disponible
    const btn=$('shareCopyBtn'); btn.textContent='Copié ✓';
    setTimeout(()=>btn.textContent='Copier',2000);
  });
}

// Modal profil ami
function openModal(uid){
  const u=buildStats().find(x=>x.userId===uid); if(!u) return;
  const uObj=allUsers.find(x=>x.userId===uid);
  const days=uObj?Math.round((Date.now()-new Date(uObj.date).getTime())/86400000):0;
  currentModalFriendId=uid;
  $('pmName').textContent=u.username; $('pmSince').textContent=`Membre depuis ${days} jours`;
  $('pmTotal').textContent=u.nbses; $('pmAvg').textContent=u.avgRating.toFixed(1);
  $('pmAbsti').textContent=u.nofapDays+'j';
  renderDailyHeatmap('pmHeatmap', u.sessions);
  const isSelf = uid===userId;
  $('removeFriendBtn').style.display   = isSelf ? 'none' : 'block';
  $('challengeFriendBtn').style.display = isSelf ? 'none' : 'block';
  $('profileModal').classList.add('open');
}
function closeModal(){$('profileModal').classList.remove('open');currentModalFriendId=null;}

$('removeFriendBtn').addEventListener('click', async () => {
  if(!currentModalFriendId) return;
  const r=await fetch(`${API}/friends/remove`,{
    method:'DELETE',headers:{'Content-Type':'application/json',...auth()},
    body:JSON.stringify({friendUserId:currentModalFriendId})
  });
  if(r.ok){closeModal();await loadFriends();renderProfil();}
});

$('challengeFriendBtn').addEventListener('click', async () => {
  if(!currentModalFriendId) return;
  const r=await fetch(`${API}/challenges`,{
    method:'POST',headers:{'Content-Type':'application/json',...auth()},
    body:JSON.stringify({toUserId:currentModalFriendId})
  });
  const d=await r.json();
  if(r.ok){
    closeModal();
    renderChallenges();
    // mini feedback
    const btn=$('challengeFriendBtn');
    btn.textContent='✅ Challenge envoyé !';
    setTimeout(()=>btn.textContent='⚔️ Lancer un challenge',2000);
  } else {
    alert(d.error||'Erreur lors du challenge.');
  }
});

// ── SCROLL PICKER DURÉE ───────────────────────────────────────────────
// Style inspiré du DatePicker de référence :
// scroll-snap-align: center + padding haut/bas de 2 spacers
// → scrollTop = N × ITEM_H centre l'item N dans la zone visible
const ITEM_H = 44;

// Picker normal (non circulaire) — pour les minutes 0-999
function buildPicker(elId, max, hiddenId) {
  const el = $(elId);
  if (!el) return;
  el.innerHTML = '';

  const sTop = document.createElement('div');
  sTop.className = 'dur-picker-item spacer';
  el.appendChild(sTop);

  for (let i = 0; i <= max; i++) {
    const item = document.createElement('div');
    item.className = 'dur-picker-item' + (i === 0 ? ' active' : '');
    item.textContent = String(i).padStart(2, '0');
    item.dataset.val = i;
    item.addEventListener('click', () => {
      el.scrollTo({ top: i * ITEM_H, behavior: 'smooth' });
    });
    el.appendChild(item);
  }

  const sBot = document.createElement('div');
  sBot.className = 'dur-picker-item spacer';
  el.appendChild(sBot);

  el.addEventListener('wheel', (e) => {
    e.preventDefault();
    const dir = e.deltaY > 0 ? 1 : -1;
    const current = Math.round(el.scrollTop / ITEM_H);
    const next = Math.max(0, Math.min(max, current + dir));
    el.scrollTo({ top: next * ITEM_H, behavior: 'smooth' });
  }, { passive: false });

  let t;
  el.addEventListener('scroll', () => {
    const centerIndex = Math.round(el.scrollTop / ITEM_H);
    el.querySelectorAll('.dur-picker-item:not(.spacer)').forEach((item, i) => {
      item.classList.toggle('active', i === centerIndex);
    });
    clearTimeout(t);
    t = setTimeout(() => {
      $(hiddenId).value = Math.max(0, Math.min(max, centerIndex));
    }, 60);
  });

  el.scrollTop = 0;
}

// Picker circulaire infini — pour les secondes 0-59
// Technique : on place N copies de la liste bout à bout,
// et on se repositionne silencieusement au centre quand on approche des bords.
function buildPickerCircular(elId, max, hiddenId) {
  const el = $(elId);
  if (!el) return;
  el.innerHTML = '';

  const COUNT = max + 1;      // 60 valeurs (0-59)
  const REPEATS = 11;         // copies — nombre impair pour avoir un centre net
  const MID = Math.floor(REPEATS / 2); // index de la copie centrale (= 5)

  // Construire REPEATS × COUNT items
  for (let r = 0; r < REPEATS; r++) {
    for (let i = 0; i <= max; i++) {
      const item = document.createElement('div');
      item.className = 'dur-picker-item';
      item.textContent = String(i).padStart(2, '0');
      item.dataset.val = i;
      item.addEventListener('click', () => {
        const currentVal = getCircularVal(el, COUNT);
        const diff = ((i - currentVal + COUNT) % COUNT);
        const steps = diff <= COUNT / 2 ? diff : diff - COUNT;
        const current = Math.round(el.scrollTop / ITEM_H);
        el.scrollTo({ top: (current + steps) * ITEM_H, behavior: 'smooth' });
      });
      el.appendChild(item);
    }
  }

  // Positionner au centre de la copie du milieu (valeur 0 au centre)
  const startTop = MID * COUNT * ITEM_H;
  el.scrollTop = startTop;
  updateCircularActive(el, COUNT);

  // Molette : 1 cran = 1 item
  el.addEventListener('wheel', (e) => {
    e.preventDefault();
    const dir = e.deltaY > 0 ? 1 : -1;
    // Pour la navigation on utilise scrollTop brut (pas d'offset)
    const current = Math.round(el.scrollTop / ITEM_H);
    el.scrollTo({ top: (current + dir) * ITEM_H, behavior: 'smooth' });
  }, { passive: false });

  // Scroll : update actif + recentrage silencieux si on approche des bords
  let t;
  el.addEventListener('scroll', () => {
    updateCircularActive(el, COUNT);
    clearTimeout(t);
    t = setTimeout(() => {
      const val = getCircularVal(el, COUNT);
      $(hiddenId).value = val;
      const totalItems = REPEATS * COUNT;
      const currentIdx = Math.round(el.scrollTop / ITEM_H);
      const margin = COUNT;
      if (currentIdx < margin || currentIdx >= totalItems - margin) {
        const valIdx = ((currentIdx % COUNT) + COUNT) % COUNT;
        const newIdx = MID * COUNT + valIdx;
        el.scrollTop = newIdx * ITEM_H;
      }
    }, 150);
  });
}

function getCircularVal(el, count) {
  const idx = Math.round((el.scrollTop + ITEM_H / 2) / ITEM_H);
  return ((idx % count) + count) % count;
}

function updateCircularActive(el, count) {
  const idx = Math.round((el.scrollTop + ITEM_H / 2) / ITEM_H);
  const val = ((idx % count) + count) % count;
  el.querySelectorAll('.dur-picker-item').forEach((item, i) => {
    item.classList.toggle('active', parseInt(item.dataset.val) === val &&
      Math.abs(i - idx) < count / 2);
  });
}

function resetPickers() {
  // Minutes : retour à 0
  const pm = $('pickerMinutes');
  if (pm) {
    pm.scrollTo({ top: 0, behavior: 'instant' });
    pm.querySelectorAll('.dur-picker-item:not(.spacer)').forEach((item, i) => {
      item.classList.toggle('active', i === 0);
    });
  }
  // Secondes circulaires : retour au 00 de la copie centrale
  const ps = $('pickerSeconds');
  if (ps) {
    const COUNT = 60;
    const MID = 5;
    ps.scrollTop = MID * COUNT * ITEM_H;
    updateCircularActive(ps, COUNT);
  }
  $('minutes').value = 0;
  $('seconds').value = 0;
}

function resetPickers() {
  ['pickerMinutes', 'pickerSeconds'].forEach(id => {
    const el = $(id);
    if (!el) return;
    el.scrollTo({ top: 0, behavior: 'instant' });
    el.querySelectorAll('.dur-picker-item:not(.spacer)').forEach((item, i) => {
      item.classList.toggle('active', i === 0);
    });
  });
  $('minutes').value = 0;
  $('seconds').value = 0;
}

// ── POPUP SESSION ─────────────────────────────────────────────────────
let pickersBuilt = false;

function ensurePickers() {
  if (pickersBuilt) return;
  buildPicker('pickerMinutes', 999, 'minutes');
  buildPickerCircular('pickerSeconds', 59, 'seconds');
  pickersBuilt = true;
}

$('openPopup').addEventListener('click', () => {
  ensurePickers();
  $('popup').classList.add('show');
  setStars(3);
  resetPickers();
});
$('closePopup').addEventListener('click', closePopup);
$('popupOverlay').addEventListener('click', closePopup);
function closePopup() { $('popup').classList.remove('show'); $('addError').textContent = ''; }

function setStars(v) {
  $('note').value = v; $('noteDisplay').textContent = v + ' / 5';
  document.querySelectorAll('.star').forEach(s => s.classList.toggle('active', parseInt(s.dataset.v) <= v));
}
document.querySelectorAll('.star').forEach(s => s.addEventListener('click', () => setStars(parseInt(s.dataset.v))));

$('addButton').addEventListener('click', async () => {
  const note = parseInt($('note').value), com = $('comment').value.trim();
  const min  = parseInt($('minutes').value) || 0;
  const sec  = parseInt($('seconds').value) || 0;
  const r = await fetch(`${API}/sessions`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...auth() },
    body: JSON.stringify({ rating: note, com, duration: (min*60+sec)*1000 })
  });
  if (r.ok) {
    const d = await r.json();
    sessionsTt.unshift(d.session); sessionsUser.unshift(d.session);
    renderAll(); closePopup();
    $('comment').value = '';
    resetPickers();
    const el = $('heroTotal');
    el.style.transform = 'scale(1.3)'; el.style.transition = 'none';
    setTimeout(() => { el.style.transform = 'scale(1)'; el.style.transition = 'transform .4s cubic-bezier(.34,1.56,.64,1)'; }, 150);
  } else { const d = await r.json(); $('addError').textContent = d.error || 'Erreur.'; }
});

// ── AV SAVE ───────────────────────────────────────────────────────────
let avT;
$('avTextarea').addEventListener('input',()=>{
  clearTimeout(avT);
  avT=setTimeout(async()=>{
    if(!token)return;
    await fetch(`${API}/auth/av`,{method:'POST',headers:{'Content-Type':'application/json',...auth()},body:JSON.stringify({av:$('avTextarea').value})}).catch(()=>{});
  },1500);
});

// ══════════════════════════════════════════════════════════════════════
// GRAPHE D'ÉVOLUTION (SVG inline, 6 mois, sessions/semaine)
// ══════════════════════════════════════════════════════════════════════
function renderEvolutionChart() {
  const svg = $('evolutionChart');
  const labelsEl = $('chartXLabels');
  if (!svg || !labelsEl) return;
  svg.innerHTML = '';
  labelsEl.innerHTML = '';

  const WEEKS = 26; // 6 mois
  const now = new Date(); now.setHours(23,59,59,999);

  // Compter sessions par semaine
  const weekData = [];
  for (let w = WEEKS-1; w >= 0; w--) {
    const wEnd   = new Date(now); wEnd.setDate(now.getDate() - w*7);
    const wStart = new Date(wEnd); wStart.setDate(wEnd.getDate()-6); wStart.setHours(0,0,0,0);
    const count  = sessionsUser.filter(s => {
      const t = new Date(s.date).getTime();
      return t >= wStart.getTime() && t <= wEnd.getTime();
    }).length;
    weekData.push({ count, label: `${wStart.getDate()} ${MOIS_COURTS[wStart.getMonth()]}` });
  }

  const maxVal = Math.max(...weekData.map(d => d.count), 1);
  const W = 600, H = 140, PADX = 10, PADY = 12;
  const innerW = W - PADX*2, innerH = H - PADY*2;
  const stepX  = innerW / (WEEKS - 1);

  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);

  // Grille horizontale
  [0, 0.25, 0.5, 0.75, 1].forEach(ratio => {
    const y = PADY + innerH * (1 - ratio);
    const line = document.createElementNS('http://www.w3.org/2000/svg','line');
    line.setAttribute('x1', PADX); line.setAttribute('x2', W-PADX);
    line.setAttribute('y1', y);    line.setAttribute('y2', y);
    line.setAttribute('stroke', '#e8e8f0'); line.setAttribute('stroke-width','1');
    svg.appendChild(line);
    if (ratio > 0) {
      const txt = document.createElementNS('http://www.w3.org/2000/svg','text');
      txt.setAttribute('x', PADX-2); txt.setAttribute('y', y+3);
      txt.setAttribute('font-size','8'); txt.setAttribute('fill','#9090a8');
      txt.setAttribute('text-anchor','end'); txt.setAttribute('font-family','Nunito Sans,sans-serif');
      txt.textContent = Math.round(ratio * maxVal);
      svg.appendChild(txt);
    }
  });

  // Aire sous la courbe (dégradé)
  const gradId = 'chartGrad';
  const defs = document.createElementNS('http://www.w3.org/2000/svg','defs');
  const grad = document.createElementNS('http://www.w3.org/2000/svg','linearGradient');
  grad.setAttribute('id', gradId); grad.setAttribute('x1','0'); grad.setAttribute('x2','0');
  grad.setAttribute('y1','0'); grad.setAttribute('y2','1');
  [['0%','#8b5cf640'],['100%','#8b5cf605']].forEach(([off,col]) => {
    const stop = document.createElementNS('http://www.w3.org/2000/svg','stop');
    stop.setAttribute('offset',off); stop.setAttribute('stop-color',col);
    grad.appendChild(stop);
  });
  defs.appendChild(grad); svg.appendChild(defs);

  const points = weekData.map((d, i) => {
    const x = PADX + i * stepX;
    const y = PADY + innerH * (1 - d.count / maxVal);
    return [x, y];
  });

  // Aire
  const areaPath = document.createElementNS('http://www.w3.org/2000/svg','path');
  const areaD = `M ${points[0][0]},${H-PADY} ` +
    points.map(([x,y]) => `L ${x},${y}`).join(' ') +
    ` L ${points[points.length-1][0]},${H-PADY} Z`;
  areaPath.setAttribute('d', areaD);
  areaPath.setAttribute('fill', `url(#${gradId})`);
  svg.appendChild(areaPath);

  // Ligne principale
  const linePath = document.createElementNS('http://www.w3.org/2000/svg','polyline');
  linePath.setAttribute('points', points.map(([x,y]) => `${x},${y}`).join(' '));
  linePath.setAttribute('fill','none'); linePath.setAttribute('stroke','#8b5cf6');
  linePath.setAttribute('stroke-width','2'); linePath.setAttribute('stroke-linejoin','round');
  linePath.setAttribute('stroke-linecap','round');
  svg.appendChild(linePath);

  // Moyenne mobile 4 semaines (ligne verte)
  const avgPoints = weekData.map((d, i) => {
    const slice = weekData.slice(Math.max(0,i-3), i+1);
    const avg   = slice.reduce((a,b) => a+b.count, 0) / slice.length;
    const x = PADX + i * stepX;
    const y = PADY + innerH * (1 - avg / maxVal);
    return [x, y];
  });
  const avgLine = document.createElementNS('http://www.w3.org/2000/svg','polyline');
  avgLine.setAttribute('points', avgPoints.map(([x,y]) => `${x},${y}`).join(' '));
  avgLine.setAttribute('fill','none'); avgLine.setAttribute('stroke','#22c55e');
  avgLine.setAttribute('stroke-width','1.5'); avgLine.setAttribute('stroke-dasharray','4 3');
  avgLine.setAttribute('stroke-linejoin','round'); avgLine.setAttribute('stroke-linecap','round');
  svg.appendChild(avgLine);

  // Points interactifs
  points.forEach(([x,y], i) => {
    if (weekData[i].count === 0) return;
    const circle = document.createElementNS('http://www.w3.org/2000/svg','circle');
    circle.setAttribute('cx', x); circle.setAttribute('cy', y);
    circle.setAttribute('r', 3); circle.setAttribute('fill','#8b5cf6');
    circle.setAttribute('stroke','#fff'); circle.setAttribute('stroke-width','1.5');
    const title = document.createElementNS('http://www.w3.org/2000/svg','title');
    title.textContent = `${weekData[i].label} : ${weekData[i].count} session${weekData[i].count>1?'s':''}`;
    circle.appendChild(title);
    svg.appendChild(circle);
  });

  // Labels X (toutes les 4 semaines)
  weekData.forEach((d, i) => {
    if (i % 4 !== 0) return;
    const span = document.createElement('span');
    span.textContent = d.label;
    span.style.position = 'absolute';
    span.style.left = ((PADX + i * stepX) / W * 100) + '%';
    span.style.transform = 'translateX(-50%)';
    labelsEl.style.position = 'relative';
    labelsEl.appendChild(span);
  });
}

// ══════════════════════════════════════════════════════════════════════
// COMPARAISON AVEC LES AMIS
// ══════════════════════════════════════════════════════════════════════
function renderFriendComparison() {
  const el = $('friendCompareCard');
  const list = $('friendCompareList');
  if (!myFriends.length) { el.style.display='none'; return; }
  el.style.display='flex';
  list.innerHTML='';

  const myTs    = sessionsUser.map(s => new Date(s.date).getTime());
  const myStreak = myTs.length ? Math.floor((Date.now()-Math.max(...myTs))/86400000) : 0;
  const myAvg    = sessionsUser.length ? sessionsUser.reduce((a,s)=>a+s.rating,0)/sessionsUser.length : 0;
  const myWkSess = sessionsUser.filter(s=>new Date(s.date).getTime()>Date.now()-7*86400000).length;

  myFriends.forEach(friend => {
    const fSessions = sessionsTt.filter(s => s.userId===friend.userId);
    const fTs       = fSessions.map(s => new Date(s.date).getTime());
    const fStreak   = fTs.length ? Math.floor((Date.now()-Math.max(...fTs))/86400000) : 0;
    const fAvg      = fSessions.length ? fSessions.reduce((a,s)=>a+s.rating,0)/fSessions.length : 0;
    const fWkSess   = fSessions.filter(s=>new Date(s.date).getTime()>Date.now()-7*86400000).length;

    const metrics = [
      { label:'🔥 Streak (j)', me:myStreak, them:fStreak, win: myStreak>=fStreak },
      { label:'⭐ Note moy.',  me:myAvg.toFixed(1), them:fAvg.toFixed(1), win: myAvg>=fAvg },
      { label:'📅 Sess./sem', me:myWkSess, them:fWkSess, win: myWkSess<=fWkSess }, // moins = mieux
    ];

    const row = document.createElement('div'); row.className='fc-row';
    row.innerHTML = `<div class="fc-row-header">
      <span class="fc-friend-name">vs ${friend.username}</span>
    </div>
    <div class="fc-metrics">
      ${metrics.map(m=>`
        <div class="fc-metric">
          <div class="fc-metric-label">${m.label}</div>
          <div class="fc-metric-row">
            <span class="fc-me ${m.win?'fc-win':'fc-lose'}">${m.me}</span>
            <span class="fc-vs">vs</span>
            <span class="fc-them">${m.them}</span>
          </div>
        </div>`).join('')}
    </div>`;
    list.appendChild(row);
  });
}

// ══════════════════════════════════════════════════════════════════════
// CHALLENGES
// ══════════════════════════════════════════════════════════════════════
let myChallenges = [];

async function loadChallenges() {
  try {
    const r = await fetch(`${API}/challenges/mine`, { headers: auth() });
    if (r.ok) myChallenges = await r.json();
  } catch {}
}

function renderChallenges() {
  const el = $('challengesList');
  const noMsg = $('noChallengesMsg');
  const badge = $('challengeBadge');
  el.innerHTML='';

  const pending = myChallenges.filter(c => c.status==='pending' && c.to===userId);
  if (pending.length) { badge.style.display='inline'; badge.textContent=pending.length; }
  else badge.style.display='none';

  const relevant = myChallenges.filter(c => c.status!=='finished' || 
    (Date.now()-new Date(c.date).getTime()) < 7*86400000);

  if (!relevant.length) { noMsg.style.display='block'; return; }
  noMsg.style.display='none';

  relevant.forEach(c => {
    const isFrom   = c.from === userId;
    const otherId  = isFrom ? c.to : c.from;
    const otherUser = allUsers.find(u=>u.userId===otherId);
    const otherName = otherUser?.username || '???';

    const item = document.createElement('div');
    item.className = `challenge-item ${c.status}`;

    let statusBadge='', btns='', streaks='';
    if (c.status==='pending') {
      if (c.to===userId) {
        statusBadge='⏳ En attente de ta réponse';
        btns=`<button class="ch-btn accept" data-id="${c._id}">Accepter</button>
              <button class="ch-btn decline" data-id="${c._id}">Refuser</button>`;
      } else {
        statusBadge='⏳ En attente de sa réponse';
        btns=`<button class="ch-btn abandon" data-id="${c._id}">Annuler</button>`;
      }
    } else if (c.status==='active') {
      const myStreak  = sessionsUser.length ? Math.floor((Date.now()-Math.max(...sessionsUser.map(s=>new Date(s.date).getTime())))/86400000) : 0;
      const theirSess = sessionsTt.filter(s=>s.userId===otherId);
      const theirStreak = theirSess.length ? Math.floor((Date.now()-Math.max(...theirSess.map(s=>new Date(s.date).getTime())))/86400000) : 0;
      statusBadge='🏁 En cours';
      streaks=`<div class="ch-streaks"><span class="ch-s-me">🔥${myStreak}j</span><span class="ch-s-sep">vs</span><span class="ch-s-them">${theirStreak}j</span></div>`;
      btns=`<button class="ch-btn abandon" data-id="${c._id}">Abandonner</button>`;
    } else {
      statusBadge = c.winner===userId ? '🏆 Tu as gagné !' : '💀 Tu as perdu';
    }

    item.innerHTML=`<div class="ch-info">
      <div class="ch-title">⚔️ vs ${otherName}</div>
      <div class="ch-sub">${statusBadge}</div>
    </div>
    ${streaks}
    <div class="ch-btns">${btns}</div>`;

    // Event listeners boutons
    item.querySelectorAll('.ch-btn.accept').forEach(btn=>btn.addEventListener('click',()=>respondChallenge(btn.dataset.id,'accept')));
    item.querySelectorAll('.ch-btn.decline').forEach(btn=>btn.addEventListener('click',()=>respondChallenge(btn.dataset.id,'decline')));
    item.querySelectorAll('.ch-btn.abandon').forEach(btn=>btn.addEventListener('click',()=>abandonChallenge(btn.dataset.id)));

    el.appendChild(item);
  });
}

async function respondChallenge(id, action) {
  const url    = action==='accept' ? `${API}/challenges/${id}/accept` : `${API}/challenges/${id}`;
  const method = action==='accept' ? 'POST' : 'DELETE';
  const r = await fetch(url, { method, headers: auth() });
  if (r.ok) { await loadChallenges(); renderChallenges(); }
}

async function abandonChallenge(id) {
  const r = await fetch(`${API}/challenges/${id}`, { method:'DELETE', headers: auth() });
  if (r.ok) { await loadChallenges(); renderChallenges(); }
}

// ══════════════════════════════════════════════════════════════════════
// RÉACTIONS SUR SESSIONS
// ══════════════════════════════════════════════════════════════════════
const REACTION_EMOJIS = ['😂','💪','😬','🫠','🏆','😮','🔥','💀','🤡','👏'];
let reactionsCache = {}; // sessionId → [{fromUserId, emoji}]

async function loadReactionsForSessions(sessionIds) {
  if (!sessionIds.length) return;
  try {
    const r = await fetch(`${API}/reactions/bulk`, {
      method:'POST', headers:{'Content-Type':'application/json',...auth()},
      body: JSON.stringify({ sessionIds })
    });
    if (r.ok) {
      const data = await r.json();
      // Grouper par sessionId
      data.forEach(rx => {
        if (!reactionsCache[rx.sessionId]) reactionsCache[rx.sessionId]=[];
        reactionsCache[rx.sessionId].push(rx);
      });
    }
  } catch {}
}

function buildReactionsHTML(sessionId, isOwnSession) {
  // Retourne un wrapper DOM avec les bulles de réaction
  const wrap = document.createElement('div');
  wrap.className='tl-reactions-wrap';

  const row = document.createElement('div');
  row.className='tl-reactions';
  row.dataset.sid=sessionId;
  wrap.appendChild(row);

  refreshReactionRow(row, sessionId, isOwnSession);
  return wrap;
}

function refreshReactionRow(row, sessionId, isOwnSession) {
  row.innerHTML='';
  const rxs = reactionsCache[sessionId] || [];

  // Grouper par emoji
  const groups = {};
  rxs.forEach(rx => {
    if (!groups[rx.emoji]) groups[rx.emoji]={ count:0, mine:false };
    groups[rx.emoji].count++;
    if (rx.fromUserId===userId) groups[rx.emoji].mine=true;
  });

  Object.entries(groups).forEach(([emoji, {count, mine}]) => {
    const bub = document.createElement('div');
    bub.className='reaction-bubble'+(mine?' mine':'');
    bub.innerHTML=`${emoji}<span class="r-count">${count}</span>`;
    bub.addEventListener('click', async () => {
      if (mine) {
        await fetch(`${API}/reactions/${sessionId}`, { method:'DELETE', headers:auth() });
        reactionsCache[sessionId]=(reactionsCache[sessionId]||[]).filter(r=>r.fromUserId!==userId);
      } else {
        const res = await fetch(`${API}/reactions/${sessionId}`, {
          method:'POST', headers:{'Content-Type':'application/json',...auth()},
          body: JSON.stringify({emoji})
        });
        if (res.ok) {
          reactionsCache[sessionId]=(reactionsCache[sessionId]||[]).filter(r=>r.fromUserId!==userId);
          reactionsCache[sessionId].push({sessionId, fromUserId:userId, emoji});
        }
      }
      refreshReactionRow(row, sessionId, isOwnSession);
    });
    row.appendChild(bub);
  });

  // Bouton + pour ajouter une réaction (seulement sur sessions des amis ou les siennes)
  const addBtn = document.createElement('div');
  addBtn.className='reaction-add-btn';
  addBtn.textContent='+';

  const picker = document.createElement('div');
  picker.className='reaction-picker';
  REACTION_EMOJIS.forEach(em => {
    const span = document.createElement('span');
    span.className='rp-emoji'; span.textContent=em;
    span.addEventListener('click', async (e) => {
      e.stopPropagation();
      picker.classList.remove('open');
      const res = await fetch(`${API}/reactions/${sessionId}`, {
        method:'POST', headers:{'Content-Type':'application/json',...auth()},
        body: JSON.stringify({emoji:em})
      });
      if (res.ok) {
        reactionsCache[sessionId]=(reactionsCache[sessionId]||[]).filter(r=>r.fromUserId!==userId);
        reactionsCache[sessionId].push({sessionId, fromUserId:userId, emoji:em});
        refreshReactionRow(row, sessionId, isOwnSession);
      }
    });
    picker.appendChild(span);
  });

  addBtn.addEventListener('click', e => {
    e.stopPropagation();
    picker.classList.toggle('open');
  });
  document.addEventListener('click', () => picker.classList.remove('open'), { once:true });

  row.appendChild(addBtn);
  row.appendChild(picker);
}

// ══════════════════════════════════════════════════════════════════════
// MISE À JOUR DE renderTimeline POUR INCLURE LES RÉACTIONS
// ══════════════════════════════════════════════════════════════════════
async function renderTimelineWithReactions(filter='all') {
  const el=$('timelineList'); el.innerHTML='';
  let s=[...sessionsUser].sort((a,b)=>new Date(b.date)-new Date(a.date));
  if(filter!=='all'){const cut=Date.now()-parseInt(filter)*86400000;s=s.filter(x=>new Date(x.date).getTime()>cut);}

  if(!s.length){el.innerHTML='<p style="color:var(--muted);text-align:center;padding:2rem;font-weight:700">Aucune session ici.</p>';}
  else {
    // Charger les réactions en bulk
    const ids = s.map(x=>x._id).filter(Boolean);
    await loadReactionsForSessions(ids);

    let last='';
    s.forEach((x,i)=>{
      const lbl=dateLabel(x.date);
      if(lbl!==last){const h=document.createElement('div');h.className='tl-date-head';h.textContent=lbl;el.appendChild(h);last=lbl;}
      const dur=x.duration?msToR(x.duration):null;
      const geo=x.city?`<span>📍 ${x.city}</span>`:(x.lat!=null?'<span>📍 Géolocalisée</span>':'');
      const entry=document.createElement('div');entry.className='tl-entry';
      entry.innerHTML=`<div class="tl-gutter"><div class="tl-pip"></div>${i<s.length-1?'<div class="tl-line"></div>':''}</div>
        <div class="tl-card" id="tlcard-${x._id}">
          <div class="tl-top"><span class="tl-stars">${starsStr(x.rating)}</span><span class="tl-time">${new Date(x.date).toLocaleTimeString('fr-FR',{hour:'2-digit',minute:'2-digit'})}</span></div>
          <div class="tl-meta">${dur?`<span>⏱ ${dur}</span>`:''}${geo}</div>
          ${x.com?.trim()?`<div class="tl-com">${x.com}</div>`:''}
        </div>`;
      el.appendChild(entry);

      // Ajouter les réactions sous la card
      const card = entry.querySelector('.tl-card');
      if (x._id) card.appendChild(buildReactionsHTML(x._id, true));
    });
  }

  // Cartes Leaflet
  requestAnimationFrame(()=>{
    mapWorld=buildMap('worldMap',sessionsTt);
    mapStats=buildMap('statsMap',sessionsUser);
  });
}

// ══════════════════════════════════════════════════════════════════════
// PWA — SERVICE WORKER + NOTIFICATIONS
// ══════════════════════════════════════════════════════════════════════
function initPWA() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('/service-worker.js').then(reg => {
    console.log('SW enregistré:', reg.scope);
    // Montrer la bannière de notification si pas encore demandé
    if (Notification.permission === 'default' && !localStorage.getItem('notifDismissed')) {
      setTimeout(() => $('notifBanner').classList.add('show'), 3000);
    } else if (Notification.permission === 'granted') {
      scheduleNotifReminder(reg);
    }
  }).catch(err => console.warn('SW échec:', err));
}

async function enableNotifications() {
  $('notifBanner').classList.remove('show');
  const perm = await Notification.requestPermission();
  if (perm === 'granted') {
    const reg = await navigator.serviceWorker.ready;
    scheduleNotifReminder(reg);
  }
}

function dismissNotifBanner() {
  $('notifBanner').classList.remove('show');
  localStorage.setItem('notifDismissed','1');
}

function scheduleNotifReminder(reg) {
  // Si pas de session depuis plus de 3 jours → rappel dans 1 minute (test)
  // En production, calculer le vrai délai
  if (!sessionsUser.length) return;
  const lastTs = Math.max(...sessionsUser.map(s=>new Date(s.date).getTime()));
  const daysSince = Math.floor((Date.now()-lastTs)/86400000);
  if (daysSince >= 3) {
    reg.active?.postMessage({
      type: 'schedule',
      delay: 60000, // 1 min après chargement pour démo — à ajuster
      title: 'GoonTracker 🍆',
      body: `${daysSince} jours sans incident ! Continue comme ça 💪`
    });
  }
}

// ══════════════════════════════════════════════════════════════════════
// REMPLACEMENT DU renderTimeline ORIGINAL PAR LA VERSION AVEC RÉACTIONS
// + CHARGEMENT DES CHALLENGES DANS loadAll
// ══════════════════════════════════════════════════════════════════════
// Override renderTimeline pour utiliser la version avec réactions
const _origRenderTimeline = renderTimeline;
// On réaffecte renderTimeline pour pointer vers la version enrichie
window.renderTimeline = function(filter='all') {
  renderTimelineWithReactions(filter);
};

// Patch loadAll pour charger aussi les challenges
const _origLoadAll = loadAll;
window.loadAll = async function() {
  await _origLoadAll();
  await loadChallenges();
};

// Patch showApp pour init PWA
const _origShowApp = showApp;
window.showApp = async function() {
  await _origShowApp();
  initPWA();
};

// Réattacher les filtres timeline à la nouvelle version
document.querySelectorAll('.tf').forEach(b=>b.addEventListener('click',()=>{
  document.querySelectorAll('.tf').forEach(x=>x.classList.remove('active'));
  b.classList.add('active');
  renderTimelineWithReactions(b.dataset.f);
}));
