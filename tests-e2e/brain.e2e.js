/* Rep Brain prototype click-through (doorboss/brain/). Prototype only: blocks every non-localhost request.
   Run:  python3 -m http.server 8121 --bind 127.0.0.1   (from the repo root)
         PORT=8121 SHOTS=<dir> NODE_PATH=<dir with playwright>/node_modules node tests-e2e/brain.e2e.js */
const { chromium } = require('playwright');
const fs = require('fs');
const PORT = process.env.PORT || 8121, ORIGIN = 'http://127.0.0.1:' + PORT, URL = ORIGIN + '/doorboss/brain/';
const SHOTS = process.env.SHOTS || '/tmp/brain-shots'; fs.mkdirSync(SHOTS, { recursive: true });
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const browser = await chromium.launch();
  for (const [tag, vp] of [['phone', { width: 390, height: 844 }], ['desktop', { width: 1440, height: 900 }]]) {
    const ctx = await browser.newContext({ viewport: vp, hasTouch: tag === 'phone' });
    await ctx.route('**/*', r => r.request().url().startsWith(ORIGIN) ? r.continue() : r.abort());
    const page = await ctx.newPage(); const errs = [];
    page.on('pageerror', e => errs.push(String(e))); page.on('dialog', d => d.accept('Edited by test'));
    await page.addInitScript(() => { window.__brainSim = true; window.__brainFast = true; });
    await page.goto(URL); await page.evaluate(() => localStorage.clear()); await page.reload();
    const n = tag === 'phone' ? 0 : 10, shot = async (i, name) => page.screenshot({ path: `${SHOTS}/${String(i + n).padStart(2, '0')}-${name}-${tag}.png` });
    for (const t of await page.$$eval('[data-tab]', a => a.map(x => x.dataset.tab))) { await page.click(`[data-tab="${t}"]`); await page.waitForTimeout(350); const w = await page.evaluate(() => document.documentElement.scrollWidth); ok(w <= vp.width, `${tag} no horizontal overflow on ${t} (${w}px)`); }
    await page.click('[data-tab="assistant"]'); await page.waitForTimeout(300);
    // Assistant: chip -> approve card -> approve -> dry-run
    await page.click('#sugg .chip[data-q^="send contract"]');
    await page.waitForSelector('[data-testid=approve-card] [data-a=ok]');
    await page.click('[data-testid=approve-card] [data-a=ok]');
    ok(await page.locator('text=Dry-run: nothing was sent').first().isVisible(), tag + ' approve shows dry-run');
    // push-to-talk (simulated transcript)
    await page.click('[data-testid=mic]'); await page.waitForTimeout(900); await page.click('[data-testid=mic]');
    await page.waitForTimeout(2600);
    ok(await page.locator('text=anything in the app slowing you down').count() > 0, tag + ' assistant asks for feedback');
    await page.fill('#inp', 'the pin map is slow to load'); await page.click('[data-testid=send]');
    await page.waitForSelector('[data-testid=ticket]'); await page.waitForSelector('text=We fixed that', { timeout: 8000 });
    ok(true, tag + ' feedback -> ticket -> support replied');
    await page.click('#sugg .chip[data-q^="text support"]'); await page.waitForTimeout(900);
    await shot(1, 'assistant');
    // My Day
    await page.click('#tabs [data-tab=day]'); await page.waitForTimeout(1600);
    ok(await page.locator('text=No phone — must knock').isVisible(), tag + ' day plan grouped by phone');
    await shot(2, 'myday');
    // Recorder
    await page.click('#tabs [data-tab=rec]');
    ok(await page.locator('[data-testid=start-rec]').isDisabled(), tag + ' recording blocked until consent');
    await shot(3, 'recorder-consent');
    await page.click('[data-testid=consent-toggle]'); await page.click('[data-testid=start-rec]');
    await page.waitForTimeout(1000); await shot(4, 'recorder-live');
    await page.click('[data-testid=stop-rec]'); await page.waitForSelector('[data-testid=rec-act] [data-y=book]');
    await page.click('[data-testid=rec-act] [data-y=book]'); await page.click('[data-testid=rec-act] [data-y=docs]');
    await page.waitForTimeout(400); await shot(5, 'recorder-actions');
    await page.click('#tabs [data-tab=day]'); await page.waitForTimeout(1200);
    ok(await page.locator('text=Booked from door recording').isVisible(), tag + ' recorder booking lands on My Day');
    // Tasks + drag
    await page.click('#tabs [data-tab=tasks]'); await page.waitForTimeout(400);
    ok(await page.locator('#kb .tk', { hasText: 'Ortiz appointment tomorrow' }).count() === 1, tag + ' recorder task on Kanban');
    const card = page.locator('[data-testid=lane-todo] .tk').first(); const txt = (await card.innerText()).split('\n')[0];
    const lane = page.locator('[data-testid=lane-doing]');
    const a = await card.boundingBox(), b0 = await lane.boundingBox(), b = { x: Math.min(b0.x, vp.width - 70), y: b0.y };
    await page.mouse.move(a.x + 20, a.y + 15); await page.mouse.down();
    for (let i = 1; i <= 12; i++) await page.mouse.move(a.x + 20 + (b.x + 40 - a.x - 20) * i / 12, a.y + 15 + (b.y + 60 - a.y - 15) * i / 12);
    await page.mouse.up(); await page.waitForTimeout(300);
    ok(await page.locator('[data-testid=lane-doing] .tk', { hasText: txt }).count() >= 1, tag + ' drag card To do -> Doing');
    await page.evaluate(() => document.querySelector('#kb').scrollLeft = 0);
    await shot(6, 'tasks');
    // Disposition
    await page.click('#tabs [data-tab=dispo]'); await page.click('.out[data-o=appt]');
    ok((await page.locator('#flow').innerText()).includes('Jamie appointment'), tag + ' routes-to preview: appt -> Jamie');
    await page.click('.out[data-o=sold]');
    ok((await page.locator('#flow').innerText()).includes('Paralegal'), tag + ' routes-to preview: sold -> Paralegal');
    await page.click('.out[data-o=callback]'); await page.fill('#dNotes', 'Wants a call after 5');
    await page.click('[data-testid=dispo-save]'); await page.waitForTimeout(300);
    ok(await page.locator('#dList', { hasText: 'Wants a call after 5' }).count() === 1, tag + ' disposition saved to list');
    await page.click('#dFilt [data-f="Solar Freedom"]');
    ok(await page.locator('#dList .it').count() === 1, tag + ' company filter');
    await page.click('#dFilt [data-f=all]'); await shot(7, 'disposition');
    await page.click('[data-testid=open-portal]'); await page.waitForTimeout(500);
    ok(await page.locator('[data-testid=portal-back]').isVisible(), tag + ' portal shows Back to DoorBoss bar');
    await shot(8, 'portal-handoff');
    await page.click('[data-testid=portal-back]');
    // persistence
    await page.reload(); await page.waitForTimeout(400);
    ok(await page.locator('#s-dispo.on').count() === 1, tag + ' tab + state persist after reload');
    // light theme
    await page.click('#theme'); await page.click('#tabs [data-tab=assistant]'); await page.waitForTimeout(400); await shot(9, 'assistant-light');
    ok(errs.length === 0, tag + ' no page errors ' + errs.join(' | '));
    await ctx.close();
  }
  // Entry point inside DoorBoss
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await ctx.route('**/*', r => r.request().url().startsWith(ORIGIN) ? r.continue() : r.abort());
  const p = await ctx.newPage(); await p.goto(ORIGIN + '/doorboss/index.prod.html'); await p.waitForTimeout(1500);
  ok(await p.locator('#brainFab').count() === 1, 'DoorBoss has Brain entry');
  await p.screenshot({ path: SHOTS + '/00-doorboss-entry-phone.png' });
  await p.evaluate(() => document.getElementById('brainFab').click()); await p.waitForURL(/brain/);
  ok(/\/doorboss\/brain\//.test(p.url()), 'Brain entry opens ./brain/');
  ok(/index\.prod\.html/.test(await p.getAttribute('#backDB', 'href')), 'Back link returns to DoorBoss');
  await browser.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASS'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
