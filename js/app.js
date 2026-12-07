{
/* ================= основа ================= */
const L = window.I18N;
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today = () => { const d = new Date(); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'); };
const hash = s => { let h = 0; for (const c of String(s)) h = (h*31 + c.charCodeAt(0)) | 0; return Math.abs(h); };
const store = { get(k){ try { return localStorage.getItem(k); } catch(e) { return null; } }, set(k,v){ try { localStorage.setItem(k,v); } catch(e) {} }, del(k){ try { localStorage.removeItem(k); } catch(e) {} } };
const KEY = 'bookshelf.v1';
const ST = ['want','reading','read','dropped'];
const TABS = ['all','reading','want','read','dropped','fav'];
const PALETTE = ['#6b3b7a','#2f5d8a','#a2453b','#2e6b62','#8a5a2b','#4a3f8f','#9b3a63','#35556b','#7a6a2e','#5b2d4f'];
const NICK_RE = /^[a-z0-9_]{3,20}$/;

/* ================= язык ================= */
let lang = store.get(KEY+':lang');
if (!L[lang]) { const n = (navigator.language||'ru').slice(0,2); lang = L[n] ? n : 'ru'; }
function t(k, vars){
  let v = L[lang][k] ?? L.ru[k] ?? k;
  if (typeof v === 'string' && vars) v = v.replace(/\{(\w+)\}/g, (m,n) => vars[n] ?? '');
  return v;
}
function pl(k, n){
  const f = t(k); if (!Array.isArray(f)) return f;
  if (f.length === 1) return f[0];
  if (f.length === 2) return n === 1 ? f[0] : f[1];
  const m = n%10, h = n%100; return m===1&&h!==11 ? f[0] : m>=2&&m<=4&&(h<10||h>=20) ? f[1] : f[2];
}
function applyStatic(){
  document.documentElement.lang = t('_html');
  document.querySelectorAll('[data-i18n]').forEach(e => e.textContent = t(e.dataset.i18n));
  document.querySelectorAll('[data-i18n-ph]').forEach(e => { e.placeholder = t(e.dataset.i18nPh); e.setAttribute('aria-label', t(e.dataset.i18nPh)); });
  $('fab').setAttribute('aria-label', t('theme'));
  const opts = Object.keys(L).map(k => `<option value="${k}"${k===lang?' selected':''}>${k.toUpperCase()} · ${esc(L[k]._name)}</option>`).join('');
  $('alang').innerHTML = opts;
  $('langb').textContent = lang.toUpperCase(); $('langb').setAttribute('aria-label', L[lang]._name);
  $('lmenu').innerHTML = Object.keys(L).map(k => `<button type="button" data-l="${k}" aria-current="${k===lang}">${esc(L[k]._name)}</button>`).join('');
}
function setLang(l){
  if (!L[l]) return; lang = l; store.set(KEY+':lang', l);
  if (fbAuth) fbAuth.languageCode = l === 'ky' ? 'ru' : l;
  applyStatic(); applyTheme(); renderAll(); renderMe();
  if (!$('auth').hidden) renderAuth(true);
  if (lastResults.length || lastQ) renderResults(); else searchIdle();
}
$('langb').addEventListener('click', e => { e.stopPropagation(); $('menu').hidden = true; const m = $('lmenu'); m.hidden = !m.hidden; $('langb').setAttribute('aria-expanded', !m.hidden); });
$('lmenu').addEventListener('click', e => { const b = e.target.closest('[data-l]'); if (!b) return; $('lmenu').hidden = true; setLang(b.dataset.l); });
let view = 'shelves';
function searchIdle(){ if (lastQ) return; $('rtitle').textContent = ''; $('rbody').innerHTML = `<div class="empty"><img class="tym" src="img/tyun-wave.svg" alt="">${esc(t('search_hint'))}</div>`; }
function setView(v, noFocus){
  view = v; $('vshelves').hidden = v !== 'shelves'; $('vsearch').hidden = v !== 'search';
  document.querySelectorAll('#views [data-v]').forEach(b => b.setAttribute('aria-current', String(b.dataset.v === v)));
  try { sessionStorage.setItem('tb.view', v); } catch(e) {}
  window.scrollTo({ top:0 });
  if (v === 'search' && !noFocus && !lastResults.length && matchMedia('(min-width:701px)').matches) $('q').focus();
}
$('views').addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) setView(b.dataset.v); });
$('logo').addEventListener('click', e => { e.preventDefault(); setView('shelves');
  const m = $('logo').querySelector('.tyun'); if (!m) return;
  m.classList.remove('hop'); void m.offsetWidth; m.classList.add('hop');
  const hrt = document.createElement('i'); hrt.className = 'tyh'; hrt.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18"><path fill="#ff6fa3" d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.7 4.5c2.1 0 3.6 1.2 4.3 2.4.7-1.2 2.2-2.4 4.3-2.4 3.7 0 5.8 3.9 4.3 7.3C19.5 16.4 12 21 12 21z"/></svg>';
  hrt.style.left = (14 + Math.random() * 20) + 'px'; $('logo').appendChild(hrt); setTimeout(() => hrt.remove(), 1200); });
$('alang').addEventListener('change', e => setLang(e.target.value));

function toast(msg){ const el = $('toast'); el.textContent = msg; el.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(()=>el.classList.remove('show'), 2600); }

/* ================= состояние ================= */
let db = { books:{} }, tab = 'all', lastResults = [], loading = false;
let fbAuth = null, fs = null, uid = null, me = null, unsubBooks = null, unsubMe = null;
const cloud = !!(window.FIREBASE_CONFIG && window.firebase);

/* ================= темы ================= */
const THEMES = {
  soft:{}, dark:{bg:'#121014',acc:'#ff6b95'}, neon:{bg:'#07060d',ink:'#f4eeff',acc:'#ff2bd6',skin:'neon'},
  pastel:{bg:'#fbf7ff',ink:'#2b2340',acc:'#9b7bea'}, mini:{bg:'#ffffff',ink:'#000000',acc:'#111111',skin:'mini'},
  coffee:{bg:'#f8f2ec',ink:'#2a1f18',acc:'#b5653a'}, ocean:{bg:'#0b1622',ink:'#e8f1fa',acc:'#3fbfff'}, cyber:{bg:'#0a0f0a',ink:'#e6ffe9',acc:'#c6ff2e',skin:'neon'}
};
const lum = h => { const n = parseInt(h.slice(1),16), c = [n>>16&255,n>>8&255,n&255].map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4}); return .2126*c[0]+.7152*c[1]+.0722*c[2]; };
const okHex = h => /^#[0-9a-f]{6}$/i.test(h||'');
let theme = { id:'soft' };
try { const x = JSON.parse(store.get(KEY+':theme')||'null'); if (x && x.id) theme = x; } catch(e) {}
function effSkin(x){ return x.skin !== undefined ? x.skin : ((THEMES[x.id]||{}).skin || ''); }
function applyTheme(){
  const r = document.documentElement.style, th = theme.id==='custom' ? theme : (THEMES[theme.id]||THEMES.soft);
  ['--bg','--ink','--acc','--onacc','color-scheme'].forEach(v=>r.removeProperty(v));
  const sk = effSkin(theme); document.documentElement.dataset.skin = sk; $('glow').checked = sk === 'neon';
  if (snow && snow.on) snow.col = lum(getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#fff') > .55 ? '125,150,200' : '255,255,255';
  if (okHex(th.bg)) { const dark = lum(th.bg) < .3; r.setProperty('--bg', th.bg); r.setProperty('--ink', okHex(th.ink) ? th.ink : dark ? '#f3f0f4' : '#17151a'); r.setProperty('color-scheme', dark ? 'dark' : 'light'); }
  if (okHex(th.acc)) { r.setProperty('--acc', th.acc); r.setProperty('--onacc', lum(th.acc) > .45 ? '#111' : '#fff'); }
  $('cbg').value = okHex(th.bg) ? th.bg : (matchMedia('(prefers-color-scheme: dark)').matches ? '#121014' : '#ffffff');
  $('cacc').value = okHex(th.acc) ? th.acc : '#e8507a';
  $('sw').innerHTML = Object.entries(THEMES).map(([k,v])=>`<button type="button" data-th="${k}" aria-pressed="${theme.id===k}"><i style="background:${v.bg||'#ffffff'};--a:${v.acc||'#e8507a'}"></i>${esc(t('th_'+k))}</button>`).join('');
}
function setTheme(x){ theme = x; store.set(KEY+':theme', JSON.stringify(x)); applyTheme(); if (uid) libDoc().set({ theme }, { merge:true }).catch(()=>{}); }
$('fab').addEventListener('click', e => { e.stopPropagation(); const p = $('tpanel'); p.hidden = !p.hidden; $('fab').setAttribute('aria-expanded', !p.hidden); });
document.addEventListener('click', e => {
  const inside = sel => e.composedPath().some(n => n.matches && n.matches(sel));
  if (!$('tpanel').hidden && !inside('#tpanel,#fab')) { $('tpanel').hidden = true; $('fab').setAttribute('aria-expanded', false); }
  if (!$('menu').hidden && !inside('#menu,#me')) { $('menu').hidden = true; $('me').setAttribute('aria-expanded', false); }
  if (!$('lmenu').hidden && !inside('#lmenu,#langb')) { $('lmenu').hidden = true; $('langb').setAttribute('aria-expanded', false); }
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') { $('tpanel').hidden = true; $('menu').hidden = true; $('lmenu').hidden = true; } });
$('sw').addEventListener('click', e => { const b = e.target.closest('[data-th]'); if (b) setTheme({ id:b.dataset.th }); });
const customOf = () => { const base = theme.id === 'custom' ? theme : (THEMES[theme.id] || {});
  const ink = $('cbg').value.toLowerCase() === String(base.bg||'').toLowerCase() ? base.ink : undefined;
  const x = { id:'custom', bg:$('cbg').value, acc:$('cacc').value, skin:effSkin(theme) }; if (ink) x.ink = ink; return x; };
$('cbg').addEventListener('change', () => setTheme(customOf())); $('cacc').addEventListener('change', () => setTheme(customOf()));
$('cbg').addEventListener('input', () => { theme = customOf(); applyTheme(); });
$('cacc').addEventListener('input', () => { theme = customOf(); applyTheme(); });
/* ---------- новогодний снег ---------- */
const snow = { on:false, raf:0, flakes:[], ctx:null, w:0, h:0, col:'#fff' };
function snowDefault(){ const v = store.get(KEY+':snow'); if (v === '1' || v === '0') return v === '1'; const m = new Date().getMonth(); return m === 11 || m === 0; }
function snowResize(){ const c = $('snow'), r = Math.min(devicePixelRatio || 1, 2); snow.w = innerWidth; snow.h = innerHeight; c.width = snow.w * r; c.height = snow.h * r; snow.ctx.setTransform(r, 0, 0, r, 0, 0); }
function snowStart(){
  const c = $('snow'); snow.ctx = c.getContext('2d'); snowResize(); c.hidden = false;
  const few = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const n = Math.round(Math.min(70, snow.w / (few ? 40 : 20)));
  snow.flakes = Array.from({ length:n }, () => ({ x:Math.random() * snow.w, y:Math.random() * snow.h, r:1 + Math.random() * 2.4, v:(few ? .15 : .35) + Math.random() * .6, p:Math.random() * 6.28, a:.35 + Math.random() * .5 }));
  snow.col = lum(getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#fff') > .55 ? '125,150,200' : '255,255,255';
  cancelAnimationFrame(snow.raf); let last = performance.now();
  const step = now => { const dt = Math.min(50, now - last) / 16.7; last = now; const x = snow.ctx; x.clearRect(0, 0, snow.w, snow.h);
    for (const f of snow.flakes) { f.y += f.v * dt; f.p += .01 * dt; f.x += Math.sin(f.p) * .3 * dt;
      if (f.y > snow.h + 5) { f.y = -5; f.x = Math.random() * snow.w; } if (f.x > snow.w + 5) f.x = -5; if (f.x < -5) f.x = snow.w + 5;
      x.beginPath(); x.arc(f.x, f.y, f.r, 0, 6.283); x.fillStyle = `rgba(${snow.col},${f.a})`; x.fill(); }
    snow.raf = requestAnimationFrame(step); };
  snow.raf = requestAnimationFrame(step);
}
function setSnow(on, save){
  snow.on = on; $('snowt').checked = on; if (save) store.set(KEY+':snow', on ? '1' : '0');
  if (on) { document.documentElement.dataset.snow = '1'; snowStart(); }
  else { delete document.documentElement.dataset.snow; cancelAnimationFrame(snow.raf); $('snow').hidden = true; }
}
$('snowt').addEventListener('change', e => setSnow(e.target.checked, true));
addEventListener('resize', () => { if (snow.on) snowResize(); });
$('glow').addEventListener('change', e => { const sk = effSkin(theme); setTheme(Object.assign({}, theme, { skin: e.target.checked ? 'neon' : (sk === 'neon' ? '' : sk) })); });

/* ================= книги: вид ================= */
function cover(b){
  const col = PALETTE[hash(b.title + b.authors) % PALETTE.length];
  const img = b.cover && /^https:\/\//.test(b.cover) ? `<img src="${esc(b.cover)}" alt="" loading="lazy" onerror="this.remove()">` : '';
  return `<span class="cv" style="--c:${col}"><span class="gen"><b>${esc(b.title)}</b><small>${esc(b.authors)}</small></span>${img}</span>`;
}
const starStr = r => r ? '★'.repeat(r) + '☆'.repeat(5-r) : '';
const books = () => Object.values(db.books);
function statsOf(list){
  const read = list.filter(b=>b.status==='read'), rated = read.filter(b=>b.rating);
  return { read:read.length, reading:list.filter(b=>b.status==='reading').length, want:list.filter(b=>b.status==='want').length,
    pages:read.reduce((s,b)=>s+(+b.pages||0),0), avg: rated.length ? Math.round(rated.reduce((s,b)=>s+b.rating,0)/rated.length*10)/10 : 0 };
}
function statTiles(s){
  return [[s.read, pl('stat_read', s.read)], [(s.pages||0).toLocaleString(t('_locale')), pl('stat_pages', s.pages||0)],
    [s.avg ? s.avg.toFixed(1) : '—', t('stat_avg')], [s.want||0, t('stat_want')]]
    .map(([n,l])=>`<div class="stat"><b>${esc(n)}</b><span>${esc(l)}</span></div>`).join('');
}
function renderTop(){
  const all = books(), read = all.filter(b=>b.status==='read');
  $('stats').innerHTML = statTiles(statsOf(all));
  const reading = all.filter(b=>b.status==='reading').sort((a,b)=>b.added-a.added);
  const onShelf = reading.length ? reading : read.sort((a,b)=>(b.finished||'').localeCompare(a.finished||'')).slice(0,12);
  $('nowt').textContent = t(reading.length || !read.length ? 'now_reading' : 'recent_read');
  $('shelf').innerHTML = onShelf.length ? onShelf.map(b=>`<button type="button" class="bk card" data-id="${esc(b.id)}">${cover(b)}<h3>${esc(b.title)}</h3>
      <span class="tag">${b.rating?'<span class="stars">'+starStr(b.rating)+'</span>':esc(b.authors||'')}</span></button>`).join('')
    : `<p class="empty-shelf"><img class="tym" src="img/tyun-wave.svg" alt=""><span>${esc(t('shelf_empty'))}</span></p>`;
}
function renderTabs(){
  const all = books(), cnt = k => k==='all'?all.length : k==='fav'?all.filter(b=>b.fav).length : all.filter(b=>b.status===k).length;
  $('tabs').innerHTML = TABS.map(k=>`<button type="button" data-t="${k}" aria-pressed="${tab===k}">${esc(t('tab_'+k))}<em>${cnt(k)}</em></button>`).join('');
}
function renderMine(){
  if (loading) { $('mine').innerHTML = `<p class="note"><span class="spin"></span>${esc(t('loading_lib'))}</p>`; return; }
  const f = $('filter').value.trim().toLowerCase(), so = $('sort').value;
  let list = books().filter(b => tab==='all' || (tab==='fav' ? b.fav : b.status===tab));
  if (f) list = list.filter(b => (b.title+' '+b.authors).toLowerCase().includes(f));
  const cmp = { added:(a,b)=>b.added-a.added, rating:(a,b)=>(b.rating||0)-(a.rating||0), finished:(a,b)=>(b.finished||'').localeCompare(a.finished||''),
    title:(a,b)=>a.title.localeCompare(b.title), author:(a,b)=>(a.authors||'').localeCompare(b.authors||''),
    series:(a,b)=>(!a.series)-(!b.series) || norm(a.series&&a.series.name).localeCompare(norm(b.series&&b.series.name)) || (parseFloat(a.series&&a.series.n)||0)-(parseFloat(b.series&&b.series.n)||0) }[so];
  list.sort(cmp);
  if (!list.length) { $('mine').innerHTML = `<div class="empty">${books().length ? '' : '<img class="tym" src="img/tyun-wave.svg" alt="">'}${esc(t(books().length ? 'empty_tab' : 'empty_lib'))}</div>`; return; }
  $('mine').innerHTML = '<div class="grid">' + list.map(b => `<button type="button" class="card" data-id="${esc(b.id)}">
    <span style="position:relative;display:block">${cover(b)}${b.fav?'<span class="heart">♥</span>':''}</span>
    <h3>${esc(b.title)}</h3><p>${esc(b.authors||t('unknown_author'))}</p>${b.series&&b.series.name?`<p class="sr">${esc(t('in_series',{ s:b.series.name, n:b.series.n||'?' }))}</p>`:''}${b.rating?`<span class="stars">${starStr(b.rating)}</span>`:tab==='all'&&ST.includes(b.status)?`<span class="pill ${b.status==='read'?'read':''}">${esc(t('sh_'+b.status))}</span>`:''}</button>`).join('') + '</div>';
}
function renderFoot(){ $('acct').textContent = uid && me ? t('backup_cloud', { n: me.nick }) : cloud ? '' : t('backup_local'); }
function renderAll(){ renderTop(); renderTabs(); renderMine(); renderFoot(); }

$('tabs').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (!b) return; tab = b.dataset.t; renderTabs(); renderMine(); });
$('filter').addEventListener('input', renderMine);
$('sort').addEventListener('change', renderMine);
$('mine').addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (b && db.books[b.dataset.id]) openBook(db.books[b.dataset.id]); });
$('shelf').addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (b && db.books[b.dataset.id]) openBook(db.books[b.dataset.id]); });

/* ================= хранение ================= */
const libDoc = () => fs.collection('libraries').doc(uid);
const cache = () => store.set(uid ? KEY+':'+uid : KEY, JSON.stringify(db));
const fail = () => toast(t('t_savefail'));
const clean = b => { const o = {}; for (const k of ['id','wd','title','authors','year','pages','cover','desc','cats','status','rating','fav','added','started','finished','note','series']) if (b[k] !== undefined) o[k] = b[k]; o.desc = String(o.desc||'').slice(0,1500); return o; };
const PUBK = ['id','wd','title','authors','year','pages','cover','cats','status','rating','fav','added','started','finished','series'];
const pubOf = b => { const o = {}; for (const k of PUBK) if (b[k] !== undefined && b[k] !== '') o[k] = b[k]; return o; };
const pubOn = () => !!(uid && me && me.showBooks !== false);
const pubCol = id => fs.collection('shelves').doc(id || uid).collection('books');
function putBook(b){ db.books[b.id] = b; cache(); if (uid) { libDoc().collection('books').doc(b.id).set(clean(b)).catch(fail); if (pubOn()) pubCol().doc(b.id).set(pubOf(b)).catch(()=>{}); } syncStats(); }
function dropBook(id){ delete db.books[id]; cache(); if (uid) { libDoc().collection('books').doc(id).delete().catch(fail); if (pubOn()) pubCol().doc(id).delete().catch(()=>{}); } syncStats(); }
let pubSynced = false, booksReady = false;
async function pubSync(force){
  if (!uid || !me || !booksReady || (pubSynced && !force)) return; pubSynced = true;
  try {
    const snap = await pubCol().get(), have = {}; snap.forEach(d => { have[d.id] = JSON.stringify(d.data()); });
    const ops = [];
    if (me.showBooks === false) Object.keys(have).forEach(id => ops.push(['del', id]));
    else { for (const b of Object.values(db.books)) { const v = pubOf(b), j = JSON.stringify(v); if (have[b.id] !== j) ops.push(['set', b.id, v]); }
      Object.keys(have).forEach(id => { if (!db.books[id]) ops.push(['del', id]); }); }
    for (let i = 0; i < ops.length; i += 400) { const bt = fs.batch();
      ops.slice(i, i + 400).forEach(o => o[0] === 'del' ? bt.delete(pubCol().doc(o[1])) : bt.set(pubCol().doc(o[1]), o[2])); await bt.commit(); }
  } catch(e) { pubSynced = false; }
}
let statsTimer = null, statsBusy = false;
function syncStats(){
  if (!uid || !me) return; clearTimeout(statsTimer);
  statsTimer = setTimeout(async () => {
    const s = statsOf(books()), o = me.stats || {}; if (Object.keys(s).every(k => s[k] === o[k]) || statsBusy) return;
    statsBusy = true; try { await fs.collection('users').doc(uid).update({ stats:s }); } catch(e) {} statsBusy = false;
  }, 1500);
}

/* ================= источники книг ================= */
async function getJSON(url, ms){
  const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), ms || 9000);
  try { const r = await fetch(url, { signal:ctl.signal }); if (!r.ok) throw new Error(String(r.status)); return await r.json(); } finally { clearTimeout(tm); }
}
const norm = x => String(x||'').toLowerCase().replace(/ё/g,'е').replace(/[«»"'“”„.,:;!?()\[\]–—\-_/]+/g,' ').replace(/\s+/g,' ').trim();
const GKEY = () => window.BOOKS_API_KEY ? '&key=' + encodeURIComponent(window.BOOKS_API_KEY) : '';
function gMap(it){
  const v = it.volumeInfo || {};
  let img = (v.imageLinks && (v.imageLinks.thumbnail || v.imageLinks.smallThumbnail)) || '';
  img = img.replace(/^http:/,'https:').replace('&edge=curl','');
  const b = { id:'g_'+it.id, title:v.title + (v.subtitle && v.subtitle.length < 40 ? '. '+v.subtitle : ''), authors:(v.authors||[]).join(', '),
    year:(v.publishedDate||'').slice(0,4), pages:v.pageCount||'', cover:img, desc:(v.description||'').replace(/<[^>]*>/g,' ').slice(0,2500), cats:(v.categories||[]).join(', ') };
  const g = guessSeries(b.title); if (g) b.series = g;
  return b;
}
async function searchGoogle(q, start){
  const u = 'https://www.googleapis.com/books/v1/volumes?maxResults=40&printType=books&startIndex=' + (start||0) + '&q=' + encodeURIComponent(q) + GKEY();
  const j = await getJSON(u).catch(() => getJSON(u + '&country=US'));
  return (j.items||[]).map(gMap).filter(b => b.title);
}
async function searchOL(q){
  const j = await getJSON('https://openlibrary.org/search.json?limit=30&fields=key,title,author_name,first_publish_year,cover_i,number_of_pages_median,subject&q=' + encodeURIComponent(q));
  return (j.docs||[]).map(d => ({ id:'o_'+String(d.key).split('/').pop(), title:d.title, authors:(d.author_name||[]).slice(0,3).join(', '),
    year:d.first_publish_year||'', pages:d.number_of_pages_median||'', cover:d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : '', desc:'', cats:(d.subject||[]).slice(0,3).join(', ') }));
}
/* Wikidata: книги, которых нет в других базах, и серии */
const LIT = new Set(['Q7725634','Q47461344','Q571','Q8261','Q49084','Q725377','Q1004']);
const wdLang = () => lang === 'ky' ? 'ru' : lang;
const wd = p => getJSON('https://www.wikidata.org/w/api.php?format=json&origin=*&' + new URLSearchParams(p), 10000);
const wLabel = e => { const l = (e && e.labels) || {}; return (l[wdLang()] || l.ru || l.en || Object.values(l)[0] || {}).value || ''; };
const claimIds = (e, p) => (((e && e.claims) || {})[p] || []).map(c => c.mainsnak && c.mainsnak.datavalue && c.mainsnak.datavalue.value && c.mainsnak.datavalue.value.id).filter(Boolean);
const isLit = e => { const ty = claimIds(e,'P31'); return !ty.length || ty.some(x => LIT.has(x)); };
async function searchWiki(q){
  const s = await wd({ action:'wbsearchentities', search:q, language:wdLang(), uselang:wdLang(), type:'item', limit:20 });
  const ids = (s.search||[]).map(x => x.id); if (!ids.length) return [];
  const en = (await wd({ action:'wbgetentities', ids:ids.join('|'), props:'labels|claims', languages:wdLang()+'|ru|en' })).entities || {};
  const items = ids.map(id => en[id]).filter(e => e && claimIds(e,'P31').some(x => LIT.has(x)));
  const aids = [...new Set(items.flatMap(e => claimIds(e,'P50')))].slice(0,50);
  const an = aids.length ? ((await wd({ action:'wbgetentities', ids:aids.join('|'), props:'labels', languages:wdLang()+'|ru|en' })).entities || {}) : {};
  return items.map(e => { const d = ((e.claims.P577||[])[0]||{}).mainsnak, y = d && d.datavalue ? String(d.datavalue.value.time).slice(1,5) : '';
    return { id:'w_'+e.id, wd:e.id, title:wLabel(e), authors:claimIds(e,'P50').map(a => wLabel(an[a])).filter(Boolean).join(', '), year:y, pages:'', cover:'', desc:'', cats:'' };
  }).filter(b => b.title);
}
function guessSeries(title){
  const t0 = String(title||'');
  let m = t0.match(/^(.+?)[.,:]?\s+(?:книга|кн\.|том|часть|book|vol\.?|volume|part)\s*(\d+(?:\.\d+)?)/i); if (m) return { name:m[1].trim(), n:m[2] };
  m = t0.match(/\(([^()#]+?),?\s*#(\d+(?:\.\d+)?)\)/); if (m) return { name:m[1].trim(), n:m[2] };
  return null;
}
const serMem = {};
async function findSeries(b){
  const key = 'ser:' + (b.wd || norm(b.title)) + ':' + wdLang();
  if (key in serMem) return serMem[key];
  try { const c = JSON.parse(store.get(KEY+':'+key) || 'null'); if (c && Date.now() - c.at < 30*864e5) return serMem[key] = c.v; } catch(e) {}
  let ids = b.wd ? [b.wd] : [];
  if (!ids.length) { const s = await wd({ action:'wbsearchentities', search:String(b.title).slice(0,120), language:wdLang(), uselang:wdLang(), type:'item', limit:7 }); ids = (s.search||[]).map(x => x.id); }
  let v = null;
  if (ids.length) {
    const en = (await wd({ action:'wbgetentities', ids:ids.join('|'), props:'claims' })).entities || {};
    let sid = null, self = null;
    for (const id of ids) { const e = en[id]; const sr = claimIds(e,'P179')[0]; if (sr && isLit(e)) { sid = sr; self = id; break; } }
    if (sid) {
      const r = await wd({ action:'query', list:'search', srsearch:'haswbstatement:P179=' + sid, srlimit:50, srnamespace:0 });
      const qids = ((r.query && r.query.search) || []).map(x => x.title).filter(x => /^Q\d+$/.test(x)).slice(0,49);
      const pe = (await wd({ action:'wbgetentities', ids:[sid].concat(qids).join('|'), props:'labels|claims', languages:wdLang()+'|ru|en' })).entities || {};
      const parts = qids.map(q => pe[q]).filter(e => e && isLit(e)).map(e => { let n = null;
        for (const st of (e.claims.P179||[])) if (st.mainsnak.datavalue && st.mainsnak.datavalue.value.id === sid) for (const qq of ((st.qualifiers||{}).P1545||[])) if (qq.datavalue) n = String(qq.datavalue.value);
        return { q:e.id, n, title:wLabel(e) }; }).filter(x => x.title);
      parts.sort((a,b) => (a.n == null) - (b.n == null) || (parseFloat(a.n)||0) - (parseFloat(b.n)||0) || a.title.localeCompare(b.title));
      if (parts.length > 1) v = { id:sid, name:wLabel(pe[sid]) || '', self, parts };
    }
  }
  serMem[key] = v; store.set(KEY+':'+key, JSON.stringify({ at:Date.now(), v }));
  return v;
}
let lastQ = '', searchNo = 0, gNext = 0, moreBusy = false;
const TR = {а:'a',б:'b',в:'v',г:'g',д:'d',е:'e',ж:'zh',з:'z',и:'i',й:'i',к:'k',л:'l',м:'m',н:'n',о:'o',п:'p',р:'r',с:'s',т:'t',у:'u',ф:'f',х:'h',ц:'ts',ч:'ch',ш:'sh',щ:'sh',ы:'y',э:'e',ю:'yu',я:'ya',і:'i',ї:'i',є:'e',ґ:'g',ү:'u',ө:'o',ң:'n'};
const latin = x => norm(x).normalize('NFD').replace(/[̀-ͯ︠-︯]/g,'').replace(/[а-яіїєґүөң]/g, c => TR[c] ?? '').replace(/[^a-z ]/g,'');
const titleKey = x => norm(String(x||'').replace(/\s*[.:;]\s*(\[.*|[a-zа-яё].*)$/,''));
const authorKey = x => { const w = latin((String(x||'').split(',')[0])).split(' ').filter(Boolean); return (w.pop() || '').slice(0,3); };
function mergeResults(list, q){
  const nq = norm(q), words = nq.split(' ').filter(Boolean);
  const cyr = /[а-яёіїєґүңө]/i;
  const score = b => { const nt = norm(b.title), all = nt + ' ' + norm(b.authors) + ' ' + norm(b.series && b.series.name);
    return (nt === nq || titleKey(b.title) === nq ? 6 : nt.startsWith(nq) ? 4 : nt.includes(nq) ? 3 : all.includes(nq) ? 2 : words.length && words.every(w => all.includes(w)) ? 1 : 0)
      + (b.cover ? .5 : 0) + (b.authors ? .2 : 0) + (cyr.test(b.title) === cyr.test(q) ? .3 : 0) + (cyr.test(b.authors||'') === cyr.test(b.title) ? .1 : 0); };
  const sorted = list.map((b,i) => [b, score(b), i]).sort((a,b) => b[1] - a[1] || a[2] - b[2]).map(x => x[0]);
  const seen = new Map();
  return sorted.filter(b => { const tk = titleKey(b.title), ak = authorKey(b.authors);
    const got = seen.get(tk) || new Set();
    if (got.size && (!ak || got.has(ak))) return false;
    got.add(ak); seen.set(tk, got); return true; });
}
async function doSearch(q){
  const my = ++searchNo;
  lastQ = q; gNext = 40; $('q').blur(); $('rtitle').textContent = t('searching', { q });
  $('rbody').innerHTML = `<p class="note"><span class="spin"></span>${esc(t('browsing'))}</p>`;
  if (view !== 'search') setView('search', true);
  const none = () => [];
  const [g, gt, o, w] = await Promise.all([searchGoogle(q).catch(none), searchGoogle('intitle:' + q).catch(none),
    searchOL(q).catch(none), searchWiki(q).catch(none)]);
  if (my !== searchNo) return;
  if (g.length < 30) gNext = -1;
  lastResults = mergeResults(gt.concat(g, o, w), q);
  renderResults();
}
async function loadMore(){
  if (moreBusy) return; moreBusy = true; const my = searchNo, btn = $('rmore');
  if (btn) btn.innerHTML = `<span class="spin"></span>`;
  const g = await searchGoogle(lastQ, gNext).catch(() => []); moreBusy = false;
  if (my !== searchNo) return;
  gNext += 40; const before = lastResults.length, ids = new Set(lastResults.map(b => b.id));
  const merged = mergeResults(lastResults.concat(g.filter(b => !ids.has(b.id))), lastQ);
  const add = merged.filter(b => !lastResults.includes(b));
  lastResults = lastResults.concat(add); if (!add.length) gNext = -1;
  renderResults();
}
function renderResults(){
  $('rtitle').textContent = t(lastResults.length ? 'found' : 'notfound', { q:lastQ });
  if (!lastResults.length) { $('rbody').innerHTML = `<div class="empty"><img class="tym" src="img/tyun-sad.svg" alt="">${esc(t('notfound_hint'))}</div>`; return; }
  $('rbody').innerHTML = '<div class="grid res">' + lastResults.map((b,i) => { const mine = db.books[b.id];
    return `<div class="card"><button type="button" class="card" data-ri="${i}" style="width:100%">${cover(b)}<h3>${esc(b.title)}</h3><p>${esc(b.authors||t('unknown_author'))}${b.year?' · '+esc(b.year):''}</p></button>
      <div class="acts">${ST.slice(0,3).map(s=>`<button type="button" data-ri="${i}" data-st="${s}" class="${mine&&mine.status===s?'on':''}">${esc(t('sh_'+s))}</button>`).join('')}</div></div>`;
  }).join('') + '</div>' + (gNext > 0 ? `<div style="text-align:center;margin-top:18px"><button type="button" class="btn ghost" id="rmore">${esc(t('more'))}</button></div>` : '');
}
$('sform').addEventListener('submit', e => { e.preventDefault(); const q = $('q').value.trim(); if (q) doSearch(q); });
$('rbody').addEventListener('click', e => {
  if (e.target.closest('#rmore')) { loadMore(); return; }
  const b = e.target.closest('[data-ri]'); if (!b) return; const src = lastResults[+b.dataset.ri];
  if (b.dataset.st) { setStatus(src, b.dataset.st); renderResults(); } else openBook(db.books[src.id] || src);
});
function cheer(){
  document.querySelectorAll('.cheer').forEach(x => x.remove());
  const c = document.createElement('div'); c.className = 'cheer'; c.setAttribute('aria-hidden','true');
  let hs = ''; for (let i = 0; i < 9; i++) { const a = -150 + i * 15 + Math.random() * 8, d = 60 + Math.random() * 50;
    hs += `<i style="--x:${Math.cos(a*Math.PI/180)*d}px;--y:${Math.sin(a*Math.PI/180)*d}px;--d:${i*40}ms;--s:${.7+Math.random()*.6}"><svg viewBox="0 0 24 24"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.7 4.5c2.1 0 3.6 1.2 4.3 2.4.7-1.2 2.2-2.4 4.3-2.4 3.7 0 5.8 3.9 4.3 7.3C19.5 16.4 12 21 12 21z"/></svg></i>`; }
  c.innerHTML = `<img src="img/tyun-happy.svg" alt="">${hs}`; document.body.appendChild(c); setTimeout(() => c.remove(), 2200);
}
function setStatus(src, st){
  const had = db.books[src.id];
  if (had && had.status === st) { toast(t('t_already', { s:t('st_'+st) })); return; }
  const b = Object.assign({ rating:0, fav:false, note:'', started:'', finished:'' }, had || src, { added:(had&&had.added)||Date.now() });
  b.status = st;
  if (st === 'reading' && !b.started) b.started = today();
  if (st === 'read' && !b.finished) b.finished = today();
  putBook(b); renderAll(); toast(t('t_moved', { t:b.title, s:t('st_'+st) })); if (st === 'read') cheer();
}

/* ================= окно книги ================= */
const dlg = $('dlg');
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
let cur = null;
function openBook(b){
  cur = Object.assign({}, b); const inLib = !!db.books[b.id];
  const meta = [b.year && t('year_s',{y:b.year}), b.pages && t('pages_s',{p:b.pages}), b.cats].filter(Boolean);
  dlg.innerHTML = `<div style="position:relative"><button class="x" type="button" data-a="close" aria-label="${esc(t('close'))}">×</button>
  <div class="dl"><div>${cover(b)}</div><div>
    <h2>${esc(b.title)}</h2><p class="by">${esc(b.authors||t('unknown_author'))}</p>
    ${meta.length?`<div class="meta">${meta.map(m=>`<span>${esc(m)}</span>`).join('')}</div>`:''}
    ${b.desc?`<p class="desc">${esc(b.desc)}</p>`:''}
    <div class="seg">${ST.map(s=>`<button type="button" data-st="${s}" aria-pressed="${cur.status===s}">${esc(t('st_'+s))}</button>`).join('')}</div>
    <div class="rate" id="rate"></div>
    <div class="two"><label class="f">${esc(t('started'))}<input type="date" id="fs" value="${esc(cur.started||'')}"></label>
    <label class="f">${esc(t('finished'))}<input type="date" id="ff" value="${esc(cur.finished||'')}"></label></div>
    <label class="f">${esc(t('notes'))}<textarea id="fn" rows="3" placeholder="${esc(t('notes_ph'))}">${esc(cur.note||'')}</textarea></label>
    <div class="ser" id="ser"></div>
  </div></div>
  <div class="dfoot"><div style="display:flex;gap:8px;flex-wrap:wrap">
    <button class="btn ghost" type="button" data-a="fav">${esc(t(cur.fav?'fav_on':'fav_off'))}</button>
    ${inLib?`<button class="btn ghost" type="button" data-a="del">${esc(t('remove'))}</button>`:''}</div>
    <button class="btn" type="button" data-a="save">${esc(t(inLib?'save':'add_to_shelf'))}</button></div></div>`;
  drawRate(); dlg.dataset.kind = 'book'; if (!dlg.open) dlg.showModal();
  serEdit = false; serMore = false; autoSer = null; serState = 'idle'; renderSeries(); loadSeries();
}
/* ---------- серия в окне книги ---------- */
let autoSer = null, serEdit = false, serState = 'idle', partRows = [], serMore = false;
function libMatch(p, sid){
  return books().find(b => b.id === 'w_' + p.q || b.wd === p.q || (b.series && sid && b.series.id === sid && p.n != null && String(b.series.n) === String(p.n)) || norm(b.title) === norm(p.title));
}
function renderSeries(){
  const box = $('ser'); if (!box) return;
  const s = cur.series;
  let rows = [];
  if (autoSer) rows = autoSer.parts.map(p => ({ n:p.n, title:p.title, q:p.q, lib:libMatch(p, autoSer.id) }));
  if (s && s.name) { const nm = norm(s.name);
    books().filter(b => b.series && ((s.id && b.series.id === s.id) || norm(b.series.name) === nm)).forEach(b => {
      if (!rows.some(r => r.lib && r.lib.id === b.id)) rows.push({ n:b.series.n, title:b.title, lib:b }); });
    rows.sort((a,b) => (a.n == null) - (b.n == null) || (parseFloat(a.n)||0) - (parseFloat(b.n)||0)); }
  partRows = rows;
  const isCur = r => (r.lib && r.lib.id === cur.id) || (r.q && (cur.wd === r.q || cur.id === 'w_' + r.q)) || norm(r.title) === norm(cur.title);
  let head = `<div class="serh"><b>${esc(t('series'))}</b>`;
  if (s && s.name && !serEdit) head += `<span>${esc(s.name)}${s.n?' · '+esc(t('series_n',{ n:s.n })):''}</span><button type="button" class="lk" data-a="sedit">${esc(t('series_edit'))}</button>`;
  else if (!serEdit) head += `<button type="button" class="lk" data-a="sedit">${esc(t('series_set'))}</button>`;
  head += `</div>`;
  let body = '';
  if (serEdit) { const names = [...new Set(books().map(b => b.series && b.series.name).filter(Boolean))];
    body = `<div class="sered"><input id="sname" list="snames" placeholder="${esc(t('series_name'))}" value="${esc(s && s.name || '')}"><datalist id="snames">${names.map(n => `<option value="${esc(n)}">`).join('')}</datalist>
      <input id="snum" inputmode="decimal" placeholder="${esc(t('series_num'))}" value="${esc(s && s.n || '')}"><button type="button" class="btn" data-a="sok">OK</button></div>`; }
  if (serState === 'loading' && !rows.length) body += `<p class="note"><span class="spin"></span>${esc(t('series_loading'))}</p>`;
  const numbered = rows.filter(r => r.n), extra = rows.filter(r => !r.n);
  const shown = numbered.length && !serMore ? numbered.concat(extra.filter(r => isCur(r) || r.lib)) : rows;
  const hidden = rows.length - shown.length;
  if (rows.length) body += `<div class="parts">` + rows.map((r,i) => !shown.includes(r) ? '' : `<button type="button" class="part" data-pi="${i}" ${isCur(r)?'aria-current="true"':''}>
      <span class="pn">${esc(r.n || '·')}</span><span class="pt">${esc(r.title)}</span>
      <span class="ps">${r.lib ? (r.lib.rating ? `<span class="stars">${starStr(r.lib.rating)}</span>` : `<span class="pill ${r.lib.status==='read'?'read':''}">${esc(t('sh_'+r.lib.status))}</span>`) : ''}</span></button>`).join('') + `</div>`;
  if (hidden > 0) body += `<button type="button" class="lk" data-a="smore">${esc(t('series_more',{ n:hidden }))}</button><br>`;
  if (s && s.name) body += `<button type="button" class="lk" data-a="sfind">${esc(t('series_find'))}</button>`;
  else if (serState === 'none' && !serEdit) body += `<p class="note">${esc(t('series_none'))}</p>`;
  box.innerHTML = head + body;
}
async function loadSeries(){
  const my = cur.id;
  if (cur.series && cur.series.name && !cur.series.id) { serState = 'manual'; renderSeries(); return; }
  serState = 'loading'; renderSeries();
  let v = null; try { v = await findSeries(cur); } catch(e) { v = undefined; }
  if (dlg.dataset.kind !== 'book' || !cur || cur.id !== my) return;
  autoSer = v || null; serState = v ? 'found' : 'none';
  if (v && (!cur.series || !cur.series.name)) {
    const mine = v.parts.find(p => p.q === cur.wd || p.q === v.self || norm(p.title) === norm(cur.title));
    cur.series = { id:v.id, name:v.name, n:mine && mine.n || '' };
    if (db.books[cur.id] && !db.books[cur.id].series) putBook(Object.assign({}, db.books[cur.id], { series:cur.series }));
  }
  renderSeries();
}
async function enrich(b){
  const g = await searchGoogle('intitle:' + b.title + (b.authors ? ' inauthor:' + b.authors.split(',')[0].split(' ').pop() : '')).catch(() => []);
  const hit = g.find(x => norm(x.title).includes(norm(b.title)) || norm(b.title).includes(norm(x.title)));
  if (!hit) return;
  if (dlg.dataset.kind !== 'book' || !cur || cur.id !== b.id || cur._touched) return;
  for (const k of ['cover','desc','pages','year','cats']) if (!cur[k] && hit[k]) cur[k] = hit[k];
  if (!cur.authors && hit.authors) cur.authors = hit.authors;
  const keep = autoSer, st = serState; openBook(cur); autoSer = keep; serState = st; renderSeries();
}
function drawRate(){
  const r = cur.rating||0, w = t('rate_words');
  $('rate').innerHTML = [1,2,3,4,5].map(n=>`<button type="button" data-r="${n}" class="${n<=r?'on':''}" aria-label="${esc(t('rate_of',{n}))}">★</button>`).join('') + `<small>${esc(r?w[r]:t('rate_prompt'))}</small>`;
}
dlg.addEventListener('click', e => {
  if (dlg.dataset.kind !== 'book') return;
  const b = e.target.closest('button'); if (!b) return;
  if (cur) cur._touched = true;
  if (b.dataset.pi !== undefined) { const r = partRows[+b.dataset.pi]; if (!r) return;
    if (r.lib) { if (r.lib.id !== cur.id) openBook(r.lib); return; }
    const sid = (autoSer && autoSer.id) || (cur.series && cur.series.id) || '', sname = (autoSer && autoSer.name) || (cur.series && cur.series.name) || '';
    const nb = { id:'w_' + r.q, wd:r.q, title:r.title, authors:cur.authors || '', year:'', pages:'', cover:'', desc:'', cats:'', series:{ id:sid, name:sname, n:r.n || '' } };
    const keep = autoSer; openBook(nb); cur._touched = false; if (keep) { autoSer = keep; serState = 'found'; renderSeries(); } enrich(nb); return; }
  if (b.dataset.a === 'smore') { serMore = true; renderSeries(); return; }
  if (b.dataset.a === 'sedit') { serEdit = true; renderSeries(); $('sname').focus(); return; }
  if (b.dataset.a === 'sok') { const nm = $('sname').value.trim(), n = $('snum').value.trim();
    cur.series = nm ? { id:(cur.series && cur.series.name === nm && cur.series.id) || '', name:nm, n } : null; if (!cur.series) delete cur.series;
    serEdit = false; renderSeries(); return; }
  if (b.dataset.a === 'sfind') { const q = (cur.series.name + ' ' + (cur.authors||'').split(',')[0]).trim(); dlg.close(); $('q').value = q; doSearch(q); return; }
  if (b.dataset.r) { cur.rating = cur.rating === +b.dataset.r ? 0 : +b.dataset.r; drawRate(); return; }
  if (b.dataset.st) { cur.status = b.dataset.st; dlg.querySelectorAll('.seg button').forEach(x=>x.setAttribute('aria-pressed', x===b));
    if (cur.status==='read' && !$('ff').value) $('ff').value = today();
    if (cur.status==='reading' && !$('fs').value) $('fs').value = today(); return; }
  const a = b.dataset.a;
  if (a === 'close') dlg.close();
  if (a === 'fav') { cur.fav = !cur.fav; b.textContent = t(cur.fav?'fav_on':'fav_off'); }
  if (a === 'del') { dropBook(cur.id); dlg.close(); renderAll(); if (lastResults.length) renderResults(); toast(t('t_removed')); }
  if (a === 'save') {
    if (!cur.status) cur.status = cur.rating ? 'read' : 'want';
    const wasRead = !!(db.books[cur.id] && db.books[cur.id].status === 'read');
    if (serEdit && $('sname')) { const nm = $('sname').value.trim(), n = $('snum').value.trim(); if (nm) cur.series = { id:(cur.series && cur.series.name === nm && cur.series.id) || '', name:nm, n }; else delete cur.series; serEdit = false; }
    cur.started = $('fs').value; cur.finished = $('ff').value; cur.note = $('fn').value.trim();
    if (!cur.added) cur.added = Date.now();
    if (cur.status==='read' && !cur.finished) cur.finished = today();
    putBook(cur); dlg.close(); renderAll(); if (lastResults.length) renderResults(); toast(t('t_saved')); if (cur.status === 'read' && !wasRead) cheer();
  }
});
dlg.addEventListener('input', () => { if (cur && dlg.dataset.kind === 'book') cur._touched = true; });
$('addman').addEventListener('click', () => {
  dlg.dataset.kind = 'manual';
  dlg.innerHTML = `<form id="mf" style="position:relative;padding:28px"><button class="x" type="button" onclick="this.closest('dialog').close()" aria-label="${esc(t('close'))}">×</button>
    <h2 style="font-size:26px;margin-bottom:16px">${esc(t('manual_title'))}</h2>
    <label class="f">${esc(t('f_title'))}<input id="mt" required></label><label class="f">${esc(t('f_author'))}<input id="ma"></label>
    <div class="two"><label class="f">${esc(t('f_year'))}<input id="my" inputmode="numeric"></label><label class="f">${esc(t('f_pages'))}<input id="mp" inputmode="numeric"></label></div>
    <button class="btn" type="submit" style="width:100%">${esc(t('next'))}</button></form>`;
  dlg.showModal();
  $('mf').addEventListener('submit', e => { e.preventDefault();
    const b = { id:'m_'+Date.now().toString(36), title:$('mt').value.trim(), authors:$('ma').value.trim(), year:$('my').value.trim(), pages:$('mp').value.trim(), cover:'', desc:'', cats:'' };
    if (b.title) openBook(b); });
});

/* ================= резервная копия ================= */
$('exp').addEventListener('click', () => {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(db, null, 1)], { type:'application/json' }));
  a.download = 'tyunbooks-' + today() + '.json'; document.body.appendChild(a); a.click(); a.remove(); toast(t('t_backup'));
});
$('imp').addEventListener('click', () => $('impf').click());
$('impf').addEventListener('change', async e => {
  const file = e.target.files[0]; if (!file) return;
  try { const d = JSON.parse(await file.text()); if (!d || typeof d.books !== 'object') throw 0;
    for (const b of Object.values(d.books)) if (b && b.id && b.title) putBook(Object.assign({}, b, { id:String(b.id).replace(/\//g,'_') }));
    renderAll(); toast(t('t_restored')); }
  catch(err) { toast(t('t_badfile')); }
  e.target.value = '';
});

/* ================= аватар и шапка ================= */
const okAva = s => typeof s === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(s);
function ava(p, cls){ const n = (p && p.nick || '?')[0].toUpperCase();
  return `<span class="ava ${cls||''}">${p && okAva(p.avatar) ? `<img src="${esc(p.avatar)}" alt="">` : esc(n)}</span>`; }
function renderMe(){
  const b = $('me'); $('hello').textContent = uid && me ? t('hello', { n:me.nick }) : 'TyunBooks';
  if (!uid || !me) { b.hidden = true; return; }
  b.hidden = false; b.innerHTML = ava(me) + `<span class="nk">@${esc(me.nick)}</span>`; b.setAttribute('aria-label', t('m_profile'));
  $('madmin').hidden = me.role !== 'admin';
}
$('me').addEventListener('click', e => { e.stopPropagation(); $('lmenu').hidden = true; const m = $('menu'); m.hidden = !m.hidden; $('me').setAttribute('aria-expanded', !m.hidden); });
$('menu').addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (!b) return; $('menu').hidden = true;
  if (b.dataset.m === 'profile') openProfile(me.nick);
  if (b.dataset.m === 'admin') openAdmin();
  if (b.dataset.m === 'logout') fbAuth.signOut(); });

/* ================= вход и регистрация ================= */
const AERR = { 'auth/invalid-email':'e_invalid_email', 'auth/email-already-in-use':'e_in_use', 'auth/weak-password':'e_weak', 'auth/invalid-credential':'e_cred',
  'auth/wrong-password':'e_cred', 'auth/user-not-found':'e_no_user', 'auth/missing-password':'e_no_pass', 'auth/too-many-requests':'e_many',
  'auth/network-request-failed':'e_net', 'auth/unauthorized-domain':'e_domain', 'auth/operation-not-allowed':'e_disabled' };
const errText = err => AERR[err && err.code] ? t(AERR[err.code]) : t('e_other', { c:(err && (err.code || err.message)) || '?' });
let mode = 'login', registering = false, verifyTimer = null, resendAt = 0, aMsg = '', aOk = '';
const NAMES = { ae:'email', aw:'password', aw2:'password2', an:'nickname' };
const field = (id, key, type, ac, extra) => `<label class="f">${esc(t(key))}<input id="${id}" name="${NAMES[id]||id}" type="${type}" autocomplete="${ac}" ${extra||''}></label>`;
const remBox = () => `<label class="rem"><input type="checkbox" id="arem" ${store.get(KEY+':rem') === '0' ? '' : 'checked'}><span>${esc(t('a_remember'))}</span></label>`;
function renderAuth(keep){
  const vals = {}; if (keep) document.querySelectorAll('#abox input').forEach(i => vals[i.id] = i.value);
  const u = fbAuth && fbAuth.currentUser, email = u ? u.email : '';
  const head = (h, p) => `<div class="logo amas"><img src="img/tyun.svg" alt=""></div><h2>${esc(h)}</h2><p>${esc(p)}</p>`;
  const msg = `<div class="err" id="aerr" role="alert">${esc(aMsg)}</div>${aOk?`<div class="okmsg">${esc(aOk)}</div>`:''}`;
  let html = '';
  if (mode === 'login') html = `<form id="af" novalidate>${head(t('a_login_h'), t('a_login_p'))}${field('ae','a_email','email','username')}${field('aw','a_pass','password','current-password')}${remBox()}${msg}
    <button class="btn" type="submit" id="ab">${esc(t('a_login_btn'))}</button>
    <div class="links"><button type="button" class="lk" data-go="register">${esc(t('a_to_reg'))}</button><button type="button" class="lk" data-go="forgot">${esc(t('a_forgot'))}</button></div></form>`;
  if (mode === 'register') html = `<form id="af" novalidate>${head(t('a_reg_h'), t('a_reg_p'))}${field('an','a_nick','text','username','maxlength="20" autocapitalize="off" spellcheck="false"')}<div class="hint" id="nh"></div>
    ${field('ae','a_email','email','email')}${field('aw','a_pass','password','new-password')}${field('aw2','a_pass2','password','new-password')}${remBox()}${msg}
    <button class="btn" type="submit" id="ab">${esc(t('a_reg_btn'))}</button>
    <div class="links"><button type="button" class="lk" data-go="login">${esc(t('a_to_login'))}</button></div></form>`;
  if (mode === 'forgot') html = `<form id="af" novalidate>${head(t('a_forgot_h'), t('a_forgot_p'))}${field('ae','a_email','email','email')}${msg}
    <button class="btn" type="submit" id="ab">${esc(t('a_forgot_btn'))}</button>
    <div class="links"><button type="button" class="lk" data-go="login">${esc(t('a_back'))}</button></div></form>`;
  if (mode === 'verify') { const wait = Math.max(0, Math.ceil((resendAt - Date.now())/1000));
    html = `<div>${head(t('a_verify_h'), t('a_verify_p', { e:email }))}${msg}
    <button class="btn" type="button" id="vcheck">${esc(t('a_verify_check'))}</button>
    <div class="links"><button type="button" class="lk" id="vresend" ${wait?'disabled':''}>${esc(wait ? t('a_resend_wait',{s:wait}) : t('a_resend'))}</button><button type="button" class="lk" id="alogout">${esc(t('a_logout'))}</button></div></div>`; }
  if (mode === 'nick') html = `<form id="af" novalidate>${head(t('a_nick_h'), t('a_nick_p'))}${field('an','a_nick','text','username','maxlength="20" autocapitalize="off" spellcheck="false"')}<div class="hint" id="nh"></div>${msg}
    <button class="btn" type="submit" id="ab">${esc(t('a_nick_btn'))}</button>
    <div class="links"><button type="button" class="lk" id="alogout">${esc(t('a_logout'))}</button></div></form>`;
  if (mode === 'banned') html = `<div>${head(t('a_banned_h'), t('a_banned_p'))}<button class="btn" type="button" id="alogout">${esc(t('a_logout'))}</button></div>`;
  $('abox').innerHTML = html;
  for (const [k,v] of Object.entries(vals)) if ($(k)) $(k).value = v;
  if (mode === 'login' && $('ae') && !$('ae').value) $('ae').value = store.get(KEY+':email') || '';
  if ($('an')) { $('an').addEventListener('input', () => checkNick($('an'), $('nh'))); if ($('an').value) checkNick($('an'), $('nh')); }
  if ($('alogout')) $('alogout').onclick = () => fbAuth.signOut();
  if ($('vcheck')) $('vcheck').onclick = () => checkVerified(true);
  if ($('vresend')) $('vresend').onclick = resend;
  if ($('af')) $('af').addEventListener('submit', onAuthSubmit);
}
function showAuth(m){ if (m) { mode = m; aMsg = ''; aOk = ''; } $('auth').hidden = false; renderAuth(true); }
$('abox').addEventListener('click', e => { const g = e.target.closest('[data-go]'); if (g) { mode = g.dataset.go; aMsg = ''; aOk = ''; renderAuth(true); } });

let nickTimer = null, nickState = {};
function checkNick(inp, hint, own){
  const v = inp.value.trim().toLowerCase(); clearTimeout(nickTimer); nickState = { v, ok:false };
  if (own && v === own) { hint.className = 'hint'; hint.textContent = ''; nickState.ok = true; return; }
  if (!v) { hint.className = 'hint'; hint.textContent = ''; return; }
  if (!NICK_RE.test(v)) { hint.className = 'hint bad'; hint.textContent = t('nick_bad'); return; }
  hint.className = 'hint'; hint.textContent = t('nick_checking');
  nickTimer = setTimeout(async () => {
    try { const d = await fs.collection('nicknames').doc(v).get(); if (nickState.v !== v) return;
      nickState.ok = !d.exists; hint.className = 'hint ' + (d.exists ? 'bad' : 'ok'); hint.textContent = t(d.exists ? 'nick_taken' : 'nick_free'); }
    catch(e) { hint.className = 'hint'; hint.textContent = ''; }
  }, 450);
}
async function nickFree(n){ const d = await fs.collection('nicknames').doc(n).get(); return !d.exists; }
async function claimNick(user, nick){
  const b = fs.batch();
  b.set(fs.collection('nicknames').doc(nick), { uid:user.uid });
  b.set(fs.collection('users').doc(user.uid), { nick, bio:'', avatar:'', createdAt:Date.now(), stats:{ read:0, reading:0, want:0, pages:0, avg:0 } });
  await b.commit();
  fs.collection('private').doc(user.uid).set({ email:user.email }).catch(()=>{});
}
async function sendVerify(user){
  try { await user.sendEmailVerification({ url: location.origin + '/' }); } catch(e) { await user.sendEmailVerification(); }
  resendAt = Date.now() + 60000;
}
async function resend(){
  if (Date.now() < resendAt) return;
  try { await sendVerify(fbAuth.currentUser); aMsg = ''; aOk = t('a_resent'); } catch(e) { aMsg = errText(e); aOk = ''; }
  renderAuth(); tickResend();
}
function tickResend(){ clearInterval(tickResend.i); tickResend.i = setInterval(() => { if (mode !== 'verify') return clearInterval(tickResend.i);
  const b = $('vresend'); if (!b) return; const w = Math.max(0, Math.ceil((resendAt - Date.now())/1000));
  b.disabled = !!w; b.textContent = w ? t('a_resend_wait',{s:w}) : t('a_resend'); if (!w) clearInterval(tickResend.i); }, 1000); }
async function checkVerified(manual){
  const u = fbAuth.currentUser; if (!u) return;
  try { await u.reload(); } catch(e) { return; }
  if (fbAuth.currentUser.emailVerified) { clearInterval(verifyTimer); await fbAuth.currentUser.getIdToken(true); handleUser(fbAuth.currentUser); }
  else if (manual) { aMsg = t('a_not_yet'); aOk = ''; renderAuth(); }
}
async function onAuthSubmit(e){
  e.preventDefault(); aMsg = ''; aOk = '';
  const btn = $('ab'), em = $('ae') ? $('ae').value.trim() : '', pw = $('aw') ? $('aw').value : '';
  const setErr = m => { $('aerr').textContent = m; };
  btn.disabled = true;
  if ($('arem')) { const rem = $('arem').checked; store.set(KEY+':rem', rem ? '1' : '0');
    if (rem && em) store.set(KEY+':email', em); else if (!rem) store.del(KEY+':email');
    try { await fbAuth.setPersistence(rem ? firebase.auth.Auth.Persistence.LOCAL : firebase.auth.Auth.Persistence.SESSION); } catch(err) {} }
  try {
    if (mode === 'login') await fbAuth.signInWithEmailAndPassword(em, pw);
    if (mode === 'forgot') {
      if (!em) { setErr(t('a_need_email')); btn.disabled = false; return; }
      try { await fbAuth.sendPasswordResetEmail(em, { url: location.origin + '/' }); } catch(err) { if (err.code === 'auth/invalid-email') throw err; await fbAuth.sendPasswordResetEmail(em); }
      aOk = t('a_forgot_sent', { e:em }); renderAuth(true); return;
    }
    if (mode === 'register' || mode === 'nick') {
      const nick = $('an').value.trim().toLowerCase();
      if (!NICK_RE.test(nick)) { setErr(t('nick_bad')); btn.disabled = false; return; }
      if (mode === 'register' && pw !== $('aw2').value) { setErr(t('pass_mismatch')); btn.disabled = false; return; }
      if (!(await nickFree(nick))) { setErr(t('nick_taken')); btn.disabled = false; return; }
      if (mode === 'register') {
        registering = true;
        const cred = await fbAuth.createUserWithEmailAndPassword(em, pw);
        try { await claimNick(cred.user, nick); } catch(err) { registering = false; mode = 'nick'; aMsg = t('nick_taken'); renderAuth(); return; }
        try { await sendVerify(cred.user); } catch(err) {}
        registering = false; handleUser(cred.user);
      } else {
        await claimNick(fbAuth.currentUser, nick); handleUser(fbAuth.currentUser);
      }
    }
  } catch(err) { registering = false; setErr(errText(err)); }
  if ($('ab')) $('ab').disabled = false;
}

/* ================= после входа ================= */
async function handleUser(u){
  clearInterval(verifyTimer);
  if (unsubMe) { unsubMe(); unsubMe = null; }
  if (!u) { if (unsubBooks) { unsubBooks(); unsubBooks = null; } uid = null; me = null; db = { books:{} }; loading = true; renderAll(); renderMe(); showAuth('login'); return; }
  let snap; try { snap = await fs.collection('users').doc(u.uid).get(); } catch(e) { aMsg = t('e_net'); showAuth(); return; }
  if (!snap.exists) { showAuth('nick'); return; }
  me = snap.data();
  if (me.banned) { showAuth('banned'); return; }
  if (!u.emailVerified) { showAuth('verify'); tickResend(); verifyTimer = setInterval(() => checkVerified(false), 5000); return; }
  enterApp(u);
}
function enterApp(u){
  $('auth').hidden = true; uid = u.uid; pubSynced = false; booksReady = false; renderMe();
  fs.collection('private').doc(uid).set({ email:u.email }).catch(()=>{});
  unsubMe = fs.collection('users').doc(uid).onSnapshot(s => { if (!s.exists) return; me = s.data(); renderMe(); renderFoot(); if (me.banned) showAuth('banned'); else pubSync(); }, () => {});
  if (unsubBooks) { unsubBooks(); unsubBooks = null; }
  loading = true;
  try { const raw = store.get(KEY+':'+uid); if (raw) { db = JSON.parse(raw); if (!db.books) db.books = {}; loading = false; } else db = { books:{} }; } catch(e) { db = { books:{} }; }
  renderAll();
  libDoc().get().then(m => { const th = m.exists && m.data().theme; if (th && th.id) { theme = th; store.set(KEY+':theme', JSON.stringify(th)); applyTheme(); } }).catch(()=>{});
  let first = true;
  unsubBooks = libDoc().collection('books').onSnapshot(snap => {
    const bs = {}; snap.forEach(d => { bs[d.id] = d.data(); });
    if (first) { first = false;
      let old = {}; try { old = (JSON.parse(store.get(KEY)||'{}').books) || {}; } catch(e) {}
      const moved = Object.values(old).filter(b => b && b.id && !bs[b.id]);
      if (snap.empty && moved.length) { moved.forEach(b => { bs[b.id] = b; libDoc().collection('books').doc(String(b.id)).set(clean(b)).catch(fail); }); store.del(KEY); }
    }
    db.books = bs; loading = false; booksReady = true; cache(); renderAll(); syncStats(); pubSync(); if (lastResults.length) renderResults();
  }, () => { loading = false; renderAll(); toast(t('t_loadfail')); });
}

/* ================= профиль ================= */
async function findProfile(nick){
  const n = await fs.collection('nicknames').doc(nick).get(); if (!n.exists) return null;
  const id = n.data().uid, p = await fs.collection('users').doc(id).get();
  return p.exists ? Object.assign({ uid:id }, p.data()) : null;
}
const BANNERS = ['g0','g1','g2','g3','g4','g5'];
function bannerCss(v){
  if (okAva(v)) return `background-image:url("${v}")`;
  return '';
}
const bannerCls = v => okAva(v) ? 'img' : (BANNERS.includes(v) ? v : 'g0');
let profBooks = [], profTab = 'reading', profUser = null;
async function openProfile(nick){
  dlg.dataset.kind = 'profile';
  dlg.innerHTML = `<div class="prof"><p class="note"><span class="spin"></span></p></div>`; if (!dlg.open) dlg.showModal();
  let p = null; try { p = await findProfile(String(nick).toLowerCase()); } catch(e) {}
  if (!p) { dlg.innerHTML = `<div class="prof" style="position:relative"><button class="x" type="button" onclick="this.closest('dialog').close()">×</button><h2>${esc(t('p_notfound'))}</h2></div>`; return; }
  profUser = p; const own = p.uid === uid;
  profBooks = null;
  if (own) profBooks = Object.values(db.books);
  else if (p.showBooks !== false) { try { const sn = await pubCol(p.uid).get(); profBooks = []; sn.forEach(d => profBooks.push(d.data())); } catch(e) { profBooks = null; } }
  const cnt = st => (profBooks||[]).filter(b => st === 'fav' ? b.fav : b.status === st).length;
  profTab = cnt('reading') ? 'reading' : cnt('read') ? 'read' : cnt('want') ? 'want' : 'reading';
  drawProfile();
}
function drawProfile(){
  const p = profUser, own = p.uid === uid, bs = profBooks;
  const s = own ? statsOf(books()) : (p.stats || {});
  const joined = p.createdAt ? new Date(p.createdAt).toLocaleDateString(t('_locale'), { month:'long', year:'numeric' }) : '';
  const now = (bs||[]).filter(b => b.status === 'reading').sort((a,b) => (b.started||'').localeCompare(a.started||'') || (b.added||0) - (a.added||0))[0];
  const tabs = [['reading','tab_reading'],['read','tab_read'],['want','tab_want'],['dropped','tab_dropped'],['fav','tab_fav']];
  const cnt = st => (bs||[]).filter(b => st === 'fav' ? b.fav : b.status === st).length;
  let list = (bs||[]).filter(b => profTab === 'fav' ? b.fav : b.status === profTab);
  list.sort(profTab === 'read' ? (a,b) => (b.finished||'').localeCompare(a.finished||'') || (b.added||0) - (a.added||0) : (a,b) => (b.added||0) - (a.added||0));
  let body;
  if (bs === null) body = `<div class="empty">${esc(t(p.showBooks === false ? 'p_hidden' : 't_loadfail'))}</div>`;
  else body = `<div class="tabs ptabs">${tabs.map(([k,l]) => `<button type="button" data-pt="${k}" aria-pressed="${profTab===k}">${esc(t(l))} <b>${cnt(k)}</b></button>`).join('')}</div>`
    + (list.length ? `<div class="grid pgrid">${list.map((b,i) => `<button type="button" class="card" data-pb="${esc(b.id)}">${cover(b)}<h3>${esc(b.title)}</h3><p>${esc(b.authors||t('unknown_author'))}</p>${b.series&&b.series.name?`<p class="sr">${esc(t('in_series',{ s:b.series.name, n:b.series.n||'?' }))}</p>`:''}${b.rating?`<span class="stars">${starStr(b.rating)}</span>`:''}</button>`).join('')}</div>`
      : `<div class="empty">${esc(t('p_empty_tab'))}</div>`);
  dlg.innerHTML = `<div class="pro">
    <div class="pban ${bannerCls(p.banner)}" style='${bannerCss(p.banner)}'><button class="x" type="button" data-p="close" aria-label="${esc(t('close'))}">×</button></div>
    <div class="phead">${ava(p,'xl')}
      <div class="pinfo"><h2>@${esc(p.nick)}${p.role==='admin'?`<span class="badge">${esc(t('ad_admin'))}</span>`:''}</h2>
        ${joined?`<p class="note">${esc(t('p_joined',{d:joined}))}</p>`:''}</div>
      <div class="acts">${own?`<button class="btn" type="button" data-p="edit">${esc(t('p_edit'))}</button>`:''}<button class="btn ghost" type="button" data-p="link">${esc(t('p_link'))}</button></div>
    </div>
    ${p.bio?`<p class="bio">${esc(p.bio)}</p>`:''}
    ${now?`<button type="button" class="pnow" data-pb="${esc(now.id)}">${cover(now)}<span><small>${esc(t('p_now'))}</small><b>${esc(now.title)}</b><em>${esc(now.authors||'')}</em></span></button>`:''}
    <div class="stats">${statTiles(s)}</div>
    ${body}</div>`;
}
dlg.addEventListener('click', async e => {
  if (dlg.dataset.kind !== 'profile' || !profUser) return;
  const b = e.target.closest('button'); if (!b) return; const p = profUser;
  if (b.dataset.p === 'close') dlg.close();
  else if (b.dataset.p === 'edit') openEdit();
  else if (b.dataset.p === 'link') { const url = location.origin + location.pathname + '#@' + p.nick;
    try { await navigator.clipboard.writeText(url); toast(t('p_copied')); } catch(err) { toast(url); } }
  else if (b.dataset.pt) { profTab = b.dataset.pt; drawProfile(); }
  else if (b.dataset.pb) { const bk = (profBooks||[]).find(x => x.id === b.dataset.pb); if (!bk) return;
    if (db.books[bk.id]) openBook(db.books[bk.id]);
    else { const c = {}; for (const k of ['id','wd','title','authors','year','pages','cover','cats','series']) if (bk[k] !== undefined) c[k] = bk[k]; openBook(c); } }
});
async function resizeBanner(file){
  return new Promise((res, rej) => { const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => { const W = 1200, H = 360, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
      const r = Math.max(W / img.width, H / img.height), w = img.width * r, h = img.height * r;
      x.drawImage(img, (W - w) / 2, (H - h) / 2, w, h); URL.revokeObjectURL(url);
      for (const q of [.8, .7, .6, .5, .4]) { const d = c.toDataURL('image/jpeg', q); if (d.length < 280000) return res(d); } rej(); };
    img.onerror = () => { URL.revokeObjectURL(url); rej(); }; img.src = url; });
}
function resizeImage(file){
  return new Promise((res, rej) => { const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => { const S = 192, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d');
      const m = Math.min(img.width, img.height); x.drawImage(img, (img.width-m)/2, (img.height-m)/2, m, m, 0, 0, S, S);
      URL.revokeObjectURL(url); const d = c.toDataURL('image/jpeg', .82); d.length < 140000 ? res(d) : rej(); };
    img.onerror = () => { URL.revokeObjectURL(url); rej(); }; img.src = url; });
}
function openEdit(){
  dlg.dataset.kind = 'edit'; let avatar = me.avatar || '', banner = me.banner || 'g0';
  dlg.innerHTML = `<form class="pedit" id="pf" style="position:relative" novalidate><button class="x" type="button" data-p="close" aria-label="${esc(t('close'))}">×</button>
    <h2 style="font-size:26px;margin-bottom:18px">${esc(t('p_edit'))}</h2>
    <div class="row"><span id="pav">${ava({ nick:me.nick, avatar },'xl')}</span><div style="display:flex;flex-direction:column;gap:8px">
      <button class="btn ghost" type="button" data-p="pick">${esc(t('p_avatar'))}</button><button class="btn ghost" type="button" data-p="rm">${esc(t('p_avatar_rm'))}</button>
      <input type="file" id="pfile" accept="image/*" hidden></div></div>
    <div class="f">${esc(t('p_banner'))}<div class="bans" id="bans"></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px"><button class="btn ghost" type="button" data-p="bpick">${esc(t('p_banner_img'))}</button><input type="file" id="bfile" accept="image/*" hidden></div></div>
    <label class="tog ptog"><span>${esc(t('p_show'))}<small>${esc(t('p_show_hint'))}</small></span><input type="checkbox" id="pshow" ${me.showBooks!==false?'checked':''}><i></i></label>
    <label class="f">${esc(t('a_nick'))}<input id="pn" maxlength="20" autocapitalize="off" spellcheck="false" value="${esc(me.nick)}"></label><div class="hint" id="pnh"></div>
    <label class="f">${esc(t('p_bio'))}<textarea id="pb" rows="4" maxlength="300" placeholder="${esc(t('p_bio_ph'))}">${esc(me.bio||'')}</textarea></label><div class="count" id="pbc"></div>
    <div class="err" id="perr" role="alert"></div>
    <button class="btn" type="submit" style="width:100%">${esc(t('save'))}</button></form>`;
  const cnt = () => $('pbc').textContent = $('pb').value.length + ' / 300'; cnt(); $('pb').addEventListener('input', cnt);
  $('pn').addEventListener('input', () => checkNick($('pn'), $('pnh'), me.nick));
  dlg.querySelector('[data-p=close]').onclick = () => dlg.close();
  const drawBans = () => { $('bans').innerHTML = BANNERS.map(g => `<button type="button" class="pban ${g}" data-b="${g}" aria-pressed="${banner===g}"></button>`).join('')
    + (okAva(banner) ? `<button type="button" class="pban img" data-b="img" aria-pressed="true" style='${bannerCss(banner)}'></button>` : ''); };
  drawBans();
  $('bans').onclick = e => { const x = e.target.closest('[data-b]'); if (!x || x.dataset.b === 'img') return; banner = x.dataset.b; drawBans(); };
  dlg.querySelector('[data-p=bpick]').onclick = () => $('bfile').click();
  $('bfile').onchange = async e => { const f = e.target.files[0]; if (!f) return;
    try { banner = await resizeBanner(f); drawBans(); } catch(err) { toast(t('p_badimg')); } e.target.value = ''; };
  dlg.querySelector('[data-p=pick]').onclick = () => $('pfile').click();
  dlg.querySelector('[data-p=rm]').onclick = () => { avatar = ''; $('pav').innerHTML = ava({ nick:me.nick, avatar },'xl'); };
  $('pfile').onchange = async e => { const f = e.target.files[0]; if (!f) return;
    try { avatar = await resizeImage(f); $('pav').innerHTML = ava({ nick:me.nick, avatar },'xl'); } catch(err) { toast(t('p_badimg')); } e.target.value = ''; };
  $('pf').addEventListener('submit', async e => { e.preventDefault();
    const showBooks = $('pshow').checked, nick = $('pn').value.trim().toLowerCase(), bio = $('pb').value.trim().slice(0,300), btn = $('pf').querySelector('[type=submit]');
    if (!NICK_RE.test(nick)) { $('perr').textContent = t('nick_bad'); return; }
    btn.disabled = true;
    try {
      const ref = fs.collection('users').doc(uid);
      if (nick !== me.nick) {
        if (!(await nickFree(nick))) { $('perr').textContent = t('nick_taken'); btn.disabled = false; return; }
        const b = fs.batch(), old = me.nick;
        b.set(fs.collection('nicknames').doc(nick), { uid }); b.update(ref, { nick, bio, avatar, banner, showBooks }); b.delete(fs.collection('nicknames').doc(old));
        await b.commit(); toast(t('p_nick_changed'));
      } else { await ref.update({ bio, avatar, banner, showBooks }); toast(t('p_saved')); }
      const was = me.showBooks !== false; Object.assign(me, { nick, bio, avatar, banner, showBooks }); if (was !== showBooks) pubSync(true); renderMe(); renderFoot(); openProfile(nick);
    } catch(err) { $('perr').textContent = t('t_savefail'); btn.disabled = false; }
  });
}
function routeHash(){ const h = decodeURIComponent(location.hash || ''); if (h.startsWith('#@') && fs) openProfile(h.slice(2)); }
window.addEventListener('hashchange', routeHash);

/* ================= админка ================= */
let adminUsers = [];
async function openAdmin(){
  if (!me || me.role !== 'admin') return;
  dlg.dataset.kind = 'admin';
  dlg.innerHTML = `<div class="adm" style="position:relative"><button class="x" type="button" onclick="this.closest('dialog').close()" aria-label="${esc(t('close'))}">×</button>
    <h2>${esc(t('ad_title'))}</h2><p class="note" id="adsub"><span class="spin"></span></p>
    <div class="tools"><input id="adq" type="search" placeholder="${esc(t('ad_search'))}" aria-label="${esc(t('ad_search'))}"></div><div class="ulist" id="ul"></div></div>`;
  if (!dlg.open) dlg.showModal();
  try { const s = await fs.collection('users').orderBy('createdAt','desc').limit(1000).get(); adminUsers = s.docs.map(d => Object.assign({ uid:d.id }, d.data())); }
  catch(e) { $('adsub').textContent = t('ad_err'); return; }
  $('adsub').textContent = t('ad_sub', { n:adminUsers.length, r:adminUsers.reduce((x,u)=>x+((u.stats&&u.stats.read)||0),0) });
  $('adq').addEventListener('input', drawUsers); drawUsers();
}
function drawUsers(){
  const q = ($('adq').value||'').trim().toLowerCase();
  const list = adminUsers.filter(u => !q || String(u.nick||'').includes(q));
  $('ul').innerHTML = list.map(u => { const s = u.stats || {}, d = u.createdAt ? new Date(u.createdAt).toLocaleDateString(t('_locale')) : '';
    return `<div class="urow" data-u="${esc(u.uid)}">${ava(u,'md')}<div><b>@${esc(u.nick)}${u.role==='admin'?`<span class="badge">${esc(t('ad_admin'))}</span>`:''}${u.banned?`<span class="badge">${esc(t('ad_banned'))}</span>`:''}</b>
      <small>${esc(d)} · ${esc(t('ad_stats',{ r:s.read||0, c:s.reading||0, w:s.want||0 }))}</small></div>
      <div class="ua"><button type="button" data-ad="view">${esc(t('p_view'))}</button><button type="button" data-ad="books">${esc(t('ad_books'))}</button>
      ${u.uid!==uid?`<button type="button" data-ad="ban">${esc(t(u.banned?'ad_unban':'ad_ban'))}</button><button type="button" class="danger" data-ad="del">${esc(t('ad_del'))}</button>`:''}</div></div>`; }).join('') || `<div class="empty">—</div>`;
}
dlg.addEventListener('click', async e => {
  if (dlg.dataset.kind !== 'admin') return;
  const b = e.target.closest('[data-ad]'); if (!b) return;
  const row = b.closest('[data-u]'), u = adminUsers.find(x => x.uid === row.dataset.u); if (!u) return;
  const act = b.dataset.ad;
  if (act === 'view') { openProfile(u.nick); return; }
  if (act === 'books') {
    const open = row.querySelector('.ubooks'); if (open) { open.remove(); return; }
    const box = document.createElement('div'); box.className = 'ubooks'; box.innerHTML = '<span class="spin"></span>'; row.appendChild(box);
    try { const s = await fs.collection('libraries').doc(u.uid).collection('books').get();
      box.innerHTML = s.empty ? esc(t('ad_none')) : '<ul>' + s.docs.map(d => { const x = d.data(); return `<li>${esc(x.title)}${x.authors?' — '+esc(x.authors):''} · ${esc(t('sh_'+x.status))}${x.rating?' · '+starStr(x.rating):''}</li>`; }).join('') + '</ul>'; }
    catch(err) { box.textContent = t('ad_err'); }
    return;
  }
  if (act === 'ban') {
    try { await fs.collection('users').doc(u.uid).update({ banned: !u.banned }); u.banned = !u.banned; drawUsers(); } catch(err) { toast(t('ad_err')); }
    return;
  }
  if (act === 'del') {
    const ua = row.querySelector('.ua');
    ua.innerHTML = `<small style="flex-basis:100%;text-align:right">${esc(t('ad_del_q',{ n:u.nick }))}</small><button type="button" data-ad="del2" class="danger">${esc(t('yes'))}</button><button type="button" data-ad="cancel">${esc(t('cancel'))}</button>`;
    return;
  }
  if (act === 'cancel') { drawUsers(); return; }
  if (act === 'del2') {
    try { const sn = await pubCol(u.uid).get().catch(() => null); if (sn) for (let i = 0; i < sn.docs.length; i += 400) { const b2 = fs.batch(); sn.docs.slice(i, i + 400).forEach(d => b2.delete(d.ref)); await b2.commit(); }
      const bt = fs.batch(); bt.delete(fs.collection('users').doc(u.uid)); bt.delete(fs.collection('nicknames').doc(u.nick)); await bt.commit();
      adminUsers = adminUsers.filter(x => x.uid !== u.uid); drawUsers(); toast(t('ad_deleted')); } catch(err) { toast(t('ad_err')); }
  }
});

/* ================= запуск ================= */
applyStatic(); applyTheme(); setSnow(snowDefault(), false);
{ let v0 = 'shelves'; try { v0 = sessionStorage.getItem('tb.view') || 'shelves'; } catch(e) {} setView(v0, true); searchIdle(); }
if (cloud) {
  firebase.initializeApp(window.FIREBASE_CONFIG);
  fbAuth = firebase.auth(); fs = firebase.firestore(); fbAuth.languageCode = lang === 'ky' ? 'ru' : lang;
  loading = true; renderAll();
  fbAuth.onAuthStateChanged(u => { if (!registering) handleUser(u); });
  routeHash();
} else {
  try { const raw = store.get(KEY); if (raw) db = Object.assign(db, JSON.parse(raw)); } catch(e) {}
  renderAll();
}
}
