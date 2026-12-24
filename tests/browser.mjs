// Drives the real app in a browser against the stand-in API. Needs Playwright:
//   python tests/fake_youtube.py 8899 &
//   YT_API_BASE=http://127.0.0.1:8899/ YT_TOOLKIT_DATA=$(mktemp -d) .venv/bin/python app/server.py --port 8802 &
//   node tests/browser.mjs http://127.0.0.1:8802
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const base = process.argv[2] || 'http://127.0.0.1:8802', problems = [];
const browser = await chromium.launch(), ctx = await browser.newContext({ viewport: { width: 1360, height: 900 }, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'], reducedMotion: 'reduce' });
const p = await ctx.newPage(); p.setDefaultTimeout(4000);
p.on('pageerror', e => problems.push(e.message)); p.on('console', m => m.type() === 'error' && !/400|ERR_|Failed to load/.test(m.text()) && problems.push(m.text())); p.on('dialog', d => { problems.push('script ran: ' + d.message()); d.dismiss(); });
const go = async h => { await p.goto(`${base}/#/${h}`); await p.waitForTimeout(150); }, btn = (n, exact = true) => p.getByRole('button', { name: n, exact }), step = async (n, f) => { const t = Date.now(); try { await f(); console.log(`ok   ${n} (${Date.now() - t} ms)`); } catch (e) { console.log(`FAIL ${n}\n     ${String(e.message).split('\n').slice(0, 4).join('\n     ')}`); process.exitCode = 1; } };
const saved = async () => (await p.request.get(base + '/api/workspace')).json(), dl = async f => { const [d] = await Promise.all([p.waitForEvent('download'), f()]); return readFileSync(await d.path()); };

await step('first run asks for a key and refuses a bad one', async () => {
  await go('outliers'); await p.getByText('needs a free YouTube API key').waitFor(); await go('settings');
  await p.getByLabel('API key').fill('bad' + 'x'.repeat(36)); await btn('Save and test').click(); await p.getByText('rejected the API key').waitFor();
  await p.getByLabel('API key').fill('AIza' + 'x'.repeat(35)); await btn('Save and test').click(); await p.getByText('Your key ending in').waitFor(); await p.getByText('Searches left').waitFor();
});
await step('outliers: search, safe titles, save an idea', async () => {
  await go('outliers?q=tents'); await p.locator('.vid').first().waitFor(); assert.equal(await p.locator('.vid').count(), 2); assert.match(await p.locator('.vid .t').first().textContent(), /<script>/);
  await p.locator('.vid').first().getByRole('button', { name: 'Save idea' }).click(); await p.waitForTimeout(600); assert.equal((await saved()).ideas.length, 1);
  const csv = (await dl(() => btn('CSV').click())).toString(); assert.match(csv, /Outlier ×/); assert.equal(csv.trim().split('\r\n').length, 3); assert.equal((await dl(() => btn('Excel').click())).subarray(0, 2).toString(), 'PK');
});
await step('outliers in one channel, audit, compare', async () => {
  await go('outliers?q=@alpha'); await p.locator('.vid').first().waitFor();
  await go('audit?q=@alpha'); await p.getByText('What stands out').waitFor(); await btn('Add to watchlist').click();
  await go('compare?q=@alpha'); await p.locator('table').waitFor(); await p.locator('#q').fill('@beta'); await btn('Add channel').click(); await p.getByText('Worked for others').waitFor();
});
await step('video, comments, watchlist, keywords', async () => {
  await go('video?q=a05________'); await p.getByText('It beats every other video').waitFor(); await btn('Mine comments').click(); await p.getByText('230 comments read').waitFor(); await p.getByText('Requests (46)').waitFor();
  await go('comments?q=b05________'); await p.getByText('Comments are turned off').waitFor();
  await go('watchlist'); await btn('Refresh').click(); await p.locator('.vid').first().waitFor();
});
await step('planner: move by drag, edit, undo delete, calendar, survives reload', async () => {
  await go('planner'); await p.locator('.card').first().dragTo(p.getByRole('region', { name: 'Filming' }).or(p.locator('section[aria-label=Filming]')).first()); await p.getByText('Moved to Filming').waitFor();
  await p.locator('.card').first().click(); await p.locator('dialog input').first().fill('My first film'); await p.locator('dialog input[type=date]').fill(new Date().toLocaleDateString('en-CA')); await btn('Done').click();
  await btn('Calendar').click(); await p.locator('.ev', { hasText: 'My first film' }).waitFor(); await p.waitForTimeout(600); await p.reload(); await p.locator('.card', { hasText: 'My first film' }).click(); await btn('Delete').click(); await btn('Undo').last().click(); await p.locator('.card', { hasText: 'My first film' }).waitFor();
  await btn('New video').click(); await btn('Done').click(); await p.waitForTimeout(250); assert.equal(await p.locator('.card').count(), 1);
});
await step('titles: type, add a pattern, preview', async () => {
  await go('titles'); await p.getByLabel('Title 1', { exact: true }).fill('Why your tent leaks'); await p.locator('.mock .you').getByText('Why your tent leaks').waitFor(); await p.locator('.formula button').first().click(); await p.getByLabel('Title 2', { exact: true }).waitFor();
  for (const v of ['Phone', 'Search', 'Suggested', 'TV']) { await btn(v).click(); assert.equal(await p.locator('.mock .you').count(), 1, v); }
});
await step('script: template, timing, teleprompter', async () => {
  await go('script'); await btn('Story', false).first().click(); const t = p.getByLabel('Script', { exact: true }); await t.fill('# Hook\n' + 'word '.repeat(300) + '\n[cut]\n# End\nWatch this video next.'); await p.getByText('2:02').first().waitFor();
  await btn('Teleprompter').click(); await p.locator('.prompter').waitFor(); const y0 = await p.locator('.prompter .txt').evaluate(e => e.scrollTop); await p.keyboard.press('Space'); await p.waitForTimeout(900); assert.ok(await p.locator('.prompter .txt').evaluate(e => e.scrollTop) > y0 + 5); await p.keyboard.press('Escape'); assert.equal(await p.locator('.prompter').count(), 0);
  await btn('Shot list').click(); await p.getByText('Shot list: 1 shot').waitFor(); await p.keyboard.press('Escape');
});
await step('thumbnail maker: add, drag, undo, save 1280×720, send to lab', async () => {
  await go('maker'); await btn('Text').click(); await p.locator('.layers button').nth(4).waitFor(); const c = p.locator('.canvas-wrap canvas'), b = await c.boundingBox(); const at = (x, y) => [b.x + x / 1280 * b.width, b.y + y / 720 * b.height];
  const px = () => c.evaluate(e => e.toDataURL().length); const before = await px(); await p.mouse.move(...at(200, 340)); await p.mouse.down(); await p.mouse.move(...at(500, 500), { steps: 4 }); await p.mouse.up(); assert.notEqual(await px(), before); await btn('Undo').click();
  const png = await dl(() => btn('Save PNG').click()); assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1280, 720]);
  await btn('Test in the lab').click(); await p.getByText('Large enough').waitFor(); await p.locator('.mock .you').waitFor(); await btn('One-second test').click(); await p.getByText('What was it about?').waitFor();
});
await step('description and captions', async () => {
  await go('description'); await p.getByPlaceholder('What the viewer gets', { exact: false }).fill('Hello there'); await p.locator('.out', { hasText: 'Hello there' }).waitFor(); await btn('Copy description').click(); assert.equal(await p.evaluate(() => navigator.clipboard.readText()), 'Hello there');
  await go('captions'); await btn('Try a sample file').click(); await btn('Clean captions').click(); await p.getByText('1 empty caption removed').waitFor(); assert.match((await dl(() => btn('SRT').click())).toString(), /^1\n00:00:00,000 --> /);
});
await step('Studio check-up, calculators, goals', async () => {
  await go('studio'); await btn('See it with sample numbers').click(); await p.getByText('Start with', { exact: false }).waitFor(); await btn('Fix the opening', false).click();
  await go('abtest'); await p.getByText('Version B is better').waitFor(); await go('money'); await p.getByText('$330').waitFor();
  await go('goals'); await p.getByLabel('Subscribers').last().fill('250'); await btn('Save').click(); await p.getByText('250').first().waitFor();
});
await step('backup and restore', async () => {
  await go('settings'); const f = await dl(() => btn('Save a backup').click()), d = JSON.parse(f); assert.equal(d.data.ideas.length, 1); d.data.ideas[0].title = 'From the backup';
  await p.locator('input[type=file]').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(d)) }); await btn('Restore').click(); await go('planner'); await p.getByText('From the backup').waitFor();
});
await step('command palette and sample mode keep work apart', async () => {
  await p.keyboard.press('Control+k'); await p.keyboard.type('backup'); await p.locator('.pal li', { hasText: 'From the backup' }).waitFor(); await p.keyboard.press('Escape');
  await go('settings'); await btn('Try sample data').click(); await p.locator('.frame img').waitFor(); await go('planner'); assert.equal(await p.getByText('From the backup').count(), 0); await btn('Use my own').click(); await p.waitForTimeout(600); await go('planner'); await p.getByText('From the backup').waitFor();
});
console.log(problems.length ? 'Page errors:\n' + [...new Set(problems)].join('\n') : 'No page errors'); if (problems.length) process.exitCode = 1;
await browser.close();
