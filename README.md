# StartMatch

A web app where **startups find clients** (and clients find startups): browse profiles, mark the ones you are interested in, and connect when the interest is mutual.

**Live demo:** https://startmatch.onrender.com
(Free hosting: the first visit after a quiet period can take up to a minute to load.)

**Team:** Sudev Veliyil Jeemon · Anandhu Chithrakumari Sudeesan · Muhammeded Ajnas · Muhammed Azeez

## Features
- **Sign up as a Startup or a Client** and pick a category (FinTech, HealthTech, EdTech, AgriTech, …)
- **Profile card**: name, tagline, short intro of what you are working on, and what you are looking for
- **Discover**: browse cards of the other side, filtered by category, and choose **Interested** or **Skip** (buttons or drag); cards show "Interested in you"
- **Connections**: when both sides are interested → a "You are now connected" screen appears in real time
- **Direct messages** between connections, with typing indicator and online status
- **Audio & video calls** in the browser (WebRTC), with mute, camera toggle and hang-up

## Try it quickly
Open https://startmatch.onrender.com in two browser windows (or on two devices) and log in as a startup and a client from the same category, e.g.:
- `demo1@startmatch.test`: GreenLeaf Farms (startup, AgriTech)
- `demo5@startmatch.test`: Kerala Spice Exports (client, AgriTech)

Password for both: `demo1234`. Click **Interested** on each other, then chat or call.

## Run it locally
Requires Node.js 18+.

```
npm install
npm start
```
(On Windows PowerShell, use `npm.cmd install` and `npm.cmd start` if `npm` is blocked.)

Open http://localhost:3000. To try connecting, chat and calls on one computer, open a second browser window (or an incognito window) and log in as a different user — each tab keeps its own login.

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
