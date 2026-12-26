// car-finance 前端冒烟测试（构建后：node scripts/car-finance/smoke.cjs [public 目录]）
// 需要 Playwright 的 chromium：
//   - 本地：NODE_PATH="$(npm root -g)/@playwright/mcp/node_modules" node scripts/car-finance/smoke.cjs
//   - 可设 PLAYWRIGHT_CHROMIUM_EXECUTABLE 指定浏览器可执行文件
// 检查：页面可加载且无 console / page 报错；数据更新日期；默认 5 款；表 1 25 行 / 表 2 24 行含 C-IASI 行；
// 导出数据可下载为合法 JSON；无 TXT 导出按钮；点击步骤导航立即高亮目标。
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..', '..');
const PUB = path.resolve(process.argv[2] || path.join(ROOT, 'public'));
const BASE = '/vibecoding/car-finance/';
const MIME = { '.html': 'text/html; charset=utf-8', '.json': 'application/json; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.xml': 'application/xml' };

function startServer() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      let p = decodeURIComponent((req.url || '/').split('?')[0]);
      if (p.endsWith('/')) p += 'index.html';
      const file = path.join(PUB, p);
      if (!file.startsWith(PUB)) { res.writeHead(403); res.end(); return; }
      fs.readFile(file, (err, buf) => {
        if (err) { res.writeHead(404); res.end('not found'); return; }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' });
        res.end(buf);
      });
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

(async () => {
  const results = [];
  const check = (name, ok, detail) => { results.push({ name, ok: !!ok, detail }); };

  if (!fs.existsSync(path.join(PUB, 'vibecoding', 'car-finance', 'index.json'))) {
    console.error(`smoke: 未找到 ${path.join(PUB, 'vibecoding', 'car-finance', 'index.json')}，请先执行 hugo 构建`);
    process.exit(2);
  }
  const api = JSON.parse(fs.readFileSync(path.join(PUB, 'vibecoding', 'car-finance', 'index.json'), 'utf8'));

  const srv = await startServer();
  const port = srv.address().port;
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined });
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

  await page.goto(`http://127.0.0.1:${port}${BASE}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForSelector('.pick', { timeout: 30000 });

  const info = await page.evaluate(() => {
    const q = (s) => document.querySelector(s);
    const tbody = (s) => document.querySelectorAll(`${s} tbody tr`);
    const dataRows = (s) => Array.from(tbody(s)).filter((tr) => !tr.classList.contains('grouprow')).length;
    return {
      meta: q('#meta') ? q('#meta').textContent.trim() : '',
      picks: document.querySelectorAll('.pick').length,
      table1: dataRows('#financeTable'),
      table2: dataRows('#basicTable'),
      hasCiasi: !!Array.from(tbody('#basicTable')).find((tr) => tr.textContent.includes('耐撞性与维修经济性')),
      exportBtn: !!q('#exportData'),
      exportTxt: !!q('#exportTxt'),
      toggleExpect: !!q('#toggleExpect'),
      navLinks: document.querySelectorAll('#cfcNav a[data-nav]').length,
    };
  });

  check('无 console / page 报错', errors.length === 0, errors.join(' | '));
  check('数据更新日期 = ' + api.snapshot_date, info.meta === `数据更新于 ${api.snapshot_date}`, info.meta);
  check('默认 5 款已选车型', info.picks === 5, `picks=${info.picks}`);
  check('表 1 有 25 行数据', info.table1 === 25, `rows=${info.table1}`);
  check('表 2 有 24 行数据且含 C-IASI 行', info.table2 === 24 && info.hasCiasi, `rows=${info.table2} ciasi=${info.hasCiasi}`);
  check('存在「导出数据」且无 TXT 导出', info.exportBtn && !info.exportTxt, `exportData=${info.exportBtn} exportTxt=${info.exportTxt}`);
  check('存在「隐藏期望月供」按钮', info.toggleExpect, '');
  check('浮窗步骤导航 6 项', info.navLinks === 6, `links=${info.navLinks}`);

  // 导出数据：触发下载并校验 JSON
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 10000 }).catch(() => null),
    page.click('#exportData'),
  ]);
  if (!download) check('点击「导出数据」触发下载', false, 'no download event');
  else {
    const buf = fs.readFileSync(await download.path(), 'utf8');
    let j = null; try { j = JSON.parse(buf); } catch (e) {}
    check('导出文件为合法 JSON 且含 5 款车型', !!(j && Array.isArray(j.models) && j.models.length === 5), download.suggestedFilename());
  }

  // 步骤导航：点击后立即高亮目标（不等滚动到达）
  const navOk = await page.evaluate(async () => {
    const a = document.querySelector('#cfcNav a[data-nav="sec-tables"]');
    if (!a) return { ok: false, detail: 'no link' };
    a.click();
    const on1 = document.querySelector('#cfcNav a.on');
    const immediate = on1 && on1.dataset.nav === 'sec-tables';
    await new Promise((r) => setTimeout(r, 80));
    const on2 = document.querySelector('#cfcNav a.on');
    const stillAfter80ms = on2 && on2.dataset.nav === 'sec-tables';
    return { ok: !!immediate && stillAfter80ms, detail: `immediate=${immediate} after80ms=${stillAfter80ms}` };
  });
  check('点击步骤导航立即高亮目标步骤', navOk.ok, navOk.detail);

  await browser.close();
  srv.close();

  const failed = results.filter((r) => !r.ok);
  for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? '  [' + r.detail + ']' : ''}`);
  if (failed.length) { console.log(`\n${failed.length} 项失败`); process.exit(1); }
  console.log(`\n全部通过（${results.length} 项）`);
})().catch((e) => { console.error(e); process.exit(1); });
