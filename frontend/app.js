/* ══ NutCount — app.js v5 (avec géolocalisation + Leaflet) ══════════ */
const API = '/api';
let token = null, userId = null;
let sessionsUser = [], sessionsTt = [], allUsers = [];
let myObjectif = parseInt(localStorage.getItem('objectif') || '3');
let userLat = null, userLng = null;
let worldMap = null, statsMap = null; // instances Leaflet

const $ = id => document.getElementById(id);
const auth = () => ({ Authorization: `Bearer ${token}` });

const JOURS_FULL = ['dimanche','lundi','mardi','mercredi','jeudi','vendredi','samedi'];
const MONTHS = ['janvier','février','mars','avril','mai','juin','juillet','août','septembre','octobre','novembre','décembre'];
const JOURS_LUN_DIM = ['Lun','Mar','Mer','Jeu','Ven','Sam','Dim'];
const JOURS_LUN_DIM_IDX = [1,2,3,4,5,6,0];

// ── GÉOLOCALISATION ───────────────────────────────────────────────────
function initGeo() {
  setGeoStatus('wait', '📍', 'Localisation...');
  if (!navigator.geolocation) {
    setGeoStatus('err', '❌', 'Géoloc non supportée');
    return;
  }
  navigator.geolocation.getCurrentPosition(
    pos => {
      userLat = pos.coords.latitude;
      userLng = pos.coords.longitude;
      setGeoStatus('ok', '✅', `Position captée`);
      updatePopupGeo('ok', '✅', 'Position captée — session géolocalisée');
    },
    err => {
      const msgs = { 1:'Accès refusé', 2:'Position indisponible', 3:'Timeout' };
      setGeoStatus('err', '📍', msgs[err.code] || 'Erreur géoloc');
      updatePopupGeo('err', '📍', 'Position non disponible — session sans localisation');
    },
    { timeout: 8000, maximumAge: 60000, enableHighAccuracy: false }
  );
}

function setGeoStatus(state, icon, label) {
  const dot = $('sbGeoDot'), lbl = $('sbGeoLabel');
  dot.className = 'sbg-dot ' + state;
  dot.textContent = '●';
  lbl.textContent = label;
}

function updatePopupGeo(state, icon, label) {
  const el = $('geoIndicator');
  if (!el) return;
  el.className = 'geo-indicator ' + state;
  $('geoIcon').textContent = icon;
  $('geoStatus').textContent = label;
}

// ── INIT ──────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  token = localStorage.getItem('token');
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
  $('loginBlock').style.display = m === 'login' ? 'flex' : 'none';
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
  else { $('authError').textContent = d.error || 'Identifiants incorrects.'; }
});
$('regBtn').addEventListener('click', async () => {
  const r = await fetch(`${API}/auth/register`, {
    method:'POST', headers:{'Content-Type':'application/json'},
    body: JSON.stringify({ username: $('regUsername').value.trim(), password: $('regPassword').value })
  });
  const d = await r.json();
  const err = $('authError');
  if (r.ok) { err.style.color='#22c55e'; err.textContent='✅ Compte créé ! Connecte-toi.'; switchMode('login'); }
  else { err.style.color='#ef4444'; err.textContent = d.error || 'Erreur.'; }
});
function deconnexion() {
  localStorage.clear(); token = null; userId = null;
  destroyMaps();
  $('app').style.display='none'; $('auth').style.display='flex';
}

// ── SHOW APP ──────────────────────────────────────────────────────────
async function showApp() {
  $('auth').style.display='none'; $('app').style.display='flex';
  initGeo();
  await loadAll();
  navigateTo('dashboard');
}

async function loadAll() {
  const [s, u] = await Promise.all([
    fetch(`${API}/sessions/all`).then(r=>r.json()).catch(()=>[]),
    fetch(`${API}/users/all`, { headers: auth() }).then(r=>r.json()).catch(()=>[])
  ]);
  sessionsTt = Array.isArray(s) ? s : [];
  allUsers   = Array.isArray(u) ? u : [];
  sessionsUser = sessionsTt.filter(x => x.userId === userId);
  const me = allUsers.find(u => u.userId === userId);
  if (me) { $('sbUsername').textContent = me.username; $('avTextarea').value = me.av || ''; }
  renderAll();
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
  document.querySelectorAll('.sn-btn').forEach(b => b.classList.toggle('active', b.dataset.page === page));
  document.querySelectorAll('.page').forEach(p => p.classList.toggle('active', p.id === `page-${page}`));
  // Invalider la taille des cartes Leaflet quand on les rend visible
  setTimeout(() => {
    if (worldMap) worldMap.invalidateSize();
    if (statsMap) statsMap.invalidateSize();
  }, 50);
}

// ── HELPERS ───────────────────────────────────────────────────────────
function msToR(ms) {
  if (!ms||ms<=0) return '—';
  const h=Math.floor(ms/3600000),m=Math.floor((ms%3600000)/60000),s=Math.floor((ms%60000)/1000);
  if(h>0) return `${h}h ${m}m`; if(m>0) return `${m}m ${s}s`; return `${s}s`;
}
function msToHM(ms) {
  if (!ms||ms<=0) return '—';
  return `${Math.floor(ms/3600000)}h ${String(Math.floor((ms%3600000)/60000)).padStart(2,'0')}`;
}
function longestAbsti(ts) {
  if (ts.length<2) return 0;
  const s=[...ts].sort((a,b)=>b-a); let max=0;
  for(let i=0;i<s.length-1;i++) max=Math.max(max,s[i]-s[i+1]);
  return max;
}
function starsStr(n) { return '★'.repeat(Math.round(n))+'☆'.repeat(5-Math.round(n)); }
function dateLabel(d) {
  const diff=Math.floor((Date.now()-new Date(d).getTime())/86400000);
  if(diff===0) return "Aujourd'hui"; if(diff===1) return "Hier";
  return new Date(d).toLocaleDateString('fr-FR',{day:'numeric',month:'long'});
}
function buildStats() {
  return allUsers.map(u => {
    const s = sessionsTt.filter(x=>x.userId===u.userId);
    const ts = s.map(x=>new Date(x.date).getTime());
    return { ...u, nbses:s.length,
      avgRating:s.length?s.reduce((a,x)=>a+x.rating,0)/s.length:0,
      maxDur:s.length?Math.max(...s.map(x=>x.duration||0)):0,
      nofap:longestAbsti(ts), sessions:s };
  });
}

// ── CARTE LEAFLET ─────────────────────────────────────────────────────
function destroyMaps() {
  if (worldMap) { worldMap.remove(); worldMap = null; }
  if (statsMap) { statsMap.remove(); statsMap = null; }
}

/**
 * Regroupe les sessions géolocalisées par cellule de ~50km
 * et retourne un tableau { lat, lng, count, cities }
 */
function clusterSessions(sessions, gridDeg = 0.5) {
  const clusters = {};
  sessions.forEach(s => {
    if (s.lat == null || s.lng == null) return;
    const clat = Math.round(s.lat / gridDeg) * gridDeg;
    const clng = Math.round(s.lng / gridDeg) * gridDeg;
    const key = `${clat},${clng}`;
    if (!clusters[key]) clusters[key] = { lat: clat, lng: clng, count: 0, cities: new Set() };
    clusters[key].count++;
    if (s.city) clusters[key].cities.add(s.city);
  });
  return Object.values(clusters).map(c => ({ ...c, cities: [...c.cities] }));
}

function buildLeafletMap(containerId, sessions, options = {}) {
  const existing = containerId === 'worldMap' ? worldMap : statsMap;
  if (existing) { existing.remove(); }

  const map = L.map(containerId, {
    center: [20, 10],
    zoom: options.zoom || 2,
    scrollWheelZoom: true,
    zoomControl: true,
  });

  // Tuiles OpenStreetMap style clair et épuré (CartoDB Positron)
  L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> © <a href="https://carto.com/">CARTO</a>',
    subdomains: 'abcd',
    maxZoom: 19,
  }).addTo(map);

  const clusters = clusterSessions(sessions);
  const maxCount = Math.max(...clusters.map(c => c.count), 1);

  clusters.forEach((c, i) => {
    const pct = c.count / maxCount;
    // Rayon : 8px min → 50px max, logarithmique pour éviter les monstres
    const radius = 8 + Math.log1p(c.count) / Math.log1p(maxCount) * 42;
    const opacity = 0.35 + pct * 0.45;

    const circle = L.circleMarker([c.lat, c.lng], {
      radius,
      fillColor: '#8b5cf6',
      color: '#6d28d9',
      weight: 2,
      opacity: 0.8,
      fillOpacity: opacity,
    }).addTo(map);

    const cityStr = c.cities.length
      ? c.cities.slice(0, 3).join(', ') + (c.cities.length > 3 ? '…' : '')
      : 'Zone inconnue';

    circle.bindPopup(`
      <div class="map-popup-city">📍 ${cityStr}</div>
      <div class="map-popup-count">${c.count} session${c.count > 1 ? 's' : ''}</div>
    `);
  });

  // Si aucune session géolocalisée, afficher un message
  if (clusters.length === 0) {
    const msg = L.control({ position: 'topright' });
    msg.onAdd = () => {
      const div = L.DomUtil.create('div');
      div.style.cssText = 'background:white;padding:8px 12px;border-radius:8px;font-size:12px;font-weight:700;color:#9090a8;border:2px solid #e8e8f0';
      div.textContent = '📭 Pas encore de sessions géolocalisées';
      return div;
    };
    msg.addTo(map);
  }

  // Zoomer sur les données si elles existent
  if (clusters.length > 0 && options.fitBounds !== false) {
    const bounds = L.latLngBounds(clusters.map(c => [c.lat, c.lng]));
    map.fitBounds(bounds.pad(0.3), { maxZoom: 8 });
  }

  return map;
}

// ── DASHBOARD ─────────────────────────────────────────────────────────
function renderDashboard() {
  const ts = sessionsUser.map(s=>new Date(s.date).getTime());
  const streak = ts.length ? Math.floor((Date.now()-Math.max(...ts))/86400000) : 0;
  const rec = Math.round(longestAbsti(ts)/86400000);
  $('heroStreak').textContent = streak; $('sbStreakMini').textContent = streak;
  $('heroRecord').textContent = rec || '—';
  $('heroTotal').textContent = sessionsUser.length;
  const avg = sessionsUser.length ? sessionsUser.reduce((a,s)=>a+s.rating,0)/sessionsUser.length : 0;
  $('heroAvg').textContent = sessionsUser.length ? avg.toFixed(1)+' ⭐' : '—';
  renderObjectif();
  renderHeatmap('heatmap', sessionsUser);
  renderFact('factText');
}

function renderObjectif() {
  $('objVal').textContent = myObjectif; $('objMax').textContent = myObjectif;
  const wk = sessionsUser.filter(s=>new Date(s.date).getTime()>Date.now()-7*86400000).length;
  $('objCur').textContent = wk;
  const pct = Math.min(100, myObjectif>0 ? wk/myObjectif*100 : 0);
  const bar = $('objBar'); bar.style.width = pct+'%';
  bar.className = 'os-bar'+(wk>myObjectif?' over':'');
  const ems = ['😇','😊','😎','😬','😰','😱'];
  $('objEmoji').textContent = ems[Math.min(ems.length-1, Math.round(pct/100*(ems.length-1)))];
}
function changeObj(delta) {
  myObjectif = Math.max(1, myObjectif+delta);
  localStorage.setItem('objectif', myObjectif); renderObjectif();
}

function renderHeatmap(elId, sessions) {
  const el=$(elId); if(!el) return; el.innerHTML='';
  const WEEKS=12, today=new Date(); today.setHours(23,59,59,999);
  const start=new Date(today); start.setDate(start.getDate()-WEEKS*7+1);
  const counts={};
  sessions.forEach(s=>{const k=new Date(s.date).toDateString();counts[k]=(counts[k]||0)+1;});
  for(let w=0;w<WEEKS;w++){
    const col=document.createElement('div'); col.className='hm-week';
    for(let d=0;d<7;d++){
      const date=new Date(start); date.setDate(start.getDate()+w*7+d);
      const cell=document.createElement('div'); cell.className='hm-day';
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

const FACTS_TPL = [
  d=>`${d.pctTue}% des utilisateurs préfèrent le mardi 👀`,
  d=>`La note moyenne sur l'app est de ${d.avgAll}/5 ⭐`,
  d=>`L'intervalle moyen entre sessions : ${d.avgInt} jours`,
  d=>`Le jour le plus populaire : le ${d.topDay} 📅`,
  d=>`${d.total} sessions enregistrées au total 🍆`,
  d=>`Record d'abstinence : ${d.maxAb} jours 🏆`,
  d=>`En moyenne : ${d.avgWk} sessions par semaine`,
  d=>`${d.geoCount} sessions géolocalisées sur ${d.total} 🌍`,
];
function renderFact(elId) {
  const el=$(elId); if(!el) return;
  if(!sessionsTt.length){ el.textContent='Pas encore de données !'; return; }
  const dc={};
  sessionsTt.forEach(s=>{const j=JOURS_FULL[new Date(s.date).getDay()];dc[j]=(dc[j]||0)+1;});
  const topDay=Object.entries(dc).sort((a,b)=>b[1]-a[1])[0]?.[0]||'lundi';
  const avgAll=(sessionsTt.reduce((a,s)=>a+s.rating,0)/sessionsTt.length).toFixed(1);
  const ts=sessionsTt.map(s=>new Date(s.date).getTime()).sort((a,b)=>b-a);
  let g=0,gc=0; for(let i=0;i<ts.length-1;i++){g+=ts[i]-ts[i+1];gc++;}
  const avgInt=gc>0?(g/gc/86400000).toFixed(1):0;
  const maxAb=Math.round(longestAbsti(ts)/86400000);
  const avgWk=(sessionsTt.length/Math.max(1,Math.ceil((Date.now()-Math.min(...ts))/604800000))).toFixed(1);
  const pctTue=Math.round((dc['mardi']||0)/sessionsTt.length*100);
  const geoCount=sessionsTt.filter(s=>s.lat!=null).length;
  const idx=Math.floor(Date.now()/86400000)%FACTS_TPL.length;
  el.textContent=FACTS_TPL[idx]({pctTue,avgAll,avgInt,topDay,total:sessionsTt.length,maxAb,avgWk,geoCount});
}

// ── LEADERBOARD ───────────────────────────────────────────────────────
function renderLeaderboard() {
  renderFact('factTextLb');
  renderRank($('triSelect').value);
  // Carte mondiale — toutes les sessions géolocalisées
  worldMap = buildLeafletMap('worldMap', sessionsTt);
}

async function renderRank(type) {
  const stats=buildStats(), t=parseInt(type);
  let sorted, valFn;
  if(t===1){sorted=[...stats].sort((a,b)=>a.nbses-b.nbses);valFn=u=>`${u.nbses} sess.`;}
  else if(t===2){sorted=[...stats].sort((a,b)=>b.nofap-a.nofap);valFn=u=>msToR(u.nofap);}
  else if(t===3){sorted=[...stats].sort((a,b)=>b.avgRating-a.avgRating);valFn=u=>`${u.avgRating.toFixed(1)}⭐`;}
  else{sorted=[...stats].sort((a,b)=>b.maxDur-a.maxDur);valFn=u=>msToR(u.maxDur);}

  const pos=sorted.findIndex(u=>u.userId===userId)+1;
  $('myPos').textContent=`${pos} / ${sorted.length}`;

  // Podium top 3
  const pod=$('podium'); pod.innerHTML='';
  const podOrder=[1,0,2];
  const crowns=['🥇','🥈','🥉'];
  const avatars=['😎','🤓','😏','🧐','🥸','😤'];
  podOrder.forEach(idx=>{
    const u=sorted[idx]; if(!u) return;
    const col=document.createElement('div'); col.className='podium-col';
    col.innerHTML=`
      <div class="pod-avatar">${avatars[idx%avatars.length]}<span class="pod-crown">${crowns[idx]}</span></div>
      <div class="pod-name">${u.username}</div>
      <div class="pod-block p${idx+1}">${idx+1}</div>
      <div class="pod-val">${valFn(u)}</div>`;
    col.addEventListener('click',()=>openModal(u.userId));
    pod.appendChild(col);
  });

  // Liste à partir du 4e
  const list=$('classement'); list.innerHTML='';
  sorted.slice(3).forEach((u,i)=>{
    const li=document.createElement('li');
    li.className=u.userId===userId?'is-me':'';
    li.innerHTML=`<span class="li-pos">${i+4}</span><span class="li-name">${u.username}${u.userId===userId?' (toi)':''}</span><span class="li-val">${valFn(u)}</span>`;
    li.addEventListener('click',()=>openModal(u.userId));
    list.appendChild(li);
  });
}
$('triSelect').addEventListener('change', e=>renderRank(e.target.value));

// ── STATS ─────────────────────────────────────────────────────────────
function renderStats() {
  renderRecords(); renderEvo(); renderWeird(); renderAch(); renderDayChart();
  // Mini carte stats — sessions de l'utilisateur seulement
  statsMap = buildLeafletMap('statsMap', sessionsUser, { zoom: 4 });
}

function renderRecords() {
  if(!sessionsUser.length){$('recordsList').innerHTML='<p style="color:var(--muted);font-size:.8rem;padding:.4rem">Logge des sessions d\'abord !</p>';return;}
  const ts=sessionsUser.map(s=>new Date(s.date).getTime());
  const ab=Math.round(longestAbsti(ts)/86400000);
  const maxDur=Math.max(...sessionsUser.map(s=>s.duration||0));
  const dayCounts={};sessionsUser.forEach(s=>{const k=new Date(s.date).toDateString();dayCounts[k]=(dayCounts[k]||0)+1;});
  let maxWk=0;
  for(let i=0;i<12;i++){const a=Date.now()-(i+1)*7*86400000,b=Date.now()-i*7*86400000;maxWk=Math.max(maxWk,sessionsUser.filter(s=>{const t=new Date(s.date).getTime();return t>=a&&t<b;}).length);}
  const geoCount=sessionsUser.filter(s=>s.lat!=null).length;
  const rows=[
    ['🏅 Record abstinence',ab+' jours'],
    ['⭐ Meilleure note',Math.max(...sessionsUser.map(s=>s.rating))+'/5'],
    ['⏱ Plus longue durée',msToR(maxDur)],
    ['🔥 Max en 1 jour',Math.max(...Object.values(dayCounts))+' sessions'],
    ['📅 Max en 1 semaine',maxWk+' sessions'],
    ['🌍 Sessions géolocalisées',`${geoCount} / ${sessionsUser.length}`],
  ];
  $('recordsList').innerHTML=rows.map(([l,v])=>`<div class="record-row"><span class="rr-label">${l}</span><span class="rr-val">${v}</span></div>`).join('');
}

function renderEvo() {
  const now=Date.now(),w7=7*86400000;
  const tw=sessionsUser.filter(s=>new Date(s.date).getTime()>now-w7);
  const lw=sessionsUser.filter(s=>{const t=new Date(s.date).getTime();return t>now-2*w7&&t<=now-w7;});
  const metrics=[
    {lbl:'Sessions',now:tw.length,prev:lw.length,fmt:n=>n},
    {lbl:'Note moyenne',now:tw.length?tw.reduce((a,s)=>a+s.rating,0)/tw.length:0,prev:lw.length?lw.reduce((a,s)=>a+s.rating,0)/lw.length:0,fmt:n=>n.toFixed(1)},
  ];
  $('evoList').innerHTML=metrics.map(m=>{
    const delta=m.now-m.prev,pct=m.prev>0?Math.round(Math.abs(delta)/m.prev*100):0;
    const dir=delta>0?'up':delta<0?'down':'same';
    const arrow=delta>0?'↑ +':delta<0?'↓ −':'→ ';
    return `<div class="evo-item"><span class="evo-lbl">${m.lbl} (cette semaine)</span><div class="evo-right"><span class="evo-now">${m.fmt(m.now)}</span><span class="evo-badge ${dir}">${arrow}${pct}%</span></div></div>`;
  }).join('');
}

function renderWeird() {
  if(!sessionsUser.length){$('weirdGrid').innerHTML='';return;}
  const hc={};sessionsUser.forEach(s=>{const h=new Date(s.date).getHours();hc[h]=(hc[h]||0)+1;});
  const mc={};sessionsUser.forEach(s=>{const m=new Date(s.date).getMonth();mc[m]=(mc[m]||0)+1;});
  const ts=sessionsUser.map(s=>new Date(s.date).getTime()).sort((a,b)=>b-a);
  let gaps=[];for(let i=0;i<ts.length-1;i++)gaps.push(ts[i]-ts[i+1]);
  const avgGap=gaps.length?(gaps.reduce((a,b)=>a+b,0)/gaps.length/86400000).toFixed(1):0;
  const dc2={};sessionsUser.forEach(s=>{const j=JOURS_FULL[new Date(s.date).getDay()];dc2[j]=(dc2[j]||0)+1;});
  // Ville la plus fréquente
  const cityCounts={};sessionsUser.forEach(s=>{if(s.city)cityCounts[s.city]=(cityCounts[s.city]||0)+1;});
  const topCity=Object.entries(cityCounts).sort((a,b)=>b[1]-a[1])[0]?.[0]||'—';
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

const ACHS=[
  {em:'🌱',lbl:'Première session',fn:u=>u.length>=1},
  {em:'🔟',lbl:'10 sessions',fn:u=>u.length>=10},
  {em:'💯',lbl:'100 sessions',fn:u=>u.length>=100},
  {em:'🧘',lbl:"7 jours d'abstinence",fn:u=>longestAbsti(u.map(s=>new Date(s.date).getTime()))>=7*86400000},
  {em:'🏔️',lbl:"30 jours d'abstinence",fn:u=>longestAbsti(u.map(s=>new Date(s.date).getTime()))>=30*86400000},
  {em:'⭐',lbl:'Note parfaite 5/5',fn:u=>u.some(s=>s.rating>=5)},
  {em:'⚡',lbl:'Session < 1 min',fn:u=>u.some(s=>s.duration>0&&s.duration<60000)},
  {em:'🏃',lbl:'Session > 30 min',fn:u=>u.some(s=>s.duration>=1800000)},
  {em:'📝',lbl:'10 commentaires',fn:u=>u.filter(s=>s.com?.trim()).length>=10},
  {em:'🔥',lbl:'5 sess. en 1 semaine',fn:u=>u.filter(s=>new Date(s.date).getTime()>Date.now()-7*86400000).length>=5},
  {em:'🎖️',lbl:"30 jours sur l'app",fn:()=>{const me=allUsers.find(u=>u.userId===userId);return me&&(Date.now()-new Date(me.date).getTime())>=30*86400000;}},
  {em:'👑',lbl:'50 sessions',fn:u=>u.length>=50},
  {em:'🌍',lbl:'Session géolocalisée',fn:u=>u.some(s=>s.lat!=null)},
];
function renderAch() {
  $('achGrid').innerHTML=ACHS.map(a=>{
    const ok=a.fn(sessionsUser);
    return `<div class="ach-item ${ok?'unlocked':'locked'}"><span class="ach-em">${a.em}</span><span class="ach-text">${a.lbl}</span></div>`;
  }).join('');
}

function renderDayChart() {
  const counts=Array(7).fill(0);
  sessionsUser.forEach(s=>{
    const dayIdx=new Date(s.date).getDay();
    const lunIdx=JOURS_LUN_DIM_IDX.indexOf(dayIdx);
    if(lunIdx>=0) counts[lunIdx]++;
  });
  const max=Math.max(...counts,1);
  $('dayChart').innerHTML=JOURS_LUN_DIM.map((j,i)=>{
    const pct=counts[i]/max*100;
    return `<div class="dc-col"><div class="dc-bar" style="height:${pct}%" data-n="${counts[i]}"></div><div class="dc-lbl">${j}</div></div>`;
  }).join('');
}

// ── TIMELINE ──────────────────────────────────────────────────────────
function renderTimeline(filter='all') {
  const el=$('timelineList'); el.innerHTML='';
  let s=[...sessionsUser].sort((a,b)=>new Date(b.date)-new Date(a.date));
  if(filter!=='all'){const cut=Date.now()-parseInt(filter)*86400000;s=s.filter(x=>new Date(x.date).getTime()>cut);}
  if(!s.length){el.innerHTML='<p style="color:var(--muted);text-align:center;padding:2rem;font-weight:700">Aucune session ici.</p>';return;}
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
document.querySelectorAll('.tf').forEach(b=>b.addEventListener('click',()=>{
  document.querySelectorAll('.tf').forEach(x=>x.classList.remove('active'));
  b.classList.add('active'); renderTimeline(b.dataset.f);
}));

// ── PROFIL ────────────────────────────────────────────────────────────
function renderProfil() {
  const me=allUsers.find(u=>u.userId===userId); if(!me) return;
  $('mpName').textContent=me.username;
  const days=Math.round((Date.now()-new Date(me.date).getTime())/86400000);
  $('mpSince').textContent=`Membre depuis ${days} jour${days>1?'s':''}`;
  $('mpTotal').textContent=sessionsUser.length;
  const avg=sessionsUser.length?sessionsUser.reduce((a,s)=>a+s.rating,0)/sessionsUser.length:0;
  $('mpAvg').textContent=avg.toFixed(1);
  const ts=sessionsUser.map(s=>new Date(s.date).getTime());
  $('mpAbsti').textContent=Math.round(longestAbsti(ts)/86400000)+'j';
  const el=$('agentList'); el.innerHTML='';
  const emojis=['😎','🤓','😏','🧐','🥸','😤','😵','🤯','😈','🫠'];
  buildStats().sort((a,b)=>b.nbses-a.nbses).forEach((u,i)=>{
    const div=document.createElement('div');
    div.className='agent-row'+(u.userId===userId?' is-me':'');
    div.innerHTML=`<span class="ar-em">${emojis[i%emojis.length]}</span><span class="ar-name">${u.username}${u.userId===userId?' (toi)':''}</span><span class="ar-stat">${u.nbses} sess. · ★${u.avgRating.toFixed(1)}</span>`;
    div.addEventListener('click',()=>openModal(u.userId));
    el.appendChild(div);
  });
}

function openModal(uid) {
  const u=buildStats().find(x=>x.userId===uid); if(!u) return;
  const uObj=allUsers.find(x=>x.userId===uid);
  const days=uObj?Math.round((Date.now()-new Date(uObj.date).getTime())/86400000):0;
  const ts=u.sessions.map(s=>new Date(s.date).getTime());
  $('pmName').textContent=u.username; $('pmSince').textContent=`Membre depuis ${days} jours`;
  $('pmTotal').textContent=u.nbses; $('pmAvg').textContent=u.avgRating.toFixed(1);
  $('pmAbsti').textContent=Math.round(longestAbsti(ts)/86400000)+'j';
  renderHeatmap('pmHeatmap',u.sessions);
  $('profileModal').classList.add('open');
}
function closeModal(){$('profileModal').classList.remove('open');}

// ── POPUP SESSION ─────────────────────────────────────────────────────
$('openPopup').addEventListener('click', () => {
  $('popup').classList.add('show');
  setStars(3);
  // Rafraîchir l'état geo dans le popup
  if (userLat !== null) {
    updatePopupGeo('ok','✅',`Position captée — session géolocalisée`);
  } else {
    updatePopupGeo('','📍','Position non disponible — session sans localisation');
  }
});
$('closePopup').addEventListener('click', closePopup);
$('popupOverlay').addEventListener('click', closePopup);
function closePopup(){ $('popup').classList.remove('show'); $('addError').textContent=''; }

function setStars(v){
  $('note').value=v; $('noteDisplay').textContent=v+' / 5';
  document.querySelectorAll('.star').forEach(s=>s.classList.toggle('active',parseInt(s.dataset.v)<=v));
}
document.querySelectorAll('.star').forEach(s=>s.addEventListener('click',()=>setStars(parseInt(s.dataset.v))));

$('addButton').addEventListener('click', async () => {
  const note=parseInt($('note').value);
  const com=$('comment').value.trim();
  const min=parseInt($('minutes').value)||0, sec=parseInt($('seconds').value)||0;

  const body = {
    rating: note, com,
    duration: (min*60+sec)*1000,
    lat: userLat,
    lng: userLng,
  };

  const r = await fetch(`${API}/sessions`, {
    method:'POST',
    headers:{'Content-Type':'application/json',...auth()},
    body: JSON.stringify(body)
  });

  if (r.ok) {
    const d = await r.json();
    sessionsTt.unshift(d.session); sessionsUser.unshift(d.session);
    renderAll(); closePopup();
    $('comment').value=''; $('minutes').value=''; $('seconds').value='';
    // Animation sur le compteur
    const el=$('heroTotal');
    el.style.transform='scale(1.3)'; el.style.transition='none';
    setTimeout(()=>{ el.style.transform='scale(1)'; el.style.transition='transform .4s cubic-bezier(.34,1.56,.64,1)'; },150);
  } else {
    const d=await r.json(); $('addError').textContent=d.error||'Erreur.';
  }
});

// ── AV SAVE ───────────────────────────────────────────────────────────
let avT;
$('avTextarea').addEventListener('input', () => {
  clearTimeout(avT);
  avT = setTimeout(async () => {
    if (!token) return;
    await fetch(`${API}/auth/av`, {
      method:'POST', headers:{'Content-Type':'application/json',...auth()},
      body: JSON.stringify({ av: $('avTextarea').value })
    }).catch(()=>{});
  }, 1500);
});