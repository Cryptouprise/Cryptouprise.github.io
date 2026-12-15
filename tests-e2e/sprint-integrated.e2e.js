/* DoorBoss v95 sprint: combined click-through of the MERGED app (video dock + UX polish + assistant actions + present flow).
   Chief crew (integrate), 12/15. Every backend is stubbed (portal /api/*, the Hermes /call window as a fake page speaking the
   ready/init/state/textlink/ended protocol, /ask, /ask/confirm, /ask/propose). Everything else is aborted except CDN scripts/fonts.

   Flow, on a phone (390x844 touch) and a desktop (1440x900):
     open a lead -> 📲 Present (one text) -> prefilled text dialog above the dock -> call docked (End + Minimize visible)
     -> minimize -> Back (call keeps running) -> door card "✨ Ask AI about this house" -> confirm card -> Approve
     -> End in the dock -> confirm -> call gone, no leftover Back guard.

   Run:  python3 -m http.server 8105 --bind 127.0.0.1   (from the repo root)
         PORT=8105 SHOTS=<dir> NODE_PATH=<dir with playwright 1.66>/node_modules node tests-e2e/sprint-integrated.e2e.js
   Exit 1 on any FAIL. */
const { chromium, devices } = require('playwright');
const fs = require('fs');
const PORT = process.env.PORT || 8105, ORIGIN = 'http://127.0.0.1:' + PORT, APP = ORIGIN + '/doorboss/index.prod.html';
const AI = 'https://doorboss-ai.178-156-248-248.sslip.io';
const SHOTS = process.env.SHOTS || '/workspace/d2d/screenshots-review/integrate';
fs.mkdirSync(SHOTS, { recursive: true });
const ME = { id: 'u9', name: 'Chase Fowler', role: 'rep', color: '#2b7fff', team_id: 't1', email: 'rep@example.test', company_id: 'c1' };
const now = new Date().toISOString();
const PROPS = [1, 2, 3].map(i => ({ id: 'p' + i, lat: 39.74 + i * 0.001, lng: -104.99 + i * 0.001, address: (100 + i) + ' Test St', city: 'Denver', state: 'CO', zip: '80202', owner_name: 'Maria Lopez', owner_phone: '(720) 555-01' + (10 + i), installer: 'SunGone Solar', installer_status: 'bankrupt', status: 'interested', created_at: now, updated_at: now }));
const LINK = AI + '/j/AbCdEfGhIjKl';
const CARD = { token: 'tok-text-1', payload: { tool: 'draft_and_send_text', lead_id: 'p1', message: 'Hi Maria…', to: '+17205550111' }, expires_in: 600,
  card: { kind: 'outward', channel: 'text', title: 'Send text', to: 'Maria Lopez - 101 Test St', recipient: '+17205550111', from: 'your CRM line', body: 'Hi Maria, it\'s Chase with Elite Solar Recovery. Thanks for the call today, I will drop off the checklist tomorrow at 4.' } };

/* fake call window: same postMessage protocol as call.html; End inside it posts "ended" (the real call.html now confirms first, tested in dial-smart-system) */
const FAKE_CALL = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;background:#0b141d;color:#fff;font:14px system-ui}
.vid{margin:8px;height:300px;background:linear-gradient(135deg,#1f7a5a,#145a8a);display:grid;place-items:center;font-size:26px;font-weight:700;border-radius:10px}button{margin:8px;min-height:40px}</style></head><body>
<div class="vid">VIDEO (fake call window)</div><button id="tl">📲 Text the link</button><button id="end">End call</button>
<script>const P = window.parent, O = new URLSearchParams(location.search).get('o') || '*'; const post = m => P.postMessage(m, O); window.__init = null; let ended = false;
addEventListener('message', e => { const m = e.data || {}; if (m.type === 'init') { window.__init = m; post({ type: 'state', status: 'starting', room: '', lines: [], sugs: [] });
  setTimeout(() => post({ type: 'state', status: 'live', room: m.rejoin || 'db-0123456789', exp: Math.floor(Date.now() / 1000) + 3600, remote: true, link: ${JSON.stringify(LINK)}, lines: [], sugs: [] }), 400); }
  if (m.type === 'end') { ended = true; window.__endedByOpener = true; } });
document.getElementById('tl').onclick = () => post({ type: 'textlink', link: ${JSON.stringify(LINK)}, body: 'x' });
document.getElementById('end').onclick = () => { ended = true; post({ type: 'ended', by: 'end' }); };
addEventListener('pagehide', () => post({ type: 'ended', by: ended ? 'end' : 'closed' }));
post({ type: 'ready' });</script></body></html>`;

let fails = 0; const check = (n, ok, d) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (d ? '  (' + d + ')' : '')); if (!ok) fails++; };
async function stub(ctx, seen) {
  await ctx.route('**/*', async route => {
    const req = route.request(); const u = new URL(req.url());
    const json = (b, s) => route.fulfill({ status: s || 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(b) });
    if (u.origin === ORIGIN) {
      if (!u.pathname.startsWith('/api/')) return route.continue();
      const p = u.pathname.slice(4);
      if (p === '/me') return json(ME); if (p === '/users') return json([ME]); if (p === '/settings' || p === '/goals') return json({});
      if (p.startsWith('/properties')) return json(PROPS); if (p.startsWith('/houses')) return json({ error: 'no' }, 404);
      if (p.startsWith('/portal/')) return json({});
      return json(req.method() === 'GET' ? [] : {});
    }
    if (u.origin === AI) {
      if (req.method() === 'OPTIONS') return json({});
      if (u.pathname === '/call') return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: FAKE_CALL });
      if (/^\/deck\/.*\.jpg$/.test(u.pathname) || u.pathname === '/health') return route.continue();
      let b = {}; try { b = req.postDataJSON() || {}; } catch (e) {}
      if (u.pathname === '/ask') { seen.ask.push(b); return json({ answer: 'Here is a thank-you text for Maria Lopez. Check it and tap Approve to send.', scope: 'only your own doors', actions: [CARD], actions_mode: 'dry-run' }); }
      if (u.pathname === '/ask/confirm') { seen.confirm.push(b); return json({ ok: true, dry_run: true, done: 'Practice mode: nothing was sent or changed. It would: Send text.' }); }
      if (u.pathname === '/ask/propose') { seen.propose.push(b); return json(CARD); }
      seen.other.push(req.method() + ' ' + u.pathname); return json({});
    }
    if (/(^|\.)(cdnjs\.cloudflare\.com|fonts\.googleapis\.com|fonts\.gstatic\.com|unpkg\.com|cdn\.jsdelivr\.net)$/.test(u.hostname)) return route.continue();
    if (/tile|openstreetmap|arcgis|carto/.test(u.hostname)) return route.fulfill({ status: 204, body: '' });
    return route.abort();
  });
}
/* is the element's centre the top-most thing there and inside the viewport */
const tappable = (page, sel) => page.evaluate(sel => { const el = document.querySelector(sel); if (!el) return 'missing'; const r = el.getBoundingClientRect(); if (!r.width || !r.height) return 'hidden';
  const x = r.left + r.width / 2, y = r.top + r.height / 2; if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return 'offscreen';
  const top = document.elementFromPoint(x, y); return top && (top === el || el.contains(top)) ? 'ok' : 'covered by ' + (top ? (top.id || top.className || top.tagName) : 'nothing'); }, sel);

async function run(kind) {
  const browser = await chromium.launch();
  const opts = kind === 'phone' ? Object.assign({}, devices['iPhone 13'], { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }) : { viewport: { width: 1440, height: 900 } };
  const ctx = await browser.newContext(opts); const seen = { ask: [], confirm: [], propose: [], other: [] }; await stub(ctx, seen);
  await ctx.addInitScript(() => { try { localStorage.setItem('doorboss.token', 'test-token'); localStorage.setItem('doorboss.gps.consent', '1'); localStorage.setItem('doorboss.a2hs.v1', JSON.stringify({ dismissed: Date.now() })); } catch (e) {} });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => { errs.push(e.message); console.log('  [pageerror]', e.message); });
  let n = 0; const shot = name => page.screenshot({ path: SHOTS + '/' + String(++n).padStart(2, '0') + '-' + name + '-' + kind + '.png' });
  const closeModals = () => page.evaluate(() => { try { if (!document.getElementById('modal').hidden) closeModal(); } catch (e) {} });
  await page.goto(ORIGIN + '/tests-e2e/blank.html').catch(() => {});
  await page.goto(APP);
  await page.waitForFunction(() => typeof A !== 'undefined' && A && A.me && A.props && A.props.length, null, { timeout: 30000 }); await page.waitForTimeout(1500);
  await closeModals();
  check(kind + ': app shows v95', await page.evaluate(() => /v95/.test(document.documentElement.innerHTML)));
  await shot('map');

  // 1. open a lead: the door card
  await page.evaluate(() => openSheet('p1')); await page.waitForTimeout(700); await closeModals();
  await shot('door-card');
  check(kind + ': door card has the assistant button', await page.isVisible('.ask-house'));
  await page.evaluate(() => { try { closeSheet(); } catch (e) { history.back(); } }); await page.waitForTimeout(500);

  // 2. client screen -> 📲 Present (one text)
  await page.evaluate(() => CW.open('p1')); await page.waitForSelector('#vcCard [data-vc="present"]'); await page.waitForTimeout(1200); await closeModals();
  await page.evaluate(() => document.querySelector('#vcCard').scrollIntoView({ block: 'center' })); await page.waitForTimeout(200);
  await shot('client-screen-present-button');
  await page.click('#vcCard [data-vc="present"]');
  await page.waitForSelector('#vcPresTxt', { timeout: 10000 }); await page.waitForTimeout(400);
  await shot('present-one-text-over-dock');
  const txt = await page.$eval('#vcPresTxt', e => e.value);
  check(kind + ': prefilled text has the short link', txt.includes(LINK), txt.slice(0, 80));
  const pb = await tappable(page, '#modalBox button.primary');
  check(kind + ': text dialog buttons are above the docked call (tappable)', pb === 'ok', pb);
  check(kind + ': dock is up behind the dialog', !!(await page.$('#vcDock')));
  await page.click('#modalBox button:not(.primary)'); await page.waitForTimeout(300); // Copy (closes)
  await closeModals();
  const mdz = await page.evaluate(() => document.getElementById('modal').style.zIndex);
  check(kind + ': text dialog z-index restored after close (other dialogs not forced over the dock)', mdz === '', mdz);

  // 3. call docked
  await shot('call-docked');
  for (const s of ['#vcDock [data-vd="end"]', '#vcDock [data-vd="min"]', '[data-cw="discard"]']) { const t = await tappable(page, s); check(kind + ': tappable during call: ' + s, t === 'ok', t); }

  // 4. minimize
  await page.click('#vcDock [data-vd="min"]'); await page.waitForTimeout(400);
  await shot('call-minimized');
  check(kind + ': minimized bar shows Show call', (await tappable(page, '#vcDock [data-vd="restore"]')) === 'ok');

  // 5. Back: the call keeps running
  await page.goBack({ timeout: 5000 }).catch(() => {}); await page.waitForTimeout(1200);
  check(kind + ': Back stays in DoorBoss', page.url().startsWith(APP), page.url());
  check(kind + ': Back keeps the call', await page.evaluate(() => !!(document.getElementById('vcFrame') && CW.video.state.win)).catch(() => false));
  await shot('after-back');
  await page.evaluate(() => { try { if (CW.api.state()) CW.close(); } catch (e) {} }); await page.waitForTimeout(400);

  // 6. door card -> ✨ Ask AI about this house -> confirm card -> Approve
  await page.evaluate(() => openSheet('p1')); await page.waitForSelector('.ask-house', { timeout: 5000 }); await page.waitForTimeout(500); await closeModals();
  await page.locator('.ask-house').scrollIntoViewIfNeeded();
  const ah = await tappable(page, '.ask-house'); check(kind + ': "Ask AI about this house" tappable during the call', ah === 'ok', ah);
  const ahH = await page.$eval('.ask-house', e => Math.round(e.getBoundingClientRect().height)); check(kind + ': it is a 44px tap target', ahH >= 44, ahH + 'px');
  await shot('door-card-during-call');
  await page.click('.ask-house'); await page.waitForTimeout(300);
  check(kind + ': lead pill shows', await page.isVisible('#askLead'));
  await page.fill('#askIn', 'Text Maria a thank-you for today'); await page.click('#askGo');
  await page.locator('.ask-card').first().waitFor({ timeout: 5000 }); await page.waitForTimeout(300);
  check(kind + ': /ask carried lead_id', seen.ask.length && seen.ask[seen.ask.length - 1].lead_id === 'p1', JSON.stringify(seen.ask[seen.ask.length - 1] || {}).slice(0, 120));
  const c1 = page.locator('.ask-card').first();
  check(kind + ': confirm card shows recipient + exact words', /\+17205550111/.test(await c1.textContent()) && /drop off the checklist/.test(await c1.textContent()));
  await shot('assistant-confirm-card-during-call');
  for (const s of ['#askClose', '#askGo']) { const t = await tappable(page, s); check(kind + ': assistant control not under the dock: ' + s, t === 'ok', t); }
  const ap = c1.locator('button', { hasText: /Approve/ }).first(); await ap.scrollIntoViewIfNeeded();
  await ap.click(); await page.waitForTimeout(500);
  check(kind + ': Approve -> /ask/confirm with the token', seen.confirm.length === 1 && seen.confirm[0].token === 'tok-text-1');
  check(kind + ': result shown (practice mode)', /Practice mode/.test(await c1.textContent()));
  await shot('assistant-approved');
  await page.click('#askClose').catch(() => {}); await page.waitForTimeout(300);
  await page.evaluate(() => { try { closeSheet(); } catch (e) {} }); await page.waitForTimeout(400);
  check(kind + ': call still running after the assistant', await page.evaluate(() => !!(document.getElementById('vcFrame') && CW.video.state.win)));

  // 7. End with confirm (from the dock)
  await page.evaluate(() => { const d = document.querySelector('#vcDock [data-vd="restore"]'); if (d && d.offsetParent) d.click(); }); await page.waitForTimeout(300);
  await page.click('#vcDock [data-vd="end"]'); await page.waitForTimeout(400);
  await shot('end-confirm');
  check(kind + ': End asks to confirm, call still on', /End the video call/.test(await page.textContent('#modalBox')) && !!(await page.$('#vcFrame')));
  const yb = await tappable(page, '#modalBox button.primary'); check(kind + ': End confirm button tappable above the dock', yb === 'ok', yb);
  await page.click('#modalBox button.primary'); await page.waitForTimeout(1300);
  await shot('call-ended');
  check(kind + ': call ended, dock gone, room forgotten', !(await page.$('#vcDock')) && await page.evaluate(() => !localStorage.getItem('esr.activeCall.v1')));
  check(kind + ': no leftover Back guard', await page.evaluate(() => !(history.state && history.state.vc)));
  check(kind + ': no page errors', errs.length === 0, errs.join(' | '));
  console.log('  other AI calls:', seen.other.join(' | '));
  await browser.close();
}
(async () => { for (const k of ['phone', 'desktop']) { console.log('== ' + k); try { await run(k); } catch (e) { console.log('FAIL ' + k + ' crashed: ' + e.message); fails++; } } console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0); })();
