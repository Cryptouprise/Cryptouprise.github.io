/* v95 (12/15) DoorBoss assistant: confirm-card flow, Edit, Cancel, lead-context mode, phone + desktop.
   Every backend is stubbed (portal /api/*, doorboss-ai /ask, /ask/confirm, /ask/propose); nothing leaves the box.
   Run:  python3 -m http.server 8104 --bind 127.0.0.1   (from the repo root)   then
         NODE_PATH=/path/to/node_modules node tests-e2e/assistant-actions.cjs [page=/doorboss/index.prod.html] [shots=./shots] [tag=after]  */
const { chromium, devices } = require('playwright');
const PORT = process.env.PORT || 8104, PAGE = process.argv[2] || '/doorboss/index.prod.html', SHOTS = process.argv[3] || './shots', TAG = process.argv[4] || 'after';
const fs = require('fs'); fs.mkdirSync(SHOTS, { recursive: true });
const ME = { id: 'aaaaaaaa-0000-0000-0000-000000000001', name: 'Alice Rep', email: 'alice@example.com', role: 'rep', company_id: '11111111-1111-1111-1111-111111111111' };
const LEAD = 'a0000000-0000-0000-0000-00000000000a';
const PROP = { id: LEAD, address: '1234 Garcia Way', city: 'Henderson', zip: '89052', lat: 36.03, lng: -115.04, owner_name: 'Maria Garcia', status: 'interested', installer: 'SunCo', installer_status: 'bankrupt', tier: 'verified_installed', updated_at: new Date().toISOString() };
const card = (tool, c, extra) => ({ token: 'tok-' + tool + '-' + Math.random().toString(36).slice(2), payload: Object.assign({ tool, lead_id: LEAD }, extra || {}), card: c, expires_in: 600 });
const TEXT = card('draft_and_send_text', { kind: 'outward', channel: 'text', title: 'Send text', to: 'Maria Garcia - 1234 Garcia Way', recipient: '+17025550101', from: 'your CRM line', body: 'Hi Maria, it\'s Alice from Elite Solar Recovery. Just a reminder about our 3:00 PM visit today. See you soon!' }, { message: 'Hi Maria...', to: '+17025550101' });
const MOVE = card('move_stage', { kind: 'internal', title: 'Move to Appointment Booked', to: 'John Smith - 88 Bravo Ave', body: 'When: Wed Dec 16, 4:00 PM. ' }, { stage: 'Appointment Booked', when: '2026-12-16T16:00:00-08:00', note: '' });
const seen = { ask: [], confirm: [], propose: [] };
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('  ok  ' + m); } else { fail++; console.log('  FAIL ' + m); } };

async function stub(ctx) {
  await ctx.route('**/*', async route => {
    const req = route.request(); const u = new URL(req.url());
    const json = (b, s) => route.fulfill({ status: s || 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(b) });
    if (u.hostname === '127.0.0.1' && u.port === String(PORT)) {
      if (!u.pathname.startsWith('/api/')) return route.continue();
      const p = u.pathname.slice(4);
      if (p === '/me') return json(ME);
      if (p === '/users') return json([ME]);
      if (p === '/settings') return json({});
      if (p === '/properties' || p.startsWith('/houses')) return json(p.startsWith('/houses') ? { cols: [], rows: [], dict: {} } : [PROP]);
      return json(req.method() === 'GET' ? [] : {});
    }
    if (/doorboss-ai\./.test(u.hostname)) {
      if (req.method() === 'OPTIONS') return json({});
      if (/^\/deck\/.*\.jpg$/.test(u.pathname) || u.pathname === '/health') return route.continue();
      const b = req.postDataJSON() || {};
      if (u.pathname === '/ask') {
        seen.ask.push(b); const q = String(b.question || '');
        if (/reminder|follow-up/i.test(q)) return json({ answer: 'Here is the reminder for your 3:00 PM with Maria Garcia. Check it and tap Approve to send.', scope: 'only your own doors', actions: [TEXT], actions_mode: 'dry-run' });
        if (/Move Smith/i.test(q)) return json({ answer: 'John Smith at 88 Bravo Ave: moving him to Appointment Booked for Wed 4:00 PM. Tap Approve.', scope: 'only your own doors', actions: [MOVE], actions_mode: 'dry-run' });
        if (b.lead_id) return json({ answer: 'Maria Garcia (1234 Garcia Way): you knocked Dec 12, she was interested and asked for a callback after 4pm when her husband is home. You promised to bring the loan paperwork checklist.', scope: 'only your own doors' });
        return json({ answer: 'Next best door: 1234 Garcia Way (Maria Garcia), 120 m away, bankrupt installer SunCo, not knocked in 5 days.', scope: 'only your own doors' });
      }
      if (u.pathname === '/ask/propose') { seen.propose.push(b); const nc = card(b.tool, Object.assign({}, TEXT.card, { body: b.args.message }), { message: b.args.message, to: '+17025550101' }); return json(nc); }
      if (u.pathname === '/ask/confirm') { seen.confirm.push(b); return json({ ok: true, dry_run: true, done: 'Practice mode: nothing was sent or changed. It would: Send text (text from your CRM line).' }); }
      return json({ error: 'not found' }, 404);
    }
    if (/unpkg\.com|cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|fonts\.googleapis\.com|fonts\.gstatic\.com/.test(u.hostname)) return route.continue();
    return route.abort();
  });
  await ctx.addInitScript(() => { try { localStorage.setItem('doorboss.token', 'test-token-alice'); localStorage.setItem('doorboss.gps.consent', '1'); } catch (e) {} });
}
const shot = (page, name) => page.screenshot({ path: SHOTS + '/' + name + '.png' });

(async () => {
  const browser = await chromium.launch();
  for (const vp of [{ name: 'phone', opts: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: devices['iPhone 13'].userAgent } }, { name: 'desktop', opts: { viewport: { width: 1440, height: 900 } } }]) {
    console.log(vp.name + ' (' + TAG + ')');
    const ctx = await browser.newContext(vp.opts); await stub(ctx); const page = await ctx.newPage();
    page.on('pageerror', e => console.log('  pageerror: ' + e.message));
    await page.goto('http://127.0.0.1:' + PORT + PAGE); await page.waitForTimeout(2500);
    const dismiss = async () => { for (const t of ['Not now', 'Later', 'Skip']) { const b = page.locator('#modal button', { hasText: t }); if (await b.count() && await b.first().isVisible()) { await b.first().click(); await page.waitForTimeout(200); } } };
    await dismiss();
    await page.evaluate(() => window.DBAsk && window.DBAsk.open()); await page.waitForTimeout(300);
    await shot(page, '01-' + TAG + '-chat-open-' + vp.name);
    if (TAG === 'before') { await ctx.close(); continue; }
    await page.locator('#askChips button', { hasText: 'Text my 3pm appt a reminder' }).click();
    await page.locator('.ask-card').first().waitFor();
    const c1 = page.locator('.ask-card').first();
    ok(/\+17025550101/.test(await c1.textContent()), 'text card shows the recipient');
    ok(/reminder about our 3:00 PM/.test(await c1.textContent()), 'text card shows the exact words');
    ok(await c1.locator('.dry').count() === 1, 'dry-run notice on the card');
    await shot(page, '02-after-confirm-card-text-' + vp.name);
    if (vp.name === 'phone') {
      await c1.locator('button', { hasText: 'Edit' }).click();
      await c1.locator('textarea').fill('Hi Maria, Alice here. Still good for 3 PM today?');
      await shot(page, '03-after-edit-card-' + vp.name);
      await c1.locator('button', { hasText: 'Update card' }).click(); await page.waitForTimeout(300);
      const c2 = page.locator('.ask-card').first();
      ok(seen.propose.length === 1 && seen.propose[0].tool === 'draft_and_send_text' && seen.propose[0].args.message === 'Hi Maria, Alice here. Still good for 3 PM today?', 'Edit re-proposes with the edited words');
      ok(/Still good for 3 PM/.test(await c2.textContent()), 'edited card shows the new words');
      await c2.locator('button', { hasText: 'Approve & send' }).click(); await page.waitForTimeout(400);
      ok(seen.confirm.length === 1 && seen.confirm[0].token && seen.confirm[0].token.startsWith('tok-draft_and_send_text') && seen.confirm[0].token !== TEXT.token, 'Approve sends the NEW token + payload to /ask/confirm');
      ok(/Practice mode/.test(await c2.textContent()), 'result shown on the card');
      await shot(page, '04-after-approved-dry-run-' + vp.name);
      await page.locator('#askChips button', { hasText: 'Move Smith to Appointment set' }).click();
      await page.locator('.ask-card').nth(1).waitFor();
      await page.locator('.ask-card').nth(1).locator('button', { hasText: 'Cancel' }).click();
      ok(/Cancelled/.test(await page.locator('.ask-card').nth(1).textContent()) && seen.confirm.length === 1, 'Cancel does nothing on the server');
      await shot(page, '05-after-stage-card-cancelled-' + vp.name);
      // lead-context mode from the door sheet
      await page.evaluate(() => window.DBAsk.close());
      const opened = await page.evaluate(id => { try { if (!A.props.find(p => p.id === id)) A.props.push(Object.assign({}, window.__PROP)); openSheet(id); return true; } catch (e) { return String(e); } }, LEAD).catch(e => String(e));
      if (opened !== true) { await page.evaluate(p => { window.__PROP = p; }, Object.assign({}, PROP, { updated_at: Date.now(), last_knock_at: null })); await page.evaluate(id => { A.props.push(Object.assign({}, window.__PROP)); openSheet(id); }, LEAD); }
      await page.locator('.ask-house').waitFor({ timeout: 4000 }); await dismiss();
      await page.locator('.ask-house').scrollIntoViewIfNeeded();
      await shot(page, '06-after-door-sheet-ask-button-' + vp.name);
      await page.locator('.ask-house').click(); await page.waitForTimeout(200);
      ok(await page.locator('#askLead').isVisible(), 'lead pill visible');
      await page.locator('#askChips button', { hasText: 'What did I promise them?' }).click(); await page.waitForTimeout(400);
      ok(seen.ask[seen.ask.length - 1].lead_id === LEAD, '/ask carries lead_id in lead-context mode');
      await shot(page, '07-after-lead-context-answer-' + vp.name);
      await page.locator('#askLeadX').click();
      await page.locator('#askIn').fill('Who should I knock next?'); await page.locator('#askGo').click(); await page.waitForTimeout(300);
      ok(!('lead_id' in seen.ask[seen.ask.length - 1]), 'closing the pill drops lead_id');
    } else {
      await shot(page, '08-after-confirm-card-desktop');
    }
    await ctx.close();
  }
  await browser.close();
  console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
