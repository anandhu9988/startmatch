// StartMatch — connects startups with clients.
// Express REST API + Socket.io for real-time chat and WebRTC call signaling.
const express = require('express');
const http = require('http');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { Server } = require('socket.io');

const PORT = process.env.PORT || 3000;
const DB_FILE = path.join(__dirname, 'data', 'db.json');

const CATEGORIES = [
  'FinTech', 'HealthTech', 'EdTech', 'AgriTech', 'E-commerce',
  'AI & ML', 'SaaS', 'CleanTech', 'Logistics', 'Gaming', 'Social Impact', 'Other',
];

// ---------- tiny JSON "database" ----------
function loadDb() {
  if (!fs.existsSync(DB_FILE)) {
    fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
    const db = { users: [], swipes: [], messages: [], sessions: {} };
    seed(db);
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
    return db;
  }
  return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
}
let db = loadDb();
let saveTimer = null;
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2)), 100);
}

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}
function checkPassword(password, user) {
  const { hash } = hashPassword(password, user.salt);
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(user.hash, 'hex'));
}
function id() { return crypto.randomBytes(8).toString('hex'); }

function makeUser({ name, email, password, role, category, tagline, intro, lookingFor }) {
  const { salt, hash } = hashPassword(password);
  return {
    id: id(), name, email: email.toLowerCase(), salt, hash, role, category,
    tagline: tagline || '', intro: intro || '', lookingFor: lookingFor || '',
    createdAt: Date.now(),
  };
}

function seed(db) {
  const pw = 'demo1234';
  const demo = [
    { name: 'GreenLeaf Farms', role: 'startup', category: 'AgriTech', tagline: 'IoT soil sensors for small farmers',
      intro: 'We build low-cost soil moisture & nutrient sensors that send alerts to farmers by SMS. Piloting in 3 districts.',
      lookingFor: 'Agri co-operatives and distributors who want to deploy sensors at scale.' },
    { name: 'PayNest', role: 'startup', category: 'FinTech', tagline: 'UPI-first invoicing for freelancers',
      intro: 'Create GST-ready invoices and get paid instantly via UPI. 2,000+ freelancers on our beta.',
      lookingFor: 'Agencies and SMEs that pay many freelancers each month.' },
    { name: 'MediTrack', role: 'startup', category: 'HealthTech', tagline: 'Smart medicine reminders for elders',
      intro: 'A pill box + app that reminds patients and alerts family if a dose is missed.',
      lookingFor: 'Hospitals, clinics and pharmacies for pilot programs.' },
    { name: 'LearnLoop', role: 'startup', category: 'EdTech', tagline: 'AI tutor in regional languages',
      intro: 'Personalised maths & science practice in Malayalam, Tamil and Hindi.',
      lookingFor: 'Schools and coaching centres.' },
    { name: 'Kerala Spice Exports', role: 'client', category: 'AgriTech', tagline: 'Looking for farm-tech partners',
      intro: 'Exporter working with 400+ farmers. We want better crop quality data.', lookingFor: 'Sensor & traceability solutions.' },
    { name: 'Sunrise Hospital', role: 'client', category: 'HealthTech', tagline: 'Digitising patient follow-ups',
      intro: '250-bed multi-speciality hospital exploring remote patient monitoring.', lookingFor: 'HealthTech startups with pilot-ready products.' },
    { name: 'BrightPath Academy', role: 'client', category: 'EdTech', tagline: 'Modernising our classrooms',
      intro: 'Network of 12 schools wanting adaptive learning tools.', lookingFor: 'EdTech products for grades 6–10.' },
    { name: 'Nova Creative Agency', role: 'client', category: 'FinTech', tagline: 'We pay 80+ freelancers monthly',
      intro: 'Design & marketing agency. Payments to freelancers are a headache.', lookingFor: 'Payment & invoicing automation.' },
  ];
  demo.forEach((d, i) => db.users.push(makeUser({ ...d, email: `demo${i + 1}@startmatch.test`, password: pw })));
}

const publicUser = (u) => u && ({
  id: u.id, name: u.name, role: u.role, category: u.category,
  tagline: u.tagline, intro: u.intro, lookingFor: u.lookingFor,
});
const findUser = (uid) => db.users.find((u) => u.id === uid);
const hasLiked = (from, to) => db.swipes.some((s) => s.from === from && s.to === to && s.action === 'like');
const isMatch = (a, b) => hasLiked(a, b) && hasLiked(b, a);

// ---------- HTTP ----------
const app = express();
app.use(express.json({ limit: '100kb' }));
app.use(express.static(path.join(__dirname, 'public')));

function auth(req, res, next) {
  const token = (req.headers.authorization || '').replace('Bearer ', '');
  const uid = db.sessions[token];
  const user = uid && findUser(uid);
  if (!user) return res.status(401).json({ error: 'Not signed in' });
  req.user = user;
  next();
}
function newSession(user) {
  const token = crypto.randomBytes(24).toString('hex');
  db.sessions[token] = user.id;
  save();
  return token;
}
const clean = (s, max) => String(s || '').trim().slice(0, max);

app.get('/api/categories', (req, res) => res.json(CATEGORIES));

app.post('/api/signup', (req, res) => {
  const b = req.body || {};
  const name = clean(b.name, 60), email = clean(b.email, 120).toLowerCase(), password = String(b.password || '');
  if (!name || !/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: 'Enter a name and a valid email.' });
  if (password.length < 6) return res.status(400).json({ error: 'Password must be at least 6 characters.' });
  if (!['startup', 'client'].includes(b.role)) return res.status(400).json({ error: 'Choose Startup or Client.' });
  if (!CATEGORIES.includes(b.category)) return res.status(400).json({ error: 'Choose a category.' });
  if (db.users.some((u) => u.email === email)) return res.status(409).json({ error: 'That email is already registered.' });
  const user = makeUser({
    name, email, password, role: b.role, category: b.category,
    tagline: clean(b.tagline, 100), intro: clean(b.intro, 600), lookingFor: clean(b.lookingFor, 300),
  });
  db.users.push(user);
  res.json({ token: newSession(user), user: publicUser(user) });
});

app.post('/api/login', (req, res) => {
  const email = clean(req.body?.email, 120).toLowerCase();
  const user = db.users.find((u) => u.email === email);
  if (!user || !checkPassword(String(req.body?.password || ''), user)) {
    return res.status(401).json({ error: 'Wrong email or password.' });
  }
  res.json({ token: newSession(user), user: publicUser(user) });
});

app.post('/api/logout', auth, (req, res) => {
  delete db.sessions[(req.headers.authorization || '').replace('Bearer ', '')];
  save();
  res.json({ ok: true });
});

app.get('/api/me', auth, (req, res) => res.json(publicUser(req.user)));

app.put('/api/me', auth, (req, res) => {
  const b = req.body || {};
  if (b.name) req.user.name = clean(b.name, 60);
  if (CATEGORIES.includes(b.category)) req.user.category = b.category;
  ['tagline', 'intro', 'lookingFor'].forEach((k) => {
    if (k in b) req.user[k] = clean(b[k], k === 'intro' ? 600 : k === 'tagline' ? 100 : 300);
  });
  save();
  res.json(publicUser(req.user));
});

// Cards to swipe: the opposite role, not yet swiped, optional category filter.
app.get('/api/discover', auth, (req, res) => {
  const me = req.user;
  const swiped = new Set(db.swipes.filter((s) => s.from === me.id).map((s) => s.to));
  const cat = req.query.category;
  const list = db.users
    .filter((u) => u.id !== me.id && u.role !== me.role && !swiped.has(u.id))
    .filter((u) => !cat || cat === 'All' || u.category === cat)
    .map((u) => ({ ...publicUser(u), likedYou: hasLiked(u.id, me.id) }));
  res.json(list);
});

app.post('/api/swipe', auth, (req, res) => {
  const { targetId, action } = req.body || {};
  const target = findUser(targetId);
  if (!target || !['like', 'pass'].includes(action)) return res.status(400).json({ error: 'Bad swipe' });
  db.swipes = db.swipes.filter((s) => !(s.from === req.user.id && s.to === targetId));
  db.swipes.push({ from: req.user.id, to: targetId, action, at: Date.now() });
  save();
  const matched = action === 'like' && isMatch(req.user.id, targetId);
  if (matched) {
    io.to(targetId).emit('match', publicUser(req.user));
  } else if (action === 'like') {
    io.to(targetId).emit('liked', { name: req.user.name });
  }
  res.json({ matched, user: matched ? publicUser(target) : null });
});

app.get('/api/matches', auth, (req, res) => {
  const me = req.user.id;
  const matches = db.users
    .filter((u) => u.id !== me && isMatch(me, u.id))
    .map((u) => {
      const msgs = db.messages.filter((m) => (m.from === me && m.to === u.id) || (m.from === u.id && m.to === me));
      const last = msgs[msgs.length - 1];
      return { ...publicUser(u), online: onlineUsers.has(u.id), lastMessage: last || null };
    })
    .sort((a, b) => (b.lastMessage?.at || 0) - (a.lastMessage?.at || 0));
  const likedMe = db.users
    .filter((u) => hasLiked(u.id, me) && !db.swipes.some((s) => s.from === me && s.to === u.id))
    .map(publicUser);
  res.json({ matches, likedMe });
});

app.get('/api/messages/:userId', auth, (req, res) => {
  const me = req.user.id, other = req.params.userId;
  if (!isMatch(me, other)) return res.status(403).json({ error: 'You can only chat with matches.' });
  res.json(db.messages.filter((m) => (m.from === me && m.to === other) || (m.from === other && m.to === me)));
});

// ---------- Socket.io: chat + WebRTC signaling ----------
const server = http.createServer(app);
const io = new Server(server);
const onlineUsers = new Map(); // userId -> count of sockets

io.use((socket, next) => {
  const uid = db.sessions[socket.handshake.auth?.token];
  if (!uid || !findUser(uid)) return next(new Error('unauthorized'));
  socket.userId = uid;
  next();
});

io.on('connection', (socket) => {
  const me = socket.userId;
  socket.join(me);
  onlineUsers.set(me, (onlineUsers.get(me) || 0) + 1);
  socket.broadcast.emit('presence', { userId: me, online: true });

  socket.on('dm', ({ to, text }, ack) => {
    text = clean(text, 2000);
    if (!text || !isMatch(me, to)) return ack?.({ error: 'Not allowed' });
    const msg = { id: id(), from: me, to, text, at: Date.now() };
    db.messages.push(msg);
    save();
    io.to(to).emit('dm', msg);
    socket.to(me).emit('dm', msg); // sync my other tabs
    ack?.({ ok: true, msg });
  });

  socket.on('typing', ({ to }) => { if (isMatch(me, to)) io.to(to).emit('typing', { from: me }); });

  // Relay WebRTC signaling between matched users only.
  ['call:offer', 'call:answer', 'call:ice', 'call:end', 'call:reject'].forEach((evt) => {
    socket.on(evt, (payload = {}) => {
      if (!payload.to || !isMatch(me, payload.to)) return;
      const from = publicUser(findUser(me));
      io.to(payload.to).emit(evt, { ...payload, from });
    });
  });

  socket.on('disconnect', () => {
    const n = (onlineUsers.get(me) || 1) - 1;
    if (n <= 0) {
      onlineUsers.delete(me);
      socket.broadcast.emit('presence', { userId: me, online: false });
    } else onlineUsers.set(me, n);
  });
});

server.listen(PORT, () => console.log(`StartMatch running at http://localhost:${PORT}`));
