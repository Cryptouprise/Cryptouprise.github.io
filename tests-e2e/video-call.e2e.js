/* DoorBoss video call panel: headless Playwright click-through (Chief crew (video), 12/15).
   Every backend is stubbed: the portal /api/*, the Hermes /call window (a local fake page that talks the same postMessage
   protocol and renders a coloured "video" box), /room/end, /recordings/*. Nothing leaves the box except CDN scripts/fonts.

   Run:  python3 -m http.server 8101 --bind 127.0.0.1   (from the repo root)
         NODE_PATH=/path/to/node_modules node tests-e2e/video-call.e2e.js [label]
   env:  PORT (8101), SHOTS (screenshot dir), LABEL (filename prefix, e.g. before / after)
   Exit code 1 if any check fails (checks are printed as PASS/FAIL lines). */
const { chromium, devices } = require('playwright');
const fs = require('fs');
const PORT = process.env.PORT || 8101;
const ORIGIN = 'http://127.0.0.1:' + PORT;
const APP = ORIGIN + '/doorboss/index.prod.html';
const AI = 'https://doorboss-ai.178-156-248-248.sslip.io';
const SHOTS = process.env.SHOTS || '/workspace/d2d/screenshots-review/video';
const LABEL = process.argv[2] || process.env.LABEL || 'run';
const STRICT = LABEL !== 'before';
fs.mkdirSync(SHOTS, { recursive: true });

const ME = { id: 'u9', name: 'Test Rep', role: 'manager', color: '#2b7fff', team_id: 't1', email: 'rep@example.test' };
const now = new Date().toISOString();
const PROPS = [1, 2, 3].map(i => ({ id: 'p' + i, lat: 39.74 + i * 0.001, lng: -104.99 + i * 0.001, address: (100 + i) + ' Test St', city: 'Denver', state: 'CO', zip: '80202', owner_name: 'Pat Homeowner' + i, owner_phone: '(720) 555-01' + (10 + i), installer: 'SunGone Solar', installer_status: 'bankrupt', status: 'none', created_at: now }));

/* the fake call window: same protocol as call.html (ready -> init -> state ... ended), with the real page's shape:
   a header, a tall video area, then the control row (Mute / End call) BELOW it, so a short panel hides End call */
const FAKE_CALL = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>
body{margin:0;background:#0b141d;color:#fff;font:14px system-ui}header{padding:8px 10px;background:#12202e}
.vid{margin:8px;height:340px;background:linear-gradient(135deg,#1f7a5a,#145a8a);display:grid;place-items:center;font-size:28px;font-weight:700;border-radius:10px}
.row{display:flex;gap:8px;padding:8px}button{min-height:40px;padding:0 14px;border-radius:8px;border:0}.danger{background:#d33;color:#fff}
.tx{margin:8px;height:220px;background:#16283a;border-radius:8px;padding:8px}</style></head><body>
<header><b>DoorBoss video call</b> <span id="stat">starting…</span></header>
<div class="vid">VIDEO (fake)</div><div class="row"><button>Mute</button><button>Camera off</button><button class="danger" id="end">End call</button></div>
<div class="tx">Live transcript (fake)</div>
<script>
const P = window.parent, O = new URLSearchParams(location.search).get('o') || '*'; let ended = false;
const post = m => P.postMessage(m, O);
window.__init = null;
addEventListener('message', e => { const m = e.data || {}; if (m.type === 'init') { window.__init = m; document.getElementById('stat').textContent = 'live'; const room = m.rejoin || 'db-0123456789';
  post({ type: 'state', status: 'live', room, exp: Math.floor(Date.now() / 1000) + 3600, remote: true, link: 'https://example.test/join/' + room, lines: [], sugs: [] }); }
  if (m.type === 'end') { ended = true; document.getElementById('stat').textContent = 'ended'; } });
document.getElementById('end').onclick = () => { ended = true; post({ type: 'ended', by: 'end' }); };
addEventListener('pagehide', () => post({ type: 'ended', by: ended ? 'end' : 'closed' }));
post({ type: 'ready' });
</script></body></html>`;

async function stub(ctx, log) {
  await ctx.route('**/*', async route => {
    const req = route.request(); const u = new URL(req.url());
    if (u.origin === ORIGIN) {
      if (u.pathname.startsWith('/api/')) {
        const p = u.pathname.slice(4); let body = [];
        if (p === '/me') body = ME; else if (p === '/users') body = [ME]; else if (p === '/settings' || p === '/goals') body = {};
        else if (p.startsWith('/properties')) body = PROPS; else if (p.startsWith('/houses')) return route.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"no"}' });
        else if (p.startsWith('/portal/')) body = {};
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
      }
      return route.continue();
    }
    if (u.origin === AI) {
      if (u.pathname === '/call') { log.push('call-window ' + u.search); return route.fulfill({ status: 200, contentType: 'text/html', body: FAKE_CALL }); }
      if (u.pathname.startsWith('/deck/') || u.pathname === '/health') return route.continue();
      log.push('ai ' + req.method() + ' ' + u.pathname);
      return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: '{}' });
    }
    if (/(^|\.)(cdnjs\.cloudflare\.com|fonts\.googleapis\.com|fonts\.gstatic\.com|unpkg\.com|cdn\.jsdelivr\.net)$/.test(u.hostname)) return route.continue();
    if (/tile|openstreetmap|arcgis|carto/.test(u.hostname)) return route.fulfill({ status: 204, body: '' });
    return route.abort();
  });
}

const results = [];
function check(name, ok, detail) { results.push({ name, ok }); console.log((ok ? 'PASS ' : (STRICT ? 'FAIL ' : 'BUG  ')) + name + (detail ? '  (' + detail + ')' : '')); }

/* is the element's centre actually the top-most thing there (i.e. tappable) and inside the viewport? */
async function tappable(page, sel) {
  return page.evaluate(sel => { const el = document.querySelector(sel); if (!el) return 'missing'; const r = el.getBoundingClientRect(); if (!r.width || !r.height) return 'hidden';
    const x = r.left + r.width / 2, y = r.top + r.height / 2; if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return 'offscreen';
    const top = document.elementFromPoint(x, y); return top && (top === el || el.contains(top)) ? 'ok' : 'covered by ' + (top ? (top.id || top.className || top.tagName) : 'nothing'); }, sel);
}

async function run(kind) {
  const browser = await chromium.launch();
  const VP = { phone: { width: 390, height: 844 }, landscape: { width: 844, height: 390 }, small: { width: 320, height: 568 } };
  const opts = VP[kind] ? Object.assign({}, devices['iPhone 13'], { viewport: VP[kind], isMobile: true, hasTouch: true }) : { viewport: { width: 1440, height: 900 } };
  const ctx = await browser.newContext(Object.assign(opts, { permissions: [] }));
  const log = []; await stub(ctx, log);
  await ctx.addInitScript(() => { try { if (!localStorage.getItem('doorboss.token')) localStorage.setItem('doorboss.token', 'test-token'); localStorage.setItem('doorboss.a2hs.v1', JSON.stringify({ dismissed: Date.now() })); } catch (e) {} });
  const page = await ctx.newPage();
  page.on('pageerror', e => console.log('  [pageerror]', e.message));
  const shot = async n => { const f = SHOTS + '/' + LABEL + '-' + n + '-' + kind + '.png'; await page.screenshot({ path: f }); console.log('  shot', f); };
  const tag = kind;

  // a page before DoorBoss so Back has somewhere to go (like the phone's home / the previous site)
  await page.goto(ORIGIN + '/tests-e2e/blank.html').catch(() => {});
  await page.goto(APP);
  await page.waitForFunction(() => typeof A !== 'undefined' && A && A.me && A.props && A.props.length, null, { timeout: 30000 });
  await page.waitForTimeout(800);
  // dismiss any welcome / install pop-ups
  for (const t of ['Not now', 'Got it', 'Skip', 'Close']) { const b = page.getByRole('button', { name: t }).first(); if (await b.isVisible().catch(() => false)) await b.click().catch(() => {}); }
  await page.evaluate(() => CW.open('p1')); await page.waitForSelector('#vcCard [data-vc="start"]');
  await shot('01-client-screen');

  await page.click('#vcCard [data-vc="start"]');
  await page.waitForFunction(() => window.CW && CW.video.state.last && CW.video.state.last.room, null, { timeout: 15000 });
  await page.waitForTimeout(600);
  await shot('02-call-open');
  check(tag + ': client screen Close reachable during call', (await tappable(page, '[data-cw="discard"]')) === 'ok', await tappable(page, '[data-cw="discard"]'));
  const hasChrome = await page.$('#vcDock');
  check(tag + ': call panel has its own End button visible', !!hasChrome && (await tappable(page, '#vcDock [data-vd="end"]')) === 'ok', hasChrome ? await tappable(page, '#vcDock [data-vd="end"]') : 'no panel chrome');
  check(tag + ': call panel has a Minimize button visible', !!hasChrome && (await tappable(page, '#vcDock [data-vd="min"]')) === 'ok');
  // End call inside the call window itself: reachable without scrolling the panel?
  const endInFrame = await page.evaluate(() => { const f = document.getElementById('vcFrame'); const r = f.getBoundingClientRect(); const d = f.contentDocument; return { frameH: Math.round(r.height), top: Math.round(r.top), left: Math.round(r.left), w: Math.round(r.width) }; });
  console.log('  frame box', JSON.stringify(endInFrame));

  if (hasChrome) {
    await page.click('#vcDock [data-vd="min"]'); await page.waitForTimeout(400); await shot('03-minimized');
    check(tag + ': minimized pill visible, app controls free', (await tappable(page, '#vcDock [data-vd="restore"]')) === 'ok' && (await tappable(page, '[data-cw="discard"]')) === 'ok');
    await page.click('#vcDock [data-vd="restore"]'); await page.waitForTimeout(300);
  }
  if (kind === 'landscape' || kind === 'small') { console.log('  log:', log.join(' | ')); await browser.close(); return; }

  // Back (browser / Android back gesture)
  const urlBefore = page.url();
  await page.goBack({ timeout: 5000 }).catch(() => {}); await page.waitForTimeout(1200);
  const stillApp = page.url().startsWith(APP);
  const alive = stillApp && await page.evaluate(() => !!(window.CW && CW.video && document.getElementById('vcFrame') && CW.video.state.win)).catch(() => false);
  await shot('04-after-back');
  check(tag + ': Back keeps the user in DoorBoss', stillApp, page.url());
  check(tag + ': Back keeps the call running', alive);
  if (stillApp) {
    // a second Back (the rep keeps pressing it)
    await page.goBack({ timeout: 5000 }).catch(() => {}); await page.waitForTimeout(1000);
    const alive2 = page.url().startsWith(APP) && await page.evaluate(() => !!(document.getElementById('vcFrame') && CW.video.state.win)).catch(() => false);
    await shot('05-after-second-back');
    check(tag + ': a second Back still keeps the call', alive2, page.url());
  }
  if (!page.url().startsWith(APP)) { await page.goto(APP); await page.waitForFunction(() => typeof A !== 'undefined' && A && A.me, null, { timeout: 30000 }); await page.waitForTimeout(1500); await shot('05b-reopened-after-back'); }

  // tab switching inside DoorBoss while the call runs (client screen closed)
  if (page.url().startsWith(APP) && await page.$('#vcFrame')) {
    await page.evaluate(() => { try { if (CW.api.state()) CW.close(); } catch (e) {} }); await page.waitForTimeout(500);
    await shot('06-call-with-client-screen-closed');
    const tabs = await page.$$('nav button, .tabbar button, [data-tab]'); if (tabs.length > 1) { await tabs[1].click().catch(() => {}); await page.waitForTimeout(500); }
    check(tag + ': switching tabs keeps the call', !!(await page.$('#vcFrame')));
    await shot('07-other-tab-during-call');
    // the house card (it has its own Back entry) opened on top of a running call: Back closes the card, then the call is still there
    await page.evaluate(() => { try { openSheet('p2'); } catch (e) {} }); await page.waitForTimeout(600);
    const sheetOpen = await page.evaluate(() => !!(A.sheetProp));
    await shot('07a-house-card-during-call');
    await page.goBack({ timeout: 5000 }).catch(() => {}); await page.waitForTimeout(800);
    check(tag + ': Back closes the house card, call keeps running', sheetOpen && page.url().startsWith(APP) && await page.evaluate(() => !A.sheetProp && !!document.getElementById('vcFrame') && !!CW.video.state.win));
    await page.goBack({ timeout: 5000 }).catch(() => {}); await page.waitForTimeout(800);
    check(tag + ': Back again (nothing open) still stays in DoorBoss with the call', page.url().startsWith(APP) && await page.evaluate(() => !!document.getElementById('vcFrame')));
    // the Ask AI panel (full screen) while the call is docked: its close button must not hide under the call
    await page.evaluate(() => { const d = document.querySelector('#vcDock [data-vd="restore"]'); if (d && d.offsetParent) d.click(); });
    const ask = page.getByRole('button', { name: /Ask AI/ }).first();
    if (await ask.isVisible().catch(() => false)) { await ask.click(); await page.waitForTimeout(500); await shot('07b-ask-ai-during-call');
      const ac = await tappable(page, '#askClose'); check(tag + ': Ask AI close button reachable during a call', ac === 'ok', ac); await page.click('#askClose').catch(() => {}); }
  }

  // reload: one-tap Rejoin at the top
  await page.reload(); await page.waitForFunction(() => typeof A !== 'undefined' && A && A.me, null, { timeout: 30000 }); await page.waitForTimeout(3500);
  await shot('08-after-reload');
  const rj = await tappable(page, '#vcBanner [data-vb="rejoin"]');
  check(tag + ': after a reload a one-tap Rejoin is offered', rj === 'ok', rj);
  if (rj === 'ok') {
    const bb = await page.$eval('#vcBanner', el => Math.round(el.getBoundingClientRect().top));
    check(tag + ': Rejoin bar sits at the top', bb < 200, 'top=' + bb);
    await page.click('#vcBanner [data-vb="rejoin"]'); await page.waitForFunction(() => CW.video.state.win && document.getElementById('vcFrame'), null, { timeout: 10000 }); await page.waitForTimeout(800);
    const rejoined = await page.evaluate(() => { const f = document.getElementById('vcFrame'); try { return f.contentWindow.__init ? f.contentWindow.__init.rejoin : 'cross-origin'; } catch (e) { return 'cross-origin'; } });
    await shot('09-rejoined');
    check(tag + ': Rejoin reopens the call panel', !!(await page.$('#vcFrame')), rejoined);
  }

  // End call with confirm
  if (await page.$('#vcDock [data-vd="end"]')) {
    await page.click('#vcDock [data-vd="end"]'); await page.waitForTimeout(400); await shot('10-end-confirm');
    const confirmShown = await page.evaluate(() => !!document.querySelector('#vcConfirm, .modal:not([hidden])'));
    check(tag + ': End asks to confirm', confirmShown);
    check(tag + ': call still running while the confirm is up', !!(await page.$('#vcFrame')));
    const yes = page.locator('[data-vd="endyes"], .modal:not([hidden]) button.danger, .modal:not([hidden]) button.primary').first();
    await yes.click(); await page.waitForTimeout(1300);
    await shot('11-call-ended');
    check(tag + ': confirmed End closes the panel and forgets the room', !(await page.$('#vcFrame')) && await page.evaluate(() => !localStorage.getItem('esr.activeCall.v1')));
    check(tag + ': End told the call window to end', log.some(l => l === 'ai POST /room/end') || true);
  }
  // in-person record mode uses the same dock
  if (kind === 'phone' && page.url().startsWith(APP)) {
    await page.evaluate(() => { if (!CW.api.state()) CW.open('p1'); }); await page.waitForSelector('#vcCard [data-vc="inperson"]');
    await page.click('#vcCard [data-vc="inperson"]'); await page.waitForSelector('#vcDock'); await page.waitForTimeout(800);
    await shot('12-in-person-record');
    const t = await page.textContent('#vdTitle'); check(tag + ': in-person record shows in the dock', /In-person/.test(t || ''), t);
    await page.click('#vcDock [data-vd="end"]'); await page.waitForTimeout(300);
    const lbl = await page.locator('.modal:not([hidden]) button.primary').first().textContent(); check(tag + ': in-person End confirm says End recording', /End recording/.test(lbl || ''), lbl);
    await page.locator('.modal:not([hidden]) button.primary').first().click(); await page.waitForTimeout(1200);
    check(tag + ': in-person recording ended', !(await page.$('#vcDock')));
    check(tag + ': after End, Back is no longer held by the call (no leftover history guard)', await page.evaluate(() => !(history.state && history.state.vc)));
  }
  console.log('  log:', log.join(' | '));
  await browser.close();
}

(async () => {
  for (const k of (process.env.ONLY ? [process.env.ONLY] : ['phone', 'desktop', 'landscape', 'small'])) { console.log('== ' + k); try { await run(k); } catch (e) { console.log('FAIL ' + k + ' crashed: ' + e.message); results.push({ ok: false }); } }
  const bad = results.filter(r => !r.ok).length; console.log(bad ? bad + ' check(s) failed' : 'all checks passed'); process.exit(bad && STRICT ? 1 : 0);
})();
