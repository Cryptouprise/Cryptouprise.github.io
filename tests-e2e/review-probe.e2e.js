/* Chief crew (review), 12/15: independent probe of the merged DoorBoss v95 (edge cases the crew suites skip). All backends stubbed. */
const { chromium, devices } = require('playwright'); const fs = require('fs');
const PORT = process.env.PORT || 8107, ORIGIN = 'http://127.0.0.1:' + PORT, APP = ORIGIN + '/doorboss/index.prod.html';
const AI = 'https://doorboss-ai.178-156-248-248.sslip.io'; const SHOTS = process.env.SHOTS || '/workspace/d2d/screenshots-review/review'; fs.mkdirSync(SHOTS, { recursive: true });
const now = new Date().toISOString();
const PROPS = [1, 2, 3].map(i => ({ id: 'p' + i, lat: 39.74 + i * 0.001, lng: -104.99 + i * 0.001, address: (100 + i) + ' Test St', city: 'Denver', state: 'CO', zip: '80202', owner_name: i === 3 ? '<img src=x onerror="window.__xss=1">Bad Name' : 'Maria Lopez', owner_phone: i === 2 ? '' : '(720) 555-01' + (10 + i), installer: 'SunGone Solar', installer_status: 'bankrupt', status: 'interested', created_at: now, updated_at: now }));
const LINK = AI + '/j/AbCdEfGhIjKl';
const XSS = '<img src=x onerror="window.__xss=1"><script>window.__xss=1</script>';
const CARD_TEXT = { token: 'tok-1', payload: { tool: 'draft_and_send_text', lead_id: 'p1', message: 'Hi Maria', to: '+17205550111' }, card: { kind: 'outward', channel: 'text', title: 'Send text' + XSS, to: 'Maria Lopez - 101 Test St' + XSS, recipient: '+17205550111', from: 'your CRM line', body: 'Hi Maria ' + XSS } };
const CARD_CB = { token: 'tok-2', payload: { tool: 'schedule_callback', lead_id: 'p1', when: '2026-12-16T17:00:00-08:00', note: 'bring checklist' }, card: { kind: 'internal', title: 'Callback Wed Dec 16, 5:00 PM', to: 'Maria Lopez - 101 Test St', body: 'bring checklist' } };
const FAKE_CALL = `<!doctype html><html><body style="margin:0;background:#0b141d;color:#fff;font:14px system-ui"><div style="margin:8px;height:300px;background:linear-gradient(135deg,#1f7a5a,#145a8a);display:grid;place-items:center;font-size:26px;font-weight:700">VIDEO (fake)</div><button id="end">End call</button>
<script>const P = window.parent, O = new URLSearchParams(location.search).get('o') || '*'; const post = m => P.postMessage(m, O); let ended = false;
addEventListener('message', e => { const m = e.data || {}; if (m.type === 'init') { window.__init = m; setTimeout(() => post({ type: 'state', status: 'live', room: m.rejoin || 'db-0123456789', exp: Math.floor(Date.now() / 1000) + 3600, remote: true, link: ${JSON.stringify(LINK)}, lines: [], sugs: [] }), 300); } if (m.type === 'end') ended = true; });
addEventListener('pagehide', () => post({ type: 'ended', by: ended ? 'end' : 'closed' })); post({ type: 'ready' });</script></body></html>`;
let fails = 0, notes = []; const check = (n, ok, d) => { console.log((ok ? 'PASS ' : 'FAIL ') + n + (d ? '  (' + d + ')' : '')); if (!ok) { fails++; notes.push(n + (d ? ' (' + d + ')' : '')); } };
const info = (n, d) => console.log('INFO ' + n + ': ' + d);
const tappable = (page, sel) => page.evaluate(sel => { const el = document.querySelector(sel); if (!el) return 'missing'; const r = el.getBoundingClientRect(); if (!r.width || !r.height) return 'hidden'; const x = r.left + r.width / 2, y = r.top + r.height / 2; if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return 'offscreen'; const top = document.elementFromPoint(x, y); return top && (top === el || el.contains(top)) ? 'ok' : 'covered by ' + (top ? (top.id || top.className || top.tagName) : 'nothing'); }, sel);
async function run(kind, role) {
  const ME = { id: 'u9', name: 'Chase Fowler', role, color: '#2b7fff', team_id: 't1', email: 'rep@example.test', company_id: 'c1' };
  const browser = await chromium.launch();
  const opts = kind === 'phone' ? Object.assign({}, devices['iPhone 13'], { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }) : { viewport: { width: 1440, height: 900 } };
  const ctx = await browser.newContext(opts); const seen = { ask: [], confirm: [], propose: [], blocked: [], sms: [] }; let confirmN = 0;
  await ctx.route('**/*', async route => {
    const req = route.request(); let u; try { u = new URL(req.url()); } catch (e) { return route.abort(); }
    const json = (b, s) => route.fulfill({ status: s || 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(b) });
    if (u.origin === ORIGIN) { if (!u.pathname.startsWith('/api/')) return route.continue(); const p = u.pathname.slice(4);
      if (p === '/me') return json(ME); if (p === '/users') return json([ME, { id: 'u2', name: 'Other Rep', role: 'rep', team_id: 't1', company_id: 'c1' }]); if (p === '/settings' || p === '/goals') return json({});
      if (p.startsWith('/properties')) return json(PROPS); if (p.startsWith('/houses')) return json({ error: 'no' }, 404); if (p.startsWith('/portal/')) return json({});
      return json(req.method() === 'GET' ? [] : {}); }
    if (u.origin === AI) { if (req.method() === 'OPTIONS') return json({});
      if (u.pathname === '/call') return route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: FAKE_CALL });
      if (/^\/deck\/.*\.jpg$/.test(u.pathname)) return route.continue();
      let b = {}; try { b = req.postDataJSON() || {}; } catch (e) {}
      if (u.pathname === '/ask') { seen.ask.push(b); return json({ answer: 'Check these. ' + XSS, scope: 'x', actions: [CARD_TEXT, CARD_CB], actions_mode: 'live' }); }
      if (u.pathname === '/ask/confirm') { seen.confirm.push(b); confirmN++; if (b.token === 'tok-1') return confirmN === 1 ? json({ error: 'the CRM refused it (502)' }, 502) : json({ error: 'that approval was already used. If it did not go through, ask again for a fresh card' }, 409); return json({ ok: true, dry_run: false, done: 'Callback: done.', open_url: 'javascript:window.__xss=2' }); }
      if (u.pathname === '/ask/propose') { seen.propose.push(b); return json(CARD_CB); }
      if (u.pathname === '/perf/feed') return json({ events: [] });
      return json({}); }
    if (/(^|\.)(cdnjs\.cloudflare\.com|fonts\.googleapis\.com|fonts\.gstatic\.com|unpkg\.com|cdn\.jsdelivr\.net)$/.test(u.hostname)) return route.continue();
    if (/tile|openstreetmap|arcgis|carto/.test(u.hostname)) return route.fulfill({ status: 204, body: '' });
    seen.blocked.push(u.origin + u.pathname); return route.abort();
  });
  await ctx.addInitScript(() => { try { localStorage.setItem('doorboss.token', 'test-token'); localStorage.setItem('doorboss.gps.consent', '1'); localStorage.setItem('doorboss.a2hs.v1', JSON.stringify({ dismissed: Date.now() })); } catch (e) {} });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => { errs.push(e.message); console.log('  [pageerror]', e.message, String(e.stack || '').split('\n').slice(1, 4).join(' <- ')); });
  page.on('console', m => { if (m.type() === 'error' && !/net::ERR|Failed to load resource/.test(m.text())) console.log('  [console.error]', m.text().slice(0, 200)); });
  const T = kind + '/' + role; let n = 0; const shot = name => page.screenshot({ path: SHOTS + '/' + T.replace('/', '-') + '-' + String(++n).padStart(2, '0') + '-' + name + '.png' });
  const closeModals = () => page.evaluate(() => { try { if (!document.getElementById('modal').hidden) closeModal(); } catch (e) {} });
  const tap = async sel => { const l = page.locator(sel).first(); await l.scrollIntoViewIfNeeded().catch(() => {}); if (kind === 'phone') await l.tap({ timeout: 5000 }); else await l.click({ timeout: 5000 }); };
  const calling = () => page.evaluate(() => !!(document.getElementById('vcFrame') && CW.video.state.win)).catch(() => false);
  await page.goto(ORIGIN + '/tests-e2e/blank.html').catch(() => {}); await page.goto(APP);
  await page.waitForFunction(() => typeof A !== 'undefined' && A && A.me && A.props && A.props.length, null, { timeout: 30000 }); await page.waitForTimeout(1500); await closeModals();

  // XSS: a homeowner name with markup on the door card
  await page.evaluate(() => openSheet('p3')); await page.waitForTimeout(700); await closeModals(); await shot('door-card-hostile-name');
  await tap('.ask-house'); await page.waitForTimeout(300);
  check(T + ': hostile owner name is not run as code (door card + assistant pill)', await page.evaluate(() => !window.__xss));
  await tap('#askClose'); await page.evaluate(() => closeSheet()); await page.waitForTimeout(400);

  // Real taps: door card -> call button -> client screen -> Present (no phone on file: p2)
  await page.evaluate(() => openSheet('p2')); await page.waitForSelector('#sheet #shCall', { timeout: 5000 }).catch(() => {}); await closeModals();
  const hasCall = !!(await page.$('#sheet #shCall')); check(T + ': door card has the call-screen button', hasCall);
  if (hasCall) await tap('#sheet #shCall'); else await page.evaluate(() => CW.open('p2'));
  await page.waitForSelector('#vcCard [data-vc="present"]', { timeout: 8000 }); await page.waitForTimeout(800); await closeModals();
  await tap('#vcCard [data-vc="present"]'); await page.waitForSelector('#vcPresTxt', { timeout: 8000 }); await page.waitForTimeout(300); await shot('present-no-phone');
  check(T + ': no phone on file -> dialog says so and offers Close', /no phone on file/.test(await page.textContent('#modalBox')) && /Close/.test(await page.textContent('#modalBox button.primary')));
  await tap('#modalBox button.primary'); await page.waitForTimeout(300);
  // End from the dock with confirm, then start again on p1 (has a phone)
  await tap('#vcDock [data-vd="end"]'); await page.waitForTimeout(300); await tap('#modalBox button.primary'); await page.waitForTimeout(1300);
  check(T + ': first call ended cleanly', !(await page.$('#vcDock')));
  await page.evaluate(() => CW.close()); await page.waitForTimeout(400);
  await page.evaluate(() => openSheet('p1')); await page.waitForSelector('#sheet #shCall'); await closeModals(); await tap('#sheet #shCall');
  await page.waitForSelector('#vcCard [data-vc="present"]', { timeout: 8000 }); await page.waitForTimeout(800); await closeModals();
  await tap('#vcCard [data-vc="present"]'); await page.waitForSelector('#vcPresTxt', { timeout: 8000 }); await page.waitForTimeout(300);
  // Open in Messages with no OK-to-text on file -> the OK check must show, above the dock
  await tap('#modalBox button.primary'); await page.waitForTimeout(400); await shot('present-ok-to-text-check');
  const okTxt = await page.textContent('#modalBox'); check(T + ': Open in Messages asks for OK to text first', /No OK to text/.test(okTxt), okTxt.slice(0, 60));
  const okTap = await tappable(page, '#modalBox button.primary'); check(T + ': the OK-to-text box is tappable above the docked call', okTap === 'ok', okTap);
  await closeModals(); await page.waitForTimeout(300);
  check(T + ': call running after the text dialog', await calling());
  // close the client screen with its own button, open a house card DURING the call, then End with the card open
  await tap('[data-cw="discard"]').catch(() => {}); await page.waitForTimeout(500); await closeModals();
  await page.evaluate(() => { try { if (CW.api.state()) CW.close(); } catch (e) {} }); await page.waitForTimeout(500);
  check(T + ': call survives closing the client screen', await calling()); await shot('map-during-call');
  for (const s of ['.tab[data-view="follow"]', '.tab[data-view="me"]', '#tabAsk']) { const t = await tappable(page, s); check(T + ': tab reachable during call: ' + s, t === 'ok', t); }
  await tap('.tab[data-view="me"]'); await page.waitForTimeout(500); await shot('me-during-call'); await tap('.tab[data-view="map"]'); await page.waitForTimeout(300);
  await page.evaluate(() => openSheet('p1')); await page.waitForSelector('.ask-house'); await page.waitForTimeout(500); await closeModals();
  const sc = await tappable(page, '#sheet #sheetClose'); check(T + ': house card Close reachable during call', sc === 'ok', sc); await shot('door-card-during-call');
  // assistant: confirm fails, retry
  await tap('.ask-house'); await page.waitForTimeout(300); await page.fill('#askIn', 'text them and set a callback'); await tap('#askGo');
  await page.locator('.ask-card').nth(1).waitFor({ timeout: 5000 }); await page.waitForTimeout(300);
  check(T + ': hostile markup in the answer / card is plain text', await page.evaluate(() => !window.__xss && !document.querySelector('#askLog img, #askLog script')));
  const c1 = page.locator('.ask-card').nth(0), c2 = page.locator('.ask-card').nth(1);
  check(T + ': live mode -> no practice notice', !/Practice mode/.test(await c1.textContent()));
  await c1.locator('button.ok').tap ? 0 : 0; await c1.locator('button.ok').click(); await page.waitForTimeout(500);
  info(T + ' card after a failed Approve', (await c1.locator('.res').textContent()) + ' | button: ' + (await c1.locator('button.ok').textContent()));
  await c1.locator('button.ok').click(); await page.waitForTimeout(500);
  check(T + ': a used approval closes the card (no endless Try again)', /already used/.test(await c1.locator('.res').textContent()) && (await c1.locator('button').count()) === 0, await c1.locator('.res').textContent());
  await c1.scrollIntoViewIfNeeded(); await shot('assistant-approve-failed-then-retry');
  // Edit on the callback card: the time shown must be Vegas wall time
  await c2.locator('button.ed').click(); await page.waitForTimeout(200);
  const whenV = await c2.locator('input[data-k="when"]').inputValue(); check(T + ': Edit shows the callback in Vegas time', whenV === '2026-12-16 17:00', whenV);
  await c2.scrollIntoViewIfNeeded(); await shot('assistant-edit-callback');
  await c2.locator('input[data-k="when"]').fill('2026-12-17 18:30'); await c2.locator('button', { hasText: 'Update card' }).click(); await page.waitForTimeout(500);
  const pr = seen.propose[0] || {}; check(T + ': Edit -> /ask/propose with tool, lead and the new time', pr.tool === 'schedule_callback' && pr.args && pr.args.lead_id === 'p1' && pr.args.when === '2026-12-17 18:30', JSON.stringify(pr));
  const c3 = page.locator('.ask-card[data-tool="schedule_callback"]').last(); await c3.locator('button.ok').click(); await page.waitForTimeout(500);
  const pop = ctx.waitForEvent('page', { timeout: 1500 }).catch(() => null);
  const ob = c3.locator('button', { hasText: 'Open in GoHighLevel' }); if (await ob.count()) await ob.click(); const np = await pop; await page.waitForTimeout(300);
  check(T + ': a non-https open_url from the service is never opened', !np && await page.evaluate(() => window.__xss !== 2), np ? 'popup ' + np.url() : (await ob.count()) ? 'button shown' : 'no button');
  if (np) await np.close().catch(() => {});
  const ac = await tappable(page, '#askClose'); check(T + ': assistant Close reachable during call', ac === 'ok', ac);
  await tap('#askClose'); await page.waitForTimeout(300);
  // End with the house card still open -> afterwards Back must behave: close the card, never leave a dead history entry
  check(T + ': call still running', await calling());
  await page.evaluate(() => { const d = document.querySelector('#vcDock [data-vd="restore"]'); if (d && d.offsetParent) d.click(); }); await page.waitForTimeout(300);
  await tap('#vcDock [data-vd="end"]'); await page.waitForTimeout(300); await tap('#modalBox button.primary'); await page.waitForTimeout(1300);
  check(T + ': ended with the house card open', !(await page.$('#vcDock')) && await page.evaluate(() => !!A.sheetProp));
  const h0 = await page.evaluate(() => history.length);
  await page.goBack({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(600);
  const afterB1 = await page.evaluate(() => ({ sheet: !!A.sheetProp, st: JSON.stringify(history.state) })).catch(() => ({ left: true }));
  check(T + ': after End, first Back closes the house card and leaves no dead call entry', afterB1.sheet === false && !/vc/.test(afterB1.st || ''), JSON.stringify(afterB1));
  await page.goBack({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(600);
  const url2 = page.url(); info(T + ' second Back after End lands on', url2.replace(ORIGIN, '') + ' state=' + await page.evaluate(() => JSON.stringify(history.state)).catch(() => '?'));
  check(T + ': no page errors', errs.length === 0, errs.join(' | '));
  if (seen.blocked.length) info(T + ' blocked outside requests', [...new Set(seen.blocked)].join(', '));
  await browser.close();
}
(async () => { for (const [k, r] of [['phone', 'rep'], ['desktop', 'manager']]) { console.log('== ' + k + ' ' + r); try { await run(k, r); } catch (e) { console.log('FAIL ' + k + ' crashed: ' + e.message.split('\n')[0]); fails++; } } console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0); })();
