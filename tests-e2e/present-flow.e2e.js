/* DoorBoss v95 "Present (one text)": headless Playwright click-through (Chief crew (present), 12/15).
   Portal /api/* and the Hermes /call window are stubbed (a fake call window that speaks the same postMessage protocol as call.html 1.24).
   Nothing leaves the box except CDN scripts/fonts. No text is sent: the test stops at the "No OK to text on file" check.
   Run:  python3 -m http.server 8102 --bind 127.0.0.1   (from the repo root)
         NODE_PATH=/path/to/node_modules node tests-e2e/present-flow.e2e.js
   env:  PORT (8102), SHOTS (screenshot dir). Exit 1 on any FAIL. */
const { chromium, devices } = require('playwright');
const fs = require('fs');
const PORT = process.env.PORT || 8102, ORIGIN = 'http://127.0.0.1:' + PORT, APP = ORIGIN + '/doorboss/index.prod.html';
const AI = 'https://doorboss-ai.178-156-248-248.sslip.io';
const SHOTS = process.env.SHOTS || '/workspace/d2d/screenshots-review/present';
fs.mkdirSync(SHOTS, { recursive: true });
const ME = { id: 'u9', name: 'Chase Fowler', role: 'manager', color: '#2b7fff', team_id: 't1', email: 'rep@example.test' };
const now = new Date().toISOString();
const PROPS = [1, 2].map(i => ({ id: 'p' + i, lat: 39.74 + i * 0.001, lng: -104.99 + i * 0.001, address: (100 + i) + ' Test St', city: 'Denver', state: 'CO', zip: '80202', owner_name: 'Maria Lopez', owner_phone: '(720) 555-01' + (10 + i), installer: 'SunGone Solar', installer_status: 'bankrupt', status: 'none', created_at: now }));
const LINK = AI + '/j/AbCdEfGhIjKl';
const FAKE_CALL = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0;background:#0b141d;color:#fff;font:14px system-ui}.vid{margin:8px;height:220px;background:linear-gradient(135deg,#c4561f,#7a2f0c);display:grid;place-items:center;font-size:24px;font-weight:700;border-radius:10px}button{margin:8px;min-height:40px}</style></head><body>
<div class="vid">VIDEO (fake call window)</div><button id="tl">📲 Text the link</button>
<script>const P = window.parent, O = new URLSearchParams(location.search).get('o') || '*'; const post = m => P.postMessage(m, O); window.__init = null;
addEventListener('message', e => { const m = e.data || {}; if (m.type === 'init') { window.__init = m; post({ type: 'state', status: 'starting', room: '', lines: [], sugs: [] });
  setTimeout(() => post({ type: 'state', status: 'live', room: 'db-0123456789', exp: Math.floor(Date.now() / 1000) + 3600, remote: false, link: ${JSON.stringify(LINK)}, lines: [], sugs: [] }), 400); }
  if (m.type === 'textlink-ok') window.__ack = (window.__ack || 0) + 1; });
document.getElementById('tl').onclick = () => post({ type: 'textlink', link: ${JSON.stringify(LINK)}, body: 'x' });
post({ type: 'ready' });</script></body></html>`;

let fails = 0; const check = (n, ok, d) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (d ? '  (' + d + ')' : '')); if (!ok) fails++; };
async function stub(ctx) {
  await ctx.route('**/*', async route => {
    const u = new URL(route.request().url());
    if (u.origin === ORIGIN) {
      if (u.pathname.startsWith('/api/')) { const p = u.pathname.slice(4); let body = [];
        if (p === '/me') body = ME; else if (p === '/users') body = [ME]; else if (p === '/settings' || p === '/goals') body = {}; else if (p.startsWith('/properties')) body = PROPS;
        else if (p.startsWith('/houses')) return route.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"no"}' }); else if (p.startsWith('/portal/')) body = {};
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) }); }
      return route.continue();
    }
    if (u.origin === AI) { if (u.pathname === '/call') return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: FAKE_CALL });
      return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: '{}' }); }
    if (/(^|\.)(cdnjs\.cloudflare\.com|fonts\.googleapis\.com|fonts\.gstatic\.com|unpkg\.com|cdn\.jsdelivr\.net)$/.test(u.hostname)) return route.continue();
    if (/tile|openstreetmap|arcgis|carto/.test(u.hostname)) return route.fulfill({ status: 204, body: '' });
    return route.abort();
  });
}
async function run(kind) {
  const browser = await chromium.launch();
  const opts = kind === 'phone' ? Object.assign({}, devices['iPhone 13'], { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }) : { viewport: { width: 1440, height: 900 } };
  const ctx = await browser.newContext(opts); await stub(ctx);
  await ctx.addInitScript(() => { try { localStorage.setItem('doorboss.token', 'test-token'); localStorage.setItem('doorboss.a2hs.v1', JSON.stringify({ dismissed: Date.now() })); } catch (e) {} });
  const page = await ctx.newPage(); page.on('pageerror', e => { console.log('  [pageerror]', e.message); });
  const shot = n => page.screenshot({ path: SHOTS + '/' + n + '-' + kind + '.png' });
  await page.goto(APP);
  await page.waitForFunction(() => typeof A !== 'undefined' && A && A.me && A.props && A.props.length, null, { timeout: 30000 }); await page.waitForTimeout(800);
  for (const t of ['Not now', 'Got it', 'Skip', 'Close']) { const b = page.getByRole('button', { name: t }).first(); if (await b.isVisible().catch(() => false)) await b.click().catch(() => {}); }
  await page.evaluate(() => CW.open('p1')); await page.waitForSelector('#vcCard [data-vc="present"]');
  await page.evaluate(() => document.querySelector('#vcCard').scrollIntoView({ block: 'center' })); await page.waitForTimeout(300);
  await shot('01-doorboss-present-button');
  check(kind + ': "Present (one text)" button on the client screen', await page.isVisible('#vcCard [data-vc="present"]'));
  await page.waitForTimeout(1500); await page.evaluate(() => { try { closeModal(); } catch (e) {} });   // an unrelated DoorBoss help pop-up (GPS/permissions) can appear on its own timer
  await page.click('#vcCard [data-vc="present"]');
  await page.waitForSelector('#vcPresTxt', { timeout: 10000 }); await page.waitForTimeout(300);
  const cf = () => page.frames().find(f => f.url().startsWith(AI + '/call'));
  const init = await cf().evaluate(() => window.__init);
  check(kind + ': the call window is told present:true', !!(init && init.present === true), JSON.stringify(init && { present: init.present, client: init.client }));
  const txt = await page.$eval('#vcPresTxt', e => e.value);
  check(kind + ': room ready -> the prefilled text opens by itself', txt.includes(LINK) && /^Hi Maria, it's Chase with Elite Solar Recovery/.test(txt), txt);
  check(kind + ': it is addressed to the homeowner phone', /7205550111/.test(await page.textContent('#modalBox')));
  await shot('02-doorboss-one-text-ready');
  await page.click('#modalBox button.primary'); await page.waitForTimeout(300);
  check(kind + ': no OK-to-text on file -> asks first (nothing sent)', /No OK to text on file/.test(await page.textContent('#modalBox')));
  await shot('03-doorboss-text-consent-check');
  await page.click('#modalBox button:not(.primary)'); await page.waitForTimeout(200);
  // the call window's own "Text the link" button reopens it, and gets an ack
  await page.frameLocator('#vcFrame').locator('#tl').click(); await page.waitForTimeout(400);
  check(kind + ': "Text the link" in the call window reopens the text + is acknowledged', await page.isVisible('#vcPresTxt') && await cf().evaluate(() => window.__ack === 1));
  await shot('04-doorboss-text-again-from-call-window');
  // a link that is not the call service's own is ignored (no text screen)
  await page.click('#modalBox button:not(.primary)').catch(() => {}); await page.waitForTimeout(200);
  await cf().evaluate(() => window.parent.postMessage({ type: 'textlink', link: 'https://evil.example/x' }, new URLSearchParams(location.search).get('o')));
  await page.waitForTimeout(400); check(kind + ': a foreign link is ignored', !(await page.isVisible('#vcPresTxt')));
  await browser.close();
}
(async () => { for (const k of ['desktop', 'phone']) { try { await run(k); } catch (e) { console.log('ERROR', k, e.message); fails++; } } console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0); })();
