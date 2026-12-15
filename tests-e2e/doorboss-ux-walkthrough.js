/* DoorBoss UX walkthrough (Chief crew (ux), 12/15).
   Clicks through every main screen with ALL backend traffic stubbed and saves screenshots.
   Nothing leaves the box: /api/* and the AI service are faked, map tiles are drawn locally, every other host is aborted
   except the CDN that serves Leaflet and the Google Fonts CSS/fonts.

   Run (from the repo root, static server on 127.0.0.1:8103):
     python3 -m http.server 8103 --bind 127.0.0.1 &
     NODE_PATH=/path/to/node_modules node tests-e2e/doorboss-ux-walkthrough.js <outDir> <prefix>
   e.g.  NODE_PATH=/workspace/d2d/tools-ux/node_modules node tests-e2e/doorboss-ux-walkthrough.js /tmp/shots after
*/
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 8103;
const ORIGIN = `http://127.0.0.1:${PORT}`;
const APP = `${ORIGIN}/doorboss/index.prod.html`;
const OUT = process.argv[2] || '/tmp/doorboss-shots';
const PREFIX = process.argv[3] || 'shot';
fs.mkdirSync(OUT, { recursive: true });
const CENTER = { latitude: 39.6955, longitude: -104.8262 };
const ALLOW = /^(https:\/\/cdnjs\.cloudflare\.com|https:\/\/fonts\.googleapis\.com|https:\/\/fonts\.gstatic\.com)\//;
const TILE = /arcgisonline\.com|tile\.openstreetmap\.org|api\.mapbox\.com/;
const tileSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#e9edf0"/><path d="M0 64H256M0 192H256M96 0V256" stroke="#fff" stroke-width="10"/><path d="M0 128H256" stroke="#f6d58a" stroke-width="12"/></svg>`;

const report = [];
const log = (...a) => { console.log(...a); report.push(a.join(' ')); };

const isoize = o => { const r = Object.assign({}, o); for (const k of Object.keys(r)) if (/_at$|^at$/.test(k) && typeof r[k] === 'number') r[k] = new Date(r[k]).toISOString(); return r; };

async function getSeed(browser) {
  const ctx = await browser.newContext();
  await ctx.route('**/*', r => { const u = r.request().url(); if (u.startsWith(ORIGIN + '/api/')) return r.fulfill({ status: 503, body: '{}' }); if (u.startsWith(ORIGIN) || ALLOW.test(u)) return r.continue(); return r.abort(); });
  const page = await ctx.newPage();
  await page.goto(APP);
  await page.waitForSelector('.authwall', { timeout: 30000 });
  const seed = await page.evaluate(() => seedDemo());
  await ctx.close();
  return seed;
}

function makeApi(seed, meId, opts = {}) {
  const users = seed.users;
  const me = Object.assign({}, users.find(u => u.id === meId), { ghl_user_id: 'ghl_demo' });
  return (method, p) => {
    const u = new URL(p, ORIGIN); const pth = u.pathname.replace(/^\/api/, '');
    if (method !== 'GET') return { ok: true, id: 'x' + Date.now() };
    if (pth === '/me') return me;
    if (pth === '/users') return users;
    if (pth === '/settings') return seed.settings || {};
    if (pth === '/goals') return seed.goals;
    if (pth === '/territories') return seed.territories.map(isoize);
    if (pth === '/properties') return opts.empty ? [] : seed.properties.map(isoize);
    if (pth === '/knocks') return opts.empty ? [] : seed.knocks.filter(k => meId === 'u1' || k.user_id === meId).map(isoize);
    if (pth === '/appointments') return opts.empty ? [] : seed.appointments.filter(a => meId === 'u1' || a.user_id === meId).map(isoize);
    if (pth === '/positions') return Object.values(seed.positions).map(isoize);
    if (pth === '/messages' || pth === '/keys' || pth === '/webhooks/outbound') return [];
    if (pth === '/me/ai') return { provider: 'company', key: '' };
    return null; // 404
  };
}

function aiStub(p, seed, meId) {
  const reps = seed.users.filter(u => u.role === 'rep');
  if (p === '/perf/board') return { metric: 'doors', window: 'today', total: reps.length, rows: reps.map((u, i) => ({ id: u.id, name: u.name, color: u.color, rank: i + 1, n: 42 - i * 9, me: u.id === meId })) };
  if (p === '/perf/competitions' || p === '/perf/compete') return { competitions: [{ id: 'c1', name: 'December door blitz', kind: 'race', metric: 'doors', active: true, end: '2026-12-31', prize: '$250', my_rank: 2, standings: reps.map((u, i) => ({ id: u.id, name: u.name, rank: i + 1, n: 310 - i * 40 })) }] };
  if (p === '/perf/feed') return { events: [{ kind: 'appointment', text: 'Marcus R. set an appointment on E Iliff Ave', t: '2026-12-15T11:02:00' }, { kind: 'signed', text: 'Dani O. signed a homeowner', t: '2026-12-15T10:15:00' }, { kind: 'shout', text: 'Chase: great Saturday team!', t: '2026-12-14T18:00:00' }] };
  if (p === '/perf/pace') return { day: 'Tue', hours_left: 5, pace: { doors: { done: 23, goal: 60, status: 'behind', need_per_hour: 7.4 }, contacts: { done: 9, goal: 20, status: 'on pace' }, appts: { done: 1, goal: 2, status: 'on pace' } } };
  if (p === '/perf/risk') return { checked: 4, at_risk: [{ name: 'Tay M.', flags: ['dark 48 h'], this_week: 12, usual_week: 140 }] };
  if (p === '/perf/badges') return { badges: [] };
  return { ok: true };
}

async function newCtx(browser, kind, seed, meId, opts = {}) {
  const base = kind === 'phone' ? { ...devices['iPhone 13'], viewport: { width: opts.width || 390, height: 844 }, isMobile: true, hasTouch: true }
                                : { viewport: { width: 1440, height: 900 } };
  const ctx = await browser.newContext({ ...base, geolocation: CENTER, permissions: ['geolocation'], colorScheme: opts.dark ? 'dark' : 'light' });
  await ctx.addInitScript(() => {
    try { localStorage.setItem('doorboss.token', 'test-token'); localStorage.setItem('doorboss.gps.consent', '1'); localStorage.setItem('doorboss.install.snooze.v1', String(Date.now() + 9e9)); } catch (e) {}
    window.DOORBOSS_DIAG_DELAY_MS = 9e9;
  });
  await ctx.addInitScript(o => { window.DOORBOSS_AI_BASE = o; }, ORIGIN + '/__ai');
  const api = makeApi(seed, meId, opts);
  void aiStub;
  await ctx.route('**/*', async r => {
    const req = r.request(); const u = req.url();
    if (TILE.test(u)) return r.fulfill({ status: 200, contentType: 'image/svg+xml', body: tileSvg });
    if (u.startsWith(ORIGIN + '/api/')) {
      if (opts.slow) await new Promise(res => setTimeout(res, opts.slow));
      const body = api(req.method(), u.slice(ORIGIN.length));
      return body == null ? r.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"not found"}' }) : r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    }
    if (u.startsWith(ORIGIN + '/__ai/')) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(aiStub(new URL(u).pathname.slice(5), seed, meId)) });
    if (u.startsWith(ORIGIN) || ALLOW.test(u)) return r.continue();
    return r.abort();
  });
  return ctx;
}

async function shot(page, name) {
  const f = path.join(OUT, `${PREFIX}-${name}.png`);
  await page.waitForTimeout(450);
  await page.screenshot({ path: f });
  // horizontal overflow check for the visible view
  const ov = await page.evaluate(() => {
    const W = innerWidth, bad = [];
    for (const el of document.querySelectorAll('#app *')) {
      if (!el.offsetParent || el.closest('.leaflet-container,.chips,.pbar,.sub-tabs,table,.tbl-wrap,.quick,[style*="overflow"]')) continue;
      const r = el.getBoundingClientRect(); if (r.width && r.right > W + 1 && r.left < W) bad.push((el.id ? '#' + el.id : el.tagName.toLowerCase() + '.' + String(el.className).split(' ')[0]) + ' r=' + Math.round(r.right));
    }
    return bad.slice(0, 6);
  });
  const shifted = await page.evaluate(() => { const a = document.getElementById('app'), m = document.querySelector('#app > main'); return (a ? a.scrollTop : 0) + (m ? m.scrollTop : 0); });   // v95: the app frame must never be scrolled
  log(`saved ${path.basename(f)}${ov.length ? '  OVERFLOW: ' + ov.join(', ') : ''}${shifted ? '  APP-FRAME-SCROLLED: ' + shifted + 'px' : ''}`);
}

async function smallTargets(page, label) {
  const s = await page.evaluate(() => Array.from(document.querySelectorAll('button, a.btn, a.pill, .chip, input[type=checkbox]')).filter(b => b.offsetParent && !b.closest('.leaflet-container')).map(b => { const r = b.getBoundingClientRect(); return { t: (b.id || b.textContent || '').trim().slice(0, 22), w: Math.round(r.width), h: Math.round(r.height) }; }).filter(x => x.w && x.h && (x.h < 40 || x.w < 40)).slice(0, 15));
  log(`small tap targets on ${label}: ${s.length ? s.map(x => `${x.t}(${x.w}x${x.h})`).join(', ') : 'none'}`);
}

async function boot(page) {
  await page.goto(APP);
  await page.waitForSelector('#bootNote', { state: 'detached', timeout: 40000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => { document.querySelectorAll('.modal:not([hidden]) #mClose, .modal:not([hidden]) [data-close]').forEach(b => b.click()); });
}

async function tab(page, v) { await page.click(`.tab[data-view="${v}"]`); await page.waitForTimeout(500); }

async function walk(browser, seed, kind, who) {
  const meId = who === 'manager' ? 'u1' : 'u2';
  const ctx = await newCtx(browser, kind, seed, meId);
  const page = await ctx.newPage();
  page.on('pageerror', e => log(`PAGEERROR (${kind}/${who}): ${e.stack.split('\n').slice(0,4).join(' | ')}`));
  await boot(page);
  const k = `${kind}-${who}`;
  await shot(page, `01-map-${k}`);
  if (kind === 'phone') await smallTargets(page, `map ${k}`);
  // door sheet: open the suggested next door (or any unknocked house)
  const opened = await page.evaluate(() => { const p = (A.props || []).find(x => x.status === 'callback') || A.props[0]; openSheet(p.id); return p.address; });
  await page.waitForTimeout(500);
  await shot(page, `02-door-sheet-${k}`);
  if (kind === 'phone') await smallTargets(page, `door sheet ${k}`);
  await page.click('#sheet .sbtn[data-st="callback"]').catch(() => {});
  await shot(page, `03-door-sheet-followup-picked-${k}`);
  await page.evaluate(() => { const sc = document.querySelector('#sheet .sc'); sc.scrollTop = sc.scrollHeight; });
  await shot(page, `04-door-sheet-bottom-${k}`);
  await page.evaluate(() => closeSheet());
  await tab(page, 'follow'); await shot(page, `05-followups-${k}`);
  if (kind === 'phone') await smallTargets(page, `follow-ups ${k}`);
  await tab(page, 'team'); await shot(page, `06-team-${k}`);
  const subs = await page.$$eval('#teamWrap > .sub-tabs button', bs => bs.map(b => b.textContent.trim()));
  for (let i = 1; i < subs.length; i++) { await page.click(`#teamWrap > .sub-tabs button >> nth=${i}`).catch(() => {}); await page.waitForTimeout(400); await shot(page, `06-team-${String(i)}-${subs[i].replace(/\W+/g, '_').toLowerCase()}-${k}`); }
  await tab(page, 'me'); await shot(page, `07-me-${k}`);
  if (kind === 'phone') await smallTargets(page, `me ${k}`);
  await page.evaluate(() => { const v = document.querySelector('#view-me'); v.scrollTop = v.scrollHeight; });
  await shot(page, `08-me-bottom-${k}`);
  // offline
  await tab(page, 'map');
  await ctx.setOffline(true); await page.evaluate(() => dispatchEvent(new Event('offline'))); await page.waitForTimeout(600);
  await shot(page, `09-offline-${k}`);
  await ctx.setOffline(false);
  await ctx.close();
}

module.exports = { getSeed, newCtx, boot, shot, tab, APP };
if (require.main === module) (async () => {
  const browser = await chromium.launch({ args: ['--disable-dev-shm-usage'] });
  const seed = await getSeed(browser);
  log(`seed: ${seed.properties.length} houses, ${seed.knocks.length} knocks, ${seed.appointments.length} appts`);
  const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
  for (const kind of ['phone', 'desktop']) for (const who of ['rep', 'manager']) if (!ONLY || ONLY.includes(kind + '-' + who)) await walk(browser, seed, kind, who);
  if (process.env.ONLY) { await browser.close(); return; }
  // 360px wide phone, dark mode
  { const ctx = await newCtx(browser, 'phone', seed, 'u2', { width: 360, dark: true }); const page = await ctx.newPage(); await boot(page);
    await shot(page, '10-map-phone360-dark'); await page.evaluate(() => openSheet(A.props[3].id)); await shot(page, '11-door-sheet-phone360-dark');
    await page.evaluate(() => closeSheet()); await tab(page, 'me'); await shot(page, '12-me-phone360-dark'); await ctx.close(); }
  // empty rep: no houses, no knocks
  { const ctx = await newCtx(browser, 'phone', seed, 'u2', { empty: true }); const page = await ctx.newPage(); await page.goto(APP); await page.waitForTimeout(4000);
    await shot(page, '13-empty-first-open-phone'); await page.click('.tab[data-view="follow"]').catch(() => {}); await shot(page, '14-empty-followups-phone'); await ctx.close(); }
  // slow network: loading screen
  { const ctx = await newCtx(browser, 'phone', seed, 'u2', { slow: 6000 }); const page = await ctx.newPage(); page.goto(APP).catch(() => {}); await page.waitForTimeout(2500);
    await shot(page, '15-loading-phone'); await ctx.close(); }
  // auth wall
  { const ctx = await browser.newContext({ ...devices['iPhone 13'], viewport: { width: 390, height: 844 } });
    await ctx.route('**/*', r => { const u = r.request().url(); if (u.startsWith(ORIGIN + '/api/')) return r.fulfill({ status: 401, body: '{"error":"Unauthorized"}' }); if (u.startsWith(ORIGIN) || ALLOW.test(u)) return r.continue(); return r.abort(); });
    const page = await ctx.newPage(); await page.goto(APP); await page.waitForSelector('.authwall'); await shot(page, '16-signin-wall-phone'); await ctx.close(); }
  await browser.close();
  fs.writeFileSync(path.join(OUT, `${PREFIX}-report.txt`), report.join('\n') + '\n');
})().catch(e => { console.error(e); process.exit(1); });
