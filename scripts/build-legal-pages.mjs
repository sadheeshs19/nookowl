// Builds the public website (docs/) for nooksowl.com. GitHub Pages serves the docs/ folder.
// Terms, Privacy and Support come from src/legal/content.json, so the app and the site always match.
// Child safety and Delete account come from scripts/pages/*.html.
// Run: node scripts/build-legal-pages.mjs
import { mkdirSync, readFileSync, writeFileSync, copyFileSync, existsSync } from 'node:fs';

const legal = JSON.parse(readFileSync(new URL('../src/legal/content.json', import.meta.url), 'utf8'));
const out = new URL('../docs/', import.meta.url);
mkdirSync(out, { recursive: true });

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const page = (name) => readFileSync(new URL(`./pages/${name}.html`, import.meta.url), 'utf8');

// The app's "Paper" colours: warm ivory pages, soft-white cards, warm ink, Nooks orange.
const css = `
:root { --bg:#F6F2EC; --card:#FFFDF9; --surface:#F0EBE3; --text:#231E1A; --muted:#6A6159; --accent:#C2410C; --link:#B53D0B;
  --border:rgba(70,50,30,.12); --bar:#1C1917; --shadow:0 6px 24px rgba(90,58,30,.08); color-scheme: light; }
@media (prefers-color-scheme: dark) { :root { --bg:#161412; --card:#201D1A; --surface:#2A2622; --text:#ECE5DC; --muted:#A69C91;
  --accent:#C2410C; --link:#F0965A; --border:rgba(255,235,210,.09); --bar:#0E0C0B; --shadow:none; color-scheme: dark; } }
* { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }
body { margin:0; background:var(--bg); color:var(--text); font:17px/1.65 Inter, system-ui, -apple-system, "Segoe UI", sans-serif; -webkit-font-smoothing:antialiased; }
a { color:var(--link); }
.bar { background:var(--bar); color:#fff; }
.bar .in { max-width:1040px; margin:0 auto; padding:14px 20px; display:flex; align-items:center; gap:12px; flex-wrap:wrap; }
.brand { display:flex; align-items:center; gap:10px; color:#fff; text-decoration:none; font:700 21px/1 "Bricolage Grotesque", system-ui, sans-serif; letter-spacing:-.3px; }
.brand img { width:38px; height:38px; border-radius:10px; }
nav { margin-left:auto; display:flex; gap:18px; flex-wrap:wrap; }
nav a { color:rgba(255,255,255,.72); text-decoration:none; font-size:15px; }
nav a:hover, nav a[aria-current] { color:#FFB067; }
h1, h2, h3 { font-family:"Bricolage Grotesque", system-ui, sans-serif; letter-spacing:-.4px; }
h1 { font-size:clamp(34px,6vw,54px); line-height:1.06; margin:0 0 16px; }
h2 { font-size:24px; line-height:1.2; margin:34px 0 8px; }
h3 { font-size:19px; margin:0 0 6px; }
p { margin:0 0 12px; }
.muted { color:var(--muted); font-size:15px; }
.doc { max-width:760px; margin:36px auto 0; padding:0 20px; }
.doc article { background:var(--card); border:1px solid var(--border); border-radius:24px; padding:clamp(22px,4vw,40px); box-shadow:var(--shadow); }
.doc article h1 { font-size:clamp(30px,5vw,40px); }
.contact { margin-top:30px; padding:16px 18px; border-radius:16px; background:var(--surface); }
a.mail { font-weight:600; }
/* Home */
.hero { max-width:1040px; margin:0 auto; padding:56px 20px 24px; display:grid; gap:40px; grid-template-columns:1.1fr .9fr; align-items:center; }
.eyebrow { display:inline-block; font-size:13px; font-weight:600; letter-spacing:.8px; text-transform:uppercase; color:var(--link); margin-bottom:14px; }
.lead { font-size:19px; color:var(--muted); max-width:30em; }
.stores { display:flex; gap:10px; flex-wrap:wrap; margin:24px 0 8px; }
.store { display:inline-flex; flex-direction:column; justify-content:center; min-width:170px; padding:10px 18px; border-radius:14px; background:var(--bar); color:#fff; text-decoration:none; line-height:1.25; }
.store small { font-size:12px; color:rgba(255,255,255,.7); } .store b { font-size:17px; }
.phone { justify-self:center; width:min(320px,76vw); height:auto; filter:drop-shadow(0 24px 40px rgba(60,40,20,.25)); }
.section { max-width:1040px; margin:0 auto; padding:36px 20px 0; }
.grid { display:grid; gap:14px; grid-template-columns:repeat(auto-fit,minmax(230px,1fr)); }
.card { background:var(--card); border:1px solid var(--border); border-radius:22px; padding:22px; box-shadow:var(--shadow); }
.card p { color:var(--muted); font-size:16px; margin:0; }
.step { display:inline-flex; width:32px; height:32px; border-radius:16px; align-items:center; justify-content:center; background:var(--accent); color:#fff; font-weight:700; font-size:15px; margin-bottom:12px; }
.note { margin-top:14px; padding:16px 20px; border-radius:18px; background:var(--surface); color:var(--muted); font-size:16px; }
footer { max-width:1040px; margin:56px auto 0; padding:22px 20px 40px; border-top:1px solid var(--border); color:var(--muted); font-size:14px; display:flex; flex-wrap:wrap; gap:8px 18px; }
footer a { color:var(--muted); text-decoration:none; } footer a:hover { color:var(--link); }
footer .copy { width:100%; margin-top:6px; }
@media (max-width: 760px) { .hero { grid-template-columns:1fr; padding-top:36px; } .phone { order:2; } nav { width:100%; margin-left:0; gap:16px; } }
`;

const LINKS = [
  ['support.html', 'Support'],
  ['privacy.html', 'Privacy'],
  ['terms.html', 'Terms'],
];

const shell = (title, file, body, description = 'Nooks Owl is a voice chat app for adults. Post a topic, find people open to talk, and call when you’re both ready.') => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · Nooks Owl</title>
<meta name="description" content="${esc(description)}">
<meta name="theme-color" content="#1C1917">
<meta property="og:title" content="${esc(title)} · Nooks Owl">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="https://nooksowl.com/icon.png">
<link rel="icon" href="icon.png">
<link rel="apple-touch-icon" href="icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,700&family=Inter:wght@400;600;700&display=swap">
<style>${css}</style>
</head>
<body>
<header class="bar"><div class="in"><a class="brand" href="index.html"><img src="icon.png" alt="">Nooks Owl</a>
<nav>${LINKS.map(([href, label]) => `<a href="${href}"${href === file ? ' aria-current="page"' : ''}>${label}</a>`).join('')}</nav></div></header>
${body}
<footer><a href="index.html">Home</a><a href="support.html">Support</a><a href="privacy.html">Privacy Policy</a><a href="terms.html">Terms of Use</a><a href="child-safety.html">Child safety</a><a href="delete-account.html">Delete account</a><a href="mailto:${esc(legal.supportEmail)}">${esc(legal.supportEmail)}</a>
<span class="copy">© 2026 Nooks Owl · For people aged 18 and over</span></footer>
</body></html>
`;

const doc = (inner) => `<main class="doc"><article>${inner}</article></main>`;
const contact = `<div class="contact"><b>Contact</b><p>Email <a class="mail" href="mailto:${esc(legal.supportEmail)}">${esc(legal.supportEmail)}</a></p></div>`;

for (const [file, p] of [['terms.html', legal.terms], ['privacy.html', legal.privacy], ['support.html', legal.support]]) {
  const inner = `<h1>${esc(p.title)}</h1><p class="muted">Last updated ${esc(legal.updated)}</p><p>${esc(p.intro)}</p>
${p.sections.map((s) => `<h2>${esc(s.h)}</h2>${s.p.map((x) => `<p>${esc(x)}</p>`).join('')}`).join('\n')}
${contact}`;
  writeFileSync(new URL(file, out), shell(p.title, file, doc(inner)));
}

writeFileSync(new URL('child-safety.html', out), shell('Child Safety Standards', 'child-safety.html', doc(page('child-safety'))));
writeFileSync(new URL('delete-account.html', out), shell('Delete your account', 'delete-account.html', doc(page('delete-account'))));

// Home page
const home = `<main>
<section class="hero">
  <div>
    <span class="eyebrow">Voice chat by topic</span>
    <h1>A quiet corner to talk with kind people</h1>
    <p class="lead">Post what you’d like to talk about, find someone who’s free, and call when you’re both ready. Books, languages, cricket, careers, or just a sleepless night.</p>
    <div class="stores">
      <span class="store"><small>Coming soon on</small><b>App Store</b></span>
      <span class="store"><small>Coming soon on</small><b>Google Play</b></span>
    </div>
    <p class="muted">For adults 18 and over.</p>
  </div>
  <img class="phone" src="app-phone.png" alt="The Nooks Owl Topics screen: people posting what they want to talk about">
</section>

<section class="section">
  <h2>How it works</h2>
  <div class="grid">
    <div class="card"><span class="step">1</span><h3>Post a topic</h3><p>Say what’s on your mind, from a book you just finished to a language you’re learning.</p></div>
    <div class="card"><span class="step">2</span><h3>Find your people</h3><p>See who’s open to calls, read their topics, and send a call request or a message.</p></div>
    <div class="card"><span class="step">3</span><h3>Talk when you’re both ready</h3><p>Calls only start when both of you agree. No surprise rings, ever.</p></div>
  </div>
</section>

<section class="section">
  <h2>Made to feel safe and calm</h2>
  <div class="grid">
    <div class="card"><h3>Private by default</h3><p>We never show your email, never record your calls, and never sell your data.</p></div>
    <div class="card"><h3>Kind by design</h3><p>Report or block anyone in one tap. Every report is reviewed within 24 hours.</p></div>
    <div class="card"><h3>More than calls</h3><p>Keep in touch with messages, voice notes and hoots, a little “I’m here” for a friend.</p></div>
    <div class="card"><h3>Easy on the eyes</h3><p>Warm colours, readable text and a gentle dark mode for late-night chats.</p></div>
  </div>
  <p class="note">Questions? Visit <a href="support.html">Support</a> or email <a class="mail" href="mailto:${esc(legal.supportEmail)}">${esc(legal.supportEmail)}</a>.</p>
</section>
</main>`;
writeFileSync(new URL('index.html', out), shell('A quiet corner to talk', 'index.html', home));

// Serve the site at the app's own domain.
writeFileSync(new URL('CNAME', out), 'nooksowl.com\n');
// AdMob's authorised seller file, served at https://nooksowl.com/app-ads.txt
writeFileSync(new URL('app-ads.txt', out), 'google.com, pub-8952413727551348, DIRECT, f08c47fec0942fa0\n');
// No Jekyll processing on GitHub Pages.
writeFileSync(new URL('.nojekyll', out), '');
const icon = new URL('../assets/brand/app-icon-1024.png', import.meta.url);
if (existsSync(icon)) copyFileSync(icon, new URL('icon.png', out));
console.log('Built docs/: index, terms, privacy, support, child-safety, delete-account');
