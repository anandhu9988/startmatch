# StartMatch

A web app where **startups find clients** (and clients find startups) by swiping, Tinder-style.

**Team:** Sudev Veliyil Jeemon · Anandhu Chithrakumari Sudeesan · Muhammeded Ajnas · Muhammed Azeez

## Features
- **Sign up as a Startup or a Client** and pick a category (FinTech, HealthTech, EdTech, AgriTech, …)
- **Profile card**: name, tagline, short intro of what you are working on, and what you are looking for
- **Discover**: swipe right (like) / left (pass) on cards of the other side, filtered by category; cards show "♥ Likes you"
- **Matching**: when both sides like each other → "It's a match!" popup in real time
- **Direct messages** between matches, with typing indicator and online status
- **Audio & video calls** in the browser (WebRTC), with mute, camera toggle and hang-up

## Run it
Requires Node.js 18+.

```
npm install
npm start
```

Open http://localhost:3000. To try matching/chat/calls on one computer, open a second browser window (or an incognito window) and log in as a different user — each tab keeps its own login.

Demo accounts: 30 startups and 30 clients across all 12 categories (password `demo1234`; all names are fictional):
- Startups: `demo1` … `demo4` and `demo9` … `demo34` `@startmatch.test`
- Clients: `demo5` … `demo8` and `demo35` … `demo60` `@startmatch.test`

The profiles live in `seed-profiles.js`. Any that are missing are added when the server starts, without touching accounts you created.
Delete `data/db.json` to reset all data.

## Tech
- **Backend:** Node.js, Express, Socket.io; data in a JSON file (`data/db.json`); passwords hashed with scrypt
- **Frontend:** HTML, CSS, vanilla JavaScript
- **Calls:** WebRTC peer-to-peer, with Socket.io used for signaling

## Notes for going live
- Browsers only allow camera/microphone on `https://` or `localhost`, so deploy behind HTTPS.
- Calls between different networks may need a TURN server (e.g. coturn) in addition to the STUN servers used now.
- Swap the JSON file for a real database (MongoDB / PostgreSQL) for many users.
