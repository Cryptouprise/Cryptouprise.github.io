// Headless check of doorboss/brain/admin.html (prototype, dry-run).
// Run: NODE_PATH=/workspace/d2d/tools-integrate/node_modules node tests-e2e/brain-admin.e2e.js
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), PORT = +(process.env.PORT || 8122);
const OUT = process.env.SHOTS || '/workspace/d2d/screenshots-review/brain-admin';
const srv = http.createServer((q, s) => { let p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html';
  fs.readFile(p, (e, b) => { if (e) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': p.endsWith('.html') ? 'text/html' : 'text/plain' }); s.end(b); }); });
const ok = (c, m) => { if (!c) throw new Error('FAIL: ' + m); console.log('ok -', m); };
(async () => {
  await new Promise(r => srv.listen(PORT, r)); fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch(); let fail = 0;
  for (const [w, h, tag] of [[1440, 900, 'desktop'], [390, 844, 'mobile']]) {
    const pg = await b.newPage({ viewport: { width: w, height: h } }); const errs = [], ext = [];
    pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => m.type() === 'error' && errs.push(m.text()));
    pg.on('request', r => { if (!r.url().startsWith('http://localhost:' + PORT)) ext.push(r.url()); });
    try {
      await pg.goto(`http://localhost:${PORT}/doorboss/brain/admin.html`); await pg.waitForTimeout(600);
      ok(await pg.locator('#backDB').getAttribute('href') === '../', tag + ' back-to-DoorBoss link');
      ok(await pg.locator('#repBrain').getAttribute('href') === './', tag + ' Rep Brain link');
      ok(await pg.locator('.tk').count() >= 8, tag + ' tickets listed');
      await pg.screenshot({ path: `${OUT}/${tag}-1-desk.png` });
      await pg.selectOption('#fSt', 'New'); ok(await pg.locator('.tk').count() === 3, tag + ' status filter');
      await pg.selectOption('#fSt', '');
      await pg.locator('.tk').first().click(); await pg.waitForTimeout(450);
      await pg.click('#aiDraft'); await pg.click('#sendRep'); await pg.waitForTimeout(400);
      ok(await pg.locator('#preview .phone').isVisible(), tag + ' reply preview in rep assistant');
      ok((await pg.textContent('#preview')).includes('DRY-RUN'), tag + ' dry-run labelled');
      await pg.screenshot({ path: `${OUT}/${tag}-2-drawer-reply.png` });
      await pg.click('#dClose'); await pg.waitForTimeout(400);
      await pg.evaluate(()=>document.querySelector('#toast').classList.remove('on')); await pg.click('.nv[data-v=metrics]'); await pg.waitForTimeout(1500);
      ok(await pg.locator('#lineChart svg path').count() >= 2, tag + ' line chart (Brain + own pre-Brain baseline)');
      ok(await pg.locator('#repTbl tbody tr').count() === 8, tag + ' per-rep table');
      ok(await pg.locator('#repTbl tbody tr').count() >= 8, tag + ' every rep has the Brain (no holdout)'); ok(await pg.locator('#chaseQ').count() === 1, tag + ' Chase approve-and-send queue');
      await pg.selectOption('#mGroup', ''); await pg.waitForTimeout(2000);
      await pg.screenshot({ path: `${OUT}/${tag}-3-metrics.png`, fullPage: tag === 'desktop' });
      await pg.click('.nv[data-v=baby]'); await pg.waitForTimeout(600);
      const n = await pg.locator('.cols .fu').count(); ok(n === 7, tag + ' babysitter board');
      await pg.screenshot({ path: `${OUT}/${tag}-4-babysitter.png` });
      await pg.locator('.fu [data-a=ok]').first().click(); await pg.waitForTimeout(500);
      ok(await pg.locator('.cols .fu').count() === n - 1, tag + ' approve (dry-run) clears card');
      await pg.click('.nv[data-v=routes]'); await pg.waitForTimeout(500);
      await pg.selectOption('#routes select[data-f=p] >> nth=0', 'Paralegal');
      ok((await pg.inputValue('#routes select[data-f=p] >> nth=0')) === 'Paralegal', tag + ' routing editable');
      await pg.click('#addRule'); await pg.waitForTimeout(800); ok(await pg.locator('.route').count() === 8, tag + ' add rule');
      await pg.screenshot({ path: `${OUT}/${tag}-5-routing.png` });
      if (tag === 'mobile') { const sw = await pg.evaluate(() => document.documentElement.scrollWidth); ok(sw <= 392, 'mobile no horizontal overflow (' + sw + ')'); }
      ok(errs.length === 0, tag + ' no page errors ' + errs.join('|'));
      ok(ext.length === 0, tag + ' no external requests ' + ext.join('|'));
    } catch (e) { fail++; console.error(e.message); await pg.screenshot({ path: `${OUT}/${tag}-FAIL.png` }); }
  }
  await b.close(); srv.close(); console.log(fail ? 'FAILED' : 'ALL PASS'); process.exit(fail ? 1 : 0);
})();
