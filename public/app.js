// StartMatch frontend — vanilla JS.
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const state = {
  token: sessionStorage.getItem('sm_token'),
  me: null, categories: [], filter: 'All', deck: [],
  matches: [], likedMe: [], activeChat: null, socket: null, unread: new Set(),
};

// ---------- helpers ----------
async function api(path, opts = {}) {
  const res = await fetch('/api' + path, {
    ...opts,
    headers: { 'Content-Type': 'application/json', ...(state.token ? { Authorization: 'Bearer ' + state.token } : {}) },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Something went wrong');
  return data;
}
// Neon colour + icon for each category (the glowing-tile palette).
const CAT = {
  'FinTech': ['#22d37a', '💰'], 'HealthTech': ['#ff3d6e', '🩺'], 'EdTech': ['#1fb6e0', '📚'], 'AgriTech': ['#ff8a1a', '🌾'],
  'E-commerce': ['#f28be0', '🛍️'], 'AI & ML': ['#8e6bff', '🤖'], 'SaaS': ['#3a5bff', '☁️'], 'CleanTech': ['#7be04a', '🌱'],
  'Logistics': ['#ff5a1a', '🚚'], 'Gaming': ['#c04aff', '🎮'], 'Social Impact': ['#ffcc33', '🌍'], 'Other': ['#c9ccd6', '✨'],
};
function colorFor(u) {
  if (u && CAT[u.category]) return CAT[u.category][0];
  let h = 0; for (const c of String(u?.name)) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `hsl(${h} 85% 60%)`;
}
const initialsOf = (u) => String(u.name || '?').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
function avatar(u, cls = '') {
  return `<div class="avatar ${cls}" style="--c:${colorFor(u)}">${esc(initialsOf(u))}</div>`;
}
function setAvatar(el, u) { el.textContent = initialsOf(u); el.style.setProperty('--c', colorFor(u)); }
function setGlow(color) { document.documentElement.style.setProperty('--glow', color); }
let toastTimer;
function toast(text) {
  const t = $('#toast'); t.textContent = text; t.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 3000);
}
function openModal(el) { el.classList.remove('hidden', 'closing'); }
function closeModal(el) {
  if (el.classList.contains('hidden')) return;
  el.classList.add('closing');
  setTimeout(() => el.classList.add('hidden'), 240);
}
// Ripple on every button press.
document.addEventListener('pointerdown', (e) => {
  const b = e.target.closest('.btn, .round, .icon-btn, .chip');
  if (!b) return;
  const r = b.getBoundingClientRect(), size = Math.max(r.width, r.height);
  const s = document.createElement('span');
  s.className = 'ripple';
  Object.assign(s.style, { width: size + 'px', height: size + 'px', left: e.clientX - r.left - size / 2 + 'px', top: e.clientY - r.top - size / 2 + 'px' });
  b.appendChild(s); setTimeout(() => s.remove(), 650);
});
// Small particle effect on the Interested / Skip buttons.
function burst(fromEl, symbol, cls = '') {
  const r = fromEl.getBoundingClientRect();
  for (let i = 0; i < 7; i++) {
    const h = document.createElement('div');
    h.className = 'heart-fly ' + cls; h.textContent = symbol;
    h.style.cssText = `left:${r.left + r.width / 2 - 10}px;top:${r.top}px;--x:${(Math.random() - .5) * 140}px;--rot:${(Math.random() - .5) * 60}deg;animation-delay:${i * 40}ms`;
    $('#fx').appendChild(h); setTimeout(() => h.remove(), 1300);
  }
}
const timeStr = (t) => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

function cardHTML(u) {
  const roleLabel = u.role === 'startup' ? 'Looking for clients' : 'Looking for';
  return `
    <div class="card-top">
      ${avatar(u)}
      <span class="card-cat">${CAT[u.category]?.[1] || ''} ${esc(u.category)} · ${u.role === 'startup' ? 'Startup' : 'Client'}</span>
      ${u.likedYou ? '<span class="card-liked">✓ Interested in you</span>' : ''}
    </div>
    <div class="card-body">
      <h2>${esc(u.name)}</h2>
      ${u.tagline ? `<p class="tagline">${esc(u.tagline)}</p>` : ''}
      <h5>${u.role === 'startup' ? 'What we are building' : 'About us'}</h5>
      <p>${esc(u.intro) || '<i>No intro yet.</i>'}</p>
      ${u.lookingFor ? `<h5>${roleLabel}</h5><p>${esc(u.lookingFor)}</p>` : ''}
    </div>
    <div class="stamp like">INTERESTED</div><div class="stamp nope">SKIP</div>`;
}

// ---------- auth ----------
function setAuthTab(tab) {
  $$('.tab').forEach((x) => x.classList.toggle('active', x.dataset.tab === tab));
  $('.tabs').classList.toggle('right', tab === 'signup');
  const show = tab === 'login' ? $('#loginForm') : $('#signupForm');
  const hide = tab === 'login' ? $('#signupForm') : $('#loginForm');
  hide.classList.add('hidden');
  show.classList.remove('hidden', 'swap-in'); void show.offsetWidth; show.classList.add('swap-in');
  $('#authError').textContent = '';
}
$$('.tab').forEach((t) => t.onclick = () => setAuthTab(t.dataset.tab));
function openAuth(tab, category) {
  setAuthTab(tab);
  if (category) $('#signupForm select[name=category]').value = category;
  openModal($('#authModal'));
  setTimeout(() => $(`#${tab}Form input:not([type=radio])`)?.focus(), 300);
}
$$('[data-open-auth]').forEach((b) => b.onclick = () => openAuth(b.dataset.openAuth));
$('#closeAuth').onclick = () => closeModal($('#authModal'));
$('#authModal').onclick = (e) => { if (e.target.id === 'authModal') closeModal($('#authModal')); };
$('#howBtn').onclick = () => {
  const box = $('#howBox');
  box.classList.toggle('hidden');
  $$('.how-step', box).forEach((s, i) => s.style.setProperty('--i', i));
};

// Glowing arc of category tiles on the landing page.
function buildArc() {
  const arc = $('#arc');
  const items = Object.entries(CAT).map(([name, [c, ic]]) => ({ name, c, ic }));
  items.splice(6, 0, { name: 'StartMatch', c: '#9b7bff', ic: '🤝', center: true });
  const n = items.length;
  arc.innerHTML = items.map((it, i) => {
    const t = i / (n - 1);                          // 0..1 left → right
    const ang = Math.PI - t * Math.PI;              // 180° → 0°
    const x = 50 + Math.cos(ang) * 46;              // % of width
    const y = 100 - Math.sin(ang) * 88;             // % of height
    const rot = (t - 0.5) * 50;
    const edge = Math.abs(t - 0.5) > 0.42;
    const size = it.center ? 84 : edge ? 66 : 74;
    return `<button class="tile ${edge ? 'blur' : ''}" data-cat="${esc(it.center ? '' : it.name)}" data-label="${esc(it.name)}"
      style="left:${x}%;top:${y}%;--c:${it.c};--r:${rot}deg;--i:${Math.abs(i - 6)};--s:${size}px;--fx:${(50 - x) * 6}px;--fy:${(100 - y) * 3}px">${it.ic}</button>`;
  }).join('');
  $$('.tile', arc).forEach((tile) => {
    tile.onclick = () => tile.dataset.cat ? openAuth('signup', tile.dataset.cat) : openAuth('login');
    tile.onmouseenter = () => setGlow(getComputedStyle(tile).getPropertyValue('--c'));
  });
  // Gentle parallax with the mouse.
  $('#auth').onmousemove = (e) => {
    const dx = (e.clientX / innerWidth - .5) * 18, dy = (e.clientY / innerHeight - .5) * 10;
    arc.style.transform = `translate(${dx}px, ${dy}px)`;
  };
}
buildArc();
$$('#signupForm input[name=role]').forEach((r) => r.onchange = () => {
  const startup = $('#signupForm input[name=role]:checked').value === 'startup';
  $$('#signupForm [data-startup]').forEach((e) => e.classList.toggle('hidden', !startup));
  $$('#signupForm [data-client]').forEach((e) => e.classList.toggle('hidden', startup));
});
async function handleAuth(e, path) {
  e.preventDefault();
  $('#authError').textContent = '';
  try {
    const data = await api(path, { method: 'POST', body: Object.fromEntries(new FormData(e.target)) });
    state.token = data.token; sessionStorage.setItem('sm_token', data.token);
    state.me = data.user; startApp();
  } catch (err) {
    const el = $('#authError'); el.textContent = err.message;
    el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake');
  }
}
$('#loginForm').onsubmit = (e) => handleAuth(e, '/login');
$('#signupForm').onsubmit = (e) => handleAuth(e, '/signup');
$('#logoutBtn').onclick = async () => {
  try { await api('/logout', { method: 'POST' }); } catch {}
  sessionStorage.removeItem('sm_token'); location.reload();
};

// ---------- navigation ----------
function showPage(name) {
  $$('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.page === name));
  $$('.page').forEach((p) => p.classList.toggle('hidden', p.id !== 'page-' + name));
  if (name === 'discover') loadDeck();
  if (name === 'matches') loadMatches();
  if (name === 'profile') fillProfile();
  $('#menuDrop').classList.add('hidden');
}
$$('.nav-btn').forEach((b) => b.onclick = () => showPage(b.dataset.page));
$$('[data-page-go]').forEach((b) => b.onclick = () => showPage(b.dataset.pageGo));
$('#menuBtn').onclick = (e) => { e.stopPropagation(); $('#menuDrop').classList.toggle('hidden'); };
document.addEventListener('click', (e) => { if (!e.target.closest('.menu-wrap')) $('#menuDrop').classList.add('hidden'); });

// ---------- discover / swipe ----------
function renderFilters() {
  $('#categoryFilters').innerHTML = ['All', ...state.categories]
    .map((c, i) => `<button class="chip ${c === state.filter ? 'active' : ''}" data-cat="${esc(c)}" style="--i:${i};--c:${CAT[c]?.[0] || '#ffffff'}">${CAT[c] ? CAT[c][1] + ' ' : ''}${esc(c)}</button>`).join('');
  $$('#categoryFilters .chip').forEach((c) => c.onclick = () => {
    state.filter = c.dataset.cat;
    $$('#categoryFilters .chip').forEach((x) => x.classList.toggle('active', x === c));
    loadDeck();
  });
}
let shownIds = new Set();
async function loadDeck() {
  state.deck = await api('/discover?category=' + encodeURIComponent(state.filter));
  shownIds = new Set();
  renderDeck();
}
function renderDeck() {
  const deck = $('#deck');
  deck.innerHTML = '';
  // Render the top 3 cards; the last appended is on top.
  state.deck.slice(0, 3).reverse().forEach((u, i, arr) => {
    const el = document.createElement('div');
    el.className = 'card' + (shownIds.has(u.id) ? '' : ' enter');
    el.innerHTML = cardHTML(u);
    el.style.setProperty('--c', colorFor(u));
    const depth = arr.length - 1 - i;
    el.style.transform = `scale(${1 - depth * 0.05}) translateY(${depth * 16}px)`;
    if (depth > 0) el.style.filter = `brightness(${1 - depth * 0.25})`;
    el.style.animationDelay = `${(arr.length - 1 - depth) * 0}ms`;
    deck.appendChild(el);
    shownIds.add(u.id);
    if (depth === 0) enableDrag(el, u);
  });
  const empty = state.deck.length === 0;
  setGlow(empty ? '#8e6bff' : colorFor(state.deck[0]));
  $('#deckGlow').style.background = empty ? '#8e6bff' : colorFor(state.deck[0]);
  $('#deckEmpty').classList.toggle('hidden', !empty);
  $('.swipe-actions').classList.toggle('hidden', empty);
}
function enableDrag(el, user) {
  let startX = 0, startY = 0, dx = 0, dy = 0, dragging = false;
  el.onpointerdown = (e) => { dragging = true; startX = e.clientX; startY = e.clientY; el.setPointerCapture(e.pointerId); el.classList.add('dragging'); };
  el.onpointermove = (e) => {
    if (!dragging) return;
    dx = e.clientX - startX; dy = e.clientY - startY;
    el.style.transform = `translate(${dx}px, ${dy}px) rotate(${dx / 15}deg)`;
    $('.stamp.like', el).style.opacity = Math.max(0, dx / 100);
    $('.stamp.nope', el).style.opacity = Math.max(0, -dx / 100);
  };
  el.onpointerup = () => {
    if (!dragging) return;
    dragging = false; el.classList.remove('dragging');
    if (Math.abs(dx) > 110) swipe(dx > 0 ? 'like' : 'pass');
    else { el.style.transform = ''; $$('.stamp', el).forEach((s) => s.style.opacity = 0); }
    dx = dy = 0;
  };
}
let swiping = false;
async function swipe(action) {
  const user = state.deck[0];
  if (!user || swiping) return;
  swiping = true;
  const btn = action === 'like' ? $('#likeBtn') : $('#passBtn');
  btn.classList.remove('pop'); void btn.offsetWidth; btn.classList.add('pop');
  burst(btn, action === 'like' ? '✓' : '✕', action === 'like' ? '' : 'pass');
  const top = $('#deck .card:last-child');
  if (top) {
    top.style.transform = `translate(${action === 'like' ? 600 : -600}px, -40px) rotate(${action === 'like' ? 30 : -30}deg)`;
    top.style.opacity = 0;
    $(`.stamp.${action === 'like' ? 'like' : 'nope'}`, top).style.opacity = 1;
  }
  try {
    const res = await api('/swipe', { method: 'POST', body: { targetId: user.id, action } });
    if (res.matched) showMatch(res.user);
  } catch (e) { toast(e.message); }
  setTimeout(() => { state.deck.shift(); renderDeck(); swiping = false; }, 380);
}
$('#likeBtn').onclick = () => swipe('like');
$('#passBtn').onclick = () => swipe('pass');
document.addEventListener('keydown', (e) => {
  if ($('#page-discover').classList.contains('hidden') || e.target.matches('input, textarea')) return;
  if (e.key === 'ArrowRight') swipe('like');
  if (e.key === 'ArrowLeft') swipe('pass');
});

function showMatch(user) {
  const theirRole = user.role === 'startup' ? 'Startup' : 'Client';
  $('#matchText').textContent = `You and ${user.name} have both expressed interest. You can now message each other and set up an audio or video call.`;
  const row = (label, value) => value ? `<div class="cd-row"><span>${label}</span><b>${esc(value)}</b></div>` : '';
  $('#matchDetails').innerHTML =
    row('Organisation', user.name) + row('Type', `${theirRole} · ${user.category}`) +
    row('Focus', user.tagline) + row('Looking for', user.lookingFor);
  setAvatar($('#matchMe'), state.me); setAvatar($('#matchThem'), user);
  setGlow(colorFor(user));
  const m = $('#matchModal');
  m.classList.add('hidden'); void m.offsetWidth; openModal(m);
  $('#goChat').onclick = () => { closeModal(m); showPage('matches'); openChat(user.id); };
}
$('#keepSwiping').onclick = () => closeModal($('#matchModal'));

// ---------- matches & chat ----------
async function loadMatches() {
  const data = await api('/matches');
  state.matches = data.matches; state.likedMe = data.likedMe;
  $('#matchList').classList.add('stagger');
  renderMatches();
  setTimeout(() => $('#matchList').classList.remove('stagger'), 900);
}
function renderMatches() {
  $('#likedMeBox').innerHTML = state.likedMe.length
    ? `<div class="liked-me"><b>${state.likedMe.length} ${state.likedMe.length === 1 ? 'organisation is' : 'organisations are'} interested in you</b>Review them in Discover and mark Interested to connect.</div>` : '';
  $('#matchList').innerHTML = state.matches.length ? state.matches.map((m, i) => `
    <div class="match-item ${state.activeChat === m.id ? 'active' : ''}" data-id="${m.id}" style="--i:${i}">
      ${avatar(m)}
      <div class="info"><b>${esc(m.name)} ${state.unread.has(m.id) ? '<span class="badge">new</span>' : ''}</b>
        <small>${m.lastMessage ? esc(m.lastMessage.text) : esc(m.category) + ' · ' + (m.role === 'startup' ? 'Startup' : 'Client')}</small></div>
      <span class="dot ${m.online ? 'on' : ''}"></span>
    </div>`).join('') : '<p class="hint" style="padding:0 6px">No connections yet. Mark profiles as Interested in Discover to get started.</p>';
  $$('.match-item').forEach((el) => el.onclick = () => openChat(el.dataset.id));
  updateBadge();
}
function updateBadge() {
  const n = state.unread.size;
  $('#matchBadge').textContent = n; $('#matchBadge').classList.toggle('hidden', !n);
}
async function openChat(userId) {
  if (!state.matches.find((m) => m.id === userId)) await loadMatches();
  const m = state.matches.find((x) => x.id === userId);
  if (!m) return;
  state.activeChat = userId; state.unread.delete(userId);
  renderMatches();
  $('#page-matches').classList.add('chat-open');
  $('#chatEmpty').classList.add('hidden');
  const inner = $('#chatInner'); inner.classList.add('hidden'); void inner.offsetWidth; inner.classList.remove('hidden');
  setAvatar($('#chatAvatar'), m);
  setGlow(colorFor(m));
  $('#chatName').textContent = m.name;
  $('#chatStatus').textContent = m.online ? '● Online' : 'Offline';
  $('#chatStatus').classList.toggle('on', !!m.online);
  const msgs = await api('/messages/' + userId);
  $('#messages').innerHTML = `<div class="msg system">You are now connected with ${esc(m.name)} — ${esc(m.tagline || m.category)}</div>`;
  msgs.forEach(appendMsg);
  $('#msgInput').focus();
}
$('#clearChatBtn').onclick = () => {
  const m = state.matches.find((x) => x.id === state.activeChat);
  if (!m) return;
  $('#clearText').textContent = `All messages with ${m.name} will be removed from your view. ${m.name} will still see their copy.`;
  openModal($('#clearModal'));
};
$('#clearCancel').onclick = () => closeModal($('#clearModal'));
$('#clearModal').onclick = (e) => { if (e.target.id === 'clearModal') closeModal($('#clearModal')); };
$('#clearConfirm').onclick = async () => {
  const id = state.activeChat, m = state.matches.find((x) => x.id === id);
  closeModal($('#clearModal'));
  try {
    await api('/messages/' + id, { method: 'DELETE' });
    const box = $('#messages');
    box.querySelectorAll('.msg').forEach((el, i) => { el.style.animationDelay = (i * 0.02) + 's'; el.classList.add('vanish'); });
    setTimeout(() => {
      box.innerHTML = `<div class="msg system">Chat cleared. You are still connected with ${esc(m?.name || '')}.</div>`;
    }, 350);
    if (m) m.lastMessage = null;
    renderMatches();
    toast('Chat cleared');
  } catch (err) { toast(err.message); }
};
$('#chatBack').onclick = () => { $('#page-matches').classList.remove('chat-open'); state.activeChat = null; };
function appendMsg(msg) {
  const div = document.createElement('div');
  div.className = 'msg ' + (msg.system ? 'system' : msg.from === state.me.id ? 'mine' : 'theirs');
  div.innerHTML = `${esc(msg.text)}${msg.system ? '' : `<time>${timeStr(msg.at)}</time>`}`;
  $('#messages').appendChild(div);
  $('#messages').scrollTop = $('#messages').scrollHeight;
}
$('#composer').onsubmit = (e) => {
  e.preventDefault();
  const text = $('#msgInput').value.trim();
  if (!text || !state.activeChat) return;
  $('#msgInput').value = '';
  state.socket.emit('dm', { to: state.activeChat, text }, (res) => {
    if (res?.msg) { appendMsg(res.msg); bumpLast(res.msg, state.activeChat); }
    else toast(res?.error || 'Message not sent');
  });
};
let typingSent = 0;
$('#msgInput').oninput = () => {
  if (state.activeChat && Date.now() - typingSent > 1500) { typingSent = Date.now(); state.socket.emit('typing', { to: state.activeChat }); }
};
function bumpLast(msg, otherId) {
  const m = state.matches.find((x) => x.id === otherId);
  if (m) { m.lastMessage = msg; state.matches.sort((a, b) => (b.lastMessage?.at || 0) - (a.lastMessage?.at || 0)); renderMatches(); }
}

// ---------- profile ----------
function fillCategorySelects() {
  $$('select[name=category]').forEach((s) => s.innerHTML = state.categories.map((c) => `<option>${esc(c)}</option>`).join(''));
}
function fillProfile() {
  const f = $('#profileForm');
  ['name', 'category', 'tagline', 'intro', 'lookingFor'].forEach((k) => f.elements[k].value = state.me[k] || '');
  renderPreview();
}
function renderPreview() {
  const data = { ...state.me, ...Object.fromEntries(new FormData($('#profileForm'))) };
  $('#profilePreview').innerHTML = `<div class="card" style="--c:${colorFor(data)}">${cardHTML(data)}</div>`;
}
$('#profileForm').oninput = renderPreview;
$('#profileForm').onsubmit = async (e) => {
  e.preventDefault();
  try {
    state.me = await api('/me', { method: 'PUT', body: Object.fromEntries(new FormData(e.target)) });
    $('#meName').textContent = state.me.name;
    const sv = $('#profileSaved'); sv.classList.add('hidden'); void sv.offsetWidth; sv.classList.remove('hidden');
    setTimeout(() => $('#profileSaved').classList.add('hidden'), 2000);
  } catch (err) { toast(err.message); }
};

// ---------- sockets ----------
function connectSocket() {
  const s = io({ auth: { token: state.token } });
  state.socket = s;
  s.on('connect_error', () => {});
  s.on('dm', (msg) => {
    const other = msg.from === state.me.id ? msg.to : msg.from;
    if (state.activeChat === other && !$('#page-matches').classList.contains('hidden')) {
      appendMsg(msg); $('#typing').classList.add('hidden');
    } else if (msg.from !== state.me.id) {
      state.unread.add(other);
      const m = state.matches.find((x) => x.id === other);
      toast(`💬 ${m ? m.name : 'New message'}: ${msg.text.slice(0, 40)}`);
    }
    bumpLast(msg, other); updateBadge();
  });
  let typingTimer;
  s.on('typing', ({ from }) => {
    if (from !== state.activeChat) return;
    $('#typing').classList.remove('hidden');
    clearTimeout(typingTimer); typingTimer = setTimeout(() => $('#typing').classList.add('hidden'), 2500);
  });
  s.on('match', (user) => { showMatch(user); loadMatches(); });
  s.on('liked', ({ name }) => toast(`${name} is interested in your profile`));
  s.on('presence', ({ userId, online }) => {
    const m = state.matches.find((x) => x.id === userId);
    if (m) { m.online = online; renderMatches(); if (state.activeChat === userId) { $('#chatStatus').textContent = online ? '● Online' : 'Offline'; $('#chatStatus').classList.toggle('on', online); } }
  });
  setupCallSignals(s);
}

// ---------- audio / video calls (WebRTC) ----------
const RTC_CONFIG = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun1.l.google.com:19302' }] };
const call = { pc: null, local: null, peer: null, video: false, pendingOffer: null, pendingIce: [] };

function mediaErrorText(e) {
  if (!navigator.mediaDevices) return 'This browser cannot use the camera/microphone here. Open the site in Chrome or Safari (not inside another app).';
  switch (e && e.name) {
    case 'NotAllowedError': case 'SecurityError':
      return 'Camera/microphone blocked. Tap the icon left of the address bar → Permissions → allow Camera and Microphone, then reload.';
    case 'NotFoundError': case 'OverconstrainedError':
      return 'No camera/microphone found on this device.';
    case 'NotReadableError': case 'AbortError':
      return 'Camera/microphone is busy. Close other apps using it (WhatsApp, Meet, camera app) and try again.';
    default:
      return 'Camera/microphone not available (' + ((e && e.name) || 'unknown error') + ').';
  }
}
// Returns { stream, video }. A video call falls back to audio only if the camera fails.
async function getMedia(video) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    const e = new Error('no mediaDevices'); toast(mediaErrorText(null)); throw e;
  }
  try {
    return { stream: await navigator.mediaDevices.getUserMedia({ audio: true, video }), video };
  } catch (e) {
    if (video && e.name !== 'NotAllowedError' && e.name !== 'SecurityError') {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        toast('Camera unavailable — joining with audio only.');
        return { stream, video: false };
      } catch {}
    }
    toast(mediaErrorText(e));
    throw e;
  }
}
function createPeer(peerId) {
  const pc = new RTCPeerConnection(RTC_CONFIG);
  pc.onicecandidate = (e) => { if (e.candidate) state.socket.emit('call:ice', { to: peerId, candidate: e.candidate }); };
  pc.ontrack = (e) => { $('#remoteVideo').srcObject = e.streams[0]; };
  pc.onconnectionstatechange = () => {
    if (pc.connectionState === 'connected') { $('#callState').textContent = call.video ? 'Video call' : 'Audio call'; startTimer(); }
    if (['failed', 'disconnected'].includes(pc.connectionState)) endCall(true);
  };
  call.local.getTracks().forEach((t) => pc.addTrack(t, call.local));
  return pc;
}
function showCallScreen(peer, video, stateText) {
  setGlow(colorFor(peer));
  $('#callScreen').classList.remove('hidden');
  $('#callName').textContent = peer.name;
  $('#callState').textContent = stateText;
  setAvatar($('#callAvatar'), peer);
  $('#callAudioOnly').classList.toggle('hidden', video);
  $('#localVideo').classList.toggle('hidden', !video);
  $('#camBtn').classList.toggle('hidden', !video);
  $('#localVideo').srcObject = call.local;
  $('#muteBtn').classList.remove('off'); $('#camBtn').classList.remove('off');
}
async function startCall(video) {
  const peer = state.matches.find((m) => m.id === state.activeChat);
  if (!peer || call.pc) return;
  let media;
  try { media = await getMedia(video); } catch { return; }
  call.local = media.stream; video = media.video;
  call.peer = peer; call.video = video;
  showCallScreen(peer, video, peer.online ? 'Ringing…' : 'Calling… (they appear offline)');
  call.pc = createPeer(peer.id);
  const offer = await call.pc.createOffer();
  await call.pc.setLocalDescription(offer);
  state.socket.emit('call:offer', { to: peer.id, sdp: offer, video });
}
$('#audioCallBtn').onclick = () => startCall(false);
$('#videoCallBtn').onclick = () => startCall(true);

function setupCallSignals(s) {
  s.on('call:offer', ({ from, sdp, video }) => {
    if (call.pc || call.pendingOffer) { s.emit('call:reject', { to: from.id, reason: 'busy' }); return; }
    call.pendingOffer = { from, sdp, video };
    setAvatar($('#incomingAvatar'), from);
    $('#incomingText').textContent = `${from.name} is ${video ? 'video' : 'audio'} calling…`;
    openModal($('#incomingModal'));
    ring(true);
  });
  s.on('call:answer', async ({ sdp }) => {
    if (!call.pc) return;
    await call.pc.setRemoteDescription(sdp);
    flushIce();
    $('#callState').textContent = 'Connecting…';
  });
  s.on('call:ice', async ({ candidate }) => {
    if (call.pc && call.pc.remoteDescription) { try { await call.pc.addIceCandidate(candidate); } catch {} }
    else call.pendingIce.push(candidate);
  });
  s.on('call:reject', ({ reason }) => { toast(reason === 'busy' ? 'They are on another call.' : reason === 'nomedia' ? 'They could not join: their camera/microphone is blocked or unavailable.' : 'Call declined.'); endCall(false); });
  s.on('call:end', () => {
    if (call.pendingOffer) { call.pendingOffer = null; closeModal($('#incomingModal')); ring(false); toast('Missed call'); return; }
    toast('Call ended'); endCall(false);
  });
}
async function flushIce() {
  for (const c of call.pendingIce) { try { await call.pc.addIceCandidate(c); } catch {} }
  call.pendingIce = [];
}
$('#acceptCall').onclick = async () => {
  const { from, sdp, video } = call.pendingOffer || {};
  if (!from) return;
  closeModal($('#incomingModal')); ring(false);
  call.pendingOffer = null;
  let media;
  try { media = await getMedia(video); }
  catch { state.socket.emit('call:reject', { to: from.id, reason: 'nomedia' }); call.pendingIce = []; return; }
  call.local = media.stream;
  call.peer = from; call.video = media.video;
  showCallScreen(from, media.video, 'Connecting…');
  call.pc = createPeer(from.id);
  await call.pc.setRemoteDescription(sdp);
  flushIce();
  const answer = await call.pc.createAnswer();
  await call.pc.setLocalDescription(answer);
  state.socket.emit('call:answer', { to: from.id, sdp: answer });
};
$('#declineCall').onclick = () => {
  if (call.pendingOffer) state.socket.emit('call:reject', { to: call.pendingOffer.from.id });
  call.pendingOffer = null; call.pendingIce = [];
  closeModal($('#incomingModal')); ring(false);
};
$('#hangupBtn').onclick = () => endCall(true);
$('#muteBtn').onclick = () => {
  const t = call.local?.getAudioTracks()[0]; if (!t) return;
  t.enabled = !t.enabled; $('#muteBtn').classList.toggle('off', !t.enabled);
};
$('#camBtn').onclick = () => {
  const t = call.local?.getVideoTracks()[0]; if (!t) return;
  t.enabled = !t.enabled; $('#camBtn').classList.toggle('off', !t.enabled);
};
let callTimer;
function startTimer() {
  const start = Date.now(); clearInterval(callTimer);
  callTimer = setInterval(() => {
    const s = Math.floor((Date.now() - start) / 1000);
    $('#callState').textContent = `${call.video ? 'Video' : 'Audio'} · ${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  }, 1000);
}
function endCall(notify) {
  if (notify && call.peer) state.socket.emit('call:end', { to: call.peer.id });
  clearInterval(callTimer);
  call.pc?.close();
  call.local?.getTracks().forEach((t) => t.stop());
  Object.assign(call, { pc: null, local: null, peer: null, pendingIce: [] });
  $('#remoteVideo').srcObject = null; $('#localVideo').srcObject = null;
  $('#callScreen').classList.add('hidden');
}
// Simple ringtone using WebAudio.
let ringCtx, ringInt;
function ring(on) {
  clearInterval(ringInt);
  if (!on) { ringCtx?.close(); ringCtx = null; return; }
  try {
    ringCtx = new AudioContext();
    const beep = () => {
      const o = ringCtx.createOscillator(), g = ringCtx.createGain();
      o.frequency.value = 520; g.gain.value = 0.08;
      o.connect(g).connect(ringCtx.destination); o.start(); o.stop(ringCtx.currentTime + 0.4);
    };
    beep(); ringInt = setInterval(beep, 1200);
  } catch {}
}

// ---------- boot ----------
async function startApp() {
  $('#authModal').classList.add('hidden'); $('#auth').classList.add('hidden'); $('#main').classList.remove('hidden'); $('#main').classList.add('enter');
  $('#meName').textContent = state.me.name;
  $('#meRole').textContent = state.me.role; $('#meRole').className = 'pill ' + state.me.role;
  renderFilters();
  connectSocket();
  await loadMatches();
  showPage('discover');
}
(async function boot() {
  state.categories = await api('/categories');
  fillCategorySelects();
  if (state.token) {
    try { state.me = await api('/me'); return startApp(); }
    catch { sessionStorage.removeItem('sm_token'); state.token = null; }
  }
})();
