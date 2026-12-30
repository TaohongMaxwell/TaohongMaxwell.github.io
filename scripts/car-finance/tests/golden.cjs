// car-finance 前端 Golden 回归（重构前抓基线，重构后逐场景比对；与 smoke.cjs 互补）
// 用法（站点根目录）：
//   NODE_PATH="$(npm root -g)/@playwright/mcp/node_modules" \
//   PLAYWRIGHT_CHROMIUM_EXECUTABLE=".../chrome-headless-shell.exe" \
//   node scripts/car-finance/tests/golden.cjs <public 目录> [--update]
//   --update：用当前页面生成/覆盖 golden/baseline.json
//   不带参数：与 golden/baseline.json 比对，差异打印并以非 0 退出
// 说明：baseline.json 由重构前的站点抓取；它固定了每个场景的页面文本、表格、图表 SVG、导出 JSON、本机存储内容。
//       归一化只去掉运行态字段：查询日期、generated_at、本机 origin（127.0.0.1 端口）。
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const PUBLIC = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', '..', 'public'));
const UPDATE = process.argv.includes('--update');
const GOLDEN_PATH = path.join(__dirname, 'golden', 'baseline.json');
const BASE_PATH = '/vibecoding/car-finance/';
const MIME = { '.html': 'text/html; charset=utf-8', '.json': 'application/json; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.xml': 'application/xml', '.woff2': 'font/woff2' };

function startServer() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      let p = decodeURIComponent((req.url || '/').split('?')[0]);
      if (p.endsWith('/')) p += 'index.html';
      const file = path.join(PUBLIC, p);
      if (!file.startsWith(PUBLIC)) { res.writeHead(403); res.end(); return; }
      fs.readFile(file, (err, buf) => {
        if (err) { res.writeHead(404); res.end('not found'); return; }
        res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' });
        res.end(buf);
      });
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

function normalizeStr(s, origin) {
  if (s == null) return s;
  return String(s)
    .replace(/查询日期 \d{4}-\d{2}-\d{2}/g, '查询日期 <QUERY_DATE>')
    .replace(/manual:[a-z0-9]+-[a-z0-9]+/g, 'manual:<ID>')
    .split(origin).join('http://<ORIGIN>');
}

function normalizeExport(obj, origin) {
  const j = JSON.parse(JSON.stringify(obj));
  delete j.generated_at;
  if (j.data) {
    for (const k of ['api_url', 'llms_txt_url', 'reproduce_url']) {
      if (typeof j.data[k] === 'string') j.data[k] = normalizeStr(j.data[k], origin);
    }
  }
  return j;
}

async function capturePage(page, origin) {
  const raw = await page.evaluate(() => {
    const q = (s) => document.querySelector(s);
    const txt = (s) => { const el = q(s); return el ? el.innerText : null; };
    const chart = q('#chart');
    return {
      meta: txt('#meta'),
      pageText: (q('.cfc-page') || document.body).innerText,
      picksText: txt('#picks'),
      partsText: txt('#partsView'),
      gateText: (txt('#gateOut') || '') + '\n' + (txt('#gateCap') || ''),
      legendText: txt('#legend'),
      chartSvg: chart ? chart.outerHTML : null,
      table1: txt('#financeTable'),
      table2: txt('#basicTable'),
      policySummary: txt('#policySummary'),
      policyTable: [...document.querySelectorAll('#policyBody tr')].map((tr) => tr.innerText).join('\n'),
      storage: Object.fromEntries(Object.keys(localStorage).filter((k) => k.startsWith('cfc-')).sort().map((k) => [k, localStorage.getItem(k)])),
    };
  });
  const out = {};
  for (const [k, v] of Object.entries(raw)) {
    if (k === 'storage') out[k] = Object.fromEntries(Object.entries(v).map(([sk, sv]) => [sk, normalizeStr(sv, origin)]));
    else if (typeof v === 'string') out[k] = normalizeStr(v, origin);
    else out[k] = v;
  }
  return out;
}

async function captureModal(page, origin) {
  await page.evaluate(() => { const b = document.querySelector('#picks .pick [data-detail]'); if (b) b.click(); });
  await page.waitForSelector('.pickmodal', { state: 'visible', timeout: 5000 });
  const text = await page.evaluate(() => document.querySelector('.pickmodal').innerText);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(80);
  return normalizeStr(text, origin);
}

async function captureExport(page, origin) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#exportData')]);
  const p = await download.path();
  const json = JSON.parse(fs.readFileSync(p, 'utf8'));
  return normalizeExport(json, origin);
}

async function setVal(page, id, value) {
  await page.evaluate(({ id, value }) => {
    const el = document.getElementById(id);
    if (!el) throw new Error('golden: missing element #' + id);
    if (el.type === 'checkbox') el.checked = !!value;
    else el.value = String(value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, { id, value });
  await page.waitForTimeout(40);
}

async function clickChip(page, selector) {
  const ok = await page.evaluate((sel) => { const el = document.querySelector(sel); if (!el) return false; el.click(); return true; }, selector);
  if (!ok) throw new Error('golden: missing ' + selector);
  await page.waitForTimeout(60);
}

// 场景：每个场景用全新 context（空 localStorage），返回该场景快照
async function runScenario(browser, srv, api, name) {
  const port = srv.address().port;
  const origin = `http://127.0.0.1:${port}`;
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, acceptDownloads: true, timezoneId: 'Asia/Shanghai', locale: 'zh-CN' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const open = async (url) => {
    await page.goto(url || `${origin}${BASE_PATH}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForSelector('.pick', { timeout: 30000 });
    await page.waitForTimeout(120);
  };
  const snap = {};

  if (name === 'default') {
    await open();
    Object.assign(snap, await capturePage(page, origin));
    snap.modalText = await captureModal(page, origin);
    snap.exportJson = await captureExport(page, origin);
    Object.assign(snap, await capturePage(page, origin)); // 导出/弹窗后状态应不变
  } else if (name === 'profile_custom') {
    await open();
    for (const [id, v] of [['parkHome', 300], ['parkWork', 0], ['parkTemp', 100], ['km', 2000], ['elec', 0.6], ['highway', 200], ['maintFee', 100], ['repairFee', 150], ['washFee', 80], ['plateFee', 500], ['chargerFee', 2000], ['surplus', 12000], ['margin', 20], ['energyActual', 0], ['insFirst', 0], ['insRenew', 0]]) await setVal(page, id, v);
    await page.waitForTimeout(100);
    Object.assign(snap, await capturePage(page, origin));
  } else if (name === 'profile_selects') {
    await open();
    await setVal(page, 'area', 'huanan');
    await setVal(page, 'habit', 'highway');
    await setVal(page, 'chargeCond', 'home');
    await setVal(page, 'seats', '5');
    await setVal(page, 'trip', 'weekly');
    await setVal(page, 'cityLimit', 'guangzhou');
    await page.waitForTimeout(100);
    Object.assign(snap, await capturePage(page, origin));
  } else if (name === 'budget_tight') {
    await open();
    await setVal(page, 'surplus', 3500);
    await setVal(page, 'margin', 15);
    await page.waitForTimeout(100);
    Object.assign(snap, await capturePage(page, origin));
  } else if (name === 'budget_high') {
    await open();
    await setVal(page, 'surplus', 30000);
    await setVal(page, 'margin', 5);
    await page.waitForTimeout(100);
    Object.assign(snap, await capturePage(page, origin));
  } else if (name === 'view_cumulative_log') {
    await open();
    await clickChip(page, '[data-view="cumulative"]');
    await clickChip(page, '[data-scale="log"]');
    Object.assign(snap, await capturePage(page, origin));
  } else if (name === 'net_ins_res_expect') {
    await open();
    await clickChip(page, '[data-insmode="monthly"]');
    await setVal(page, 'resRate', 40);
    await clickChip(page, '[data-view="net"]');
    await clickChip(page, '#toggleExpect');
    await setVal(page, 'budget', 10000);
    await page.waitForTimeout(100);
    Object.assign(snap, await capturePage(page, origin));
  } else if (name === 'battery_baas') {
    await open();
    await clickChip(page, '#brandRow .chip[data-brand="蔚来"]');
    await clickChip(page, '#seriesList .chip[data-series="nio|ec6"]');
    await clickChip(page, '#trimRows .chip[data-id="nio-ec6-base"]');
    await page.waitForTimeout(80);
    await page.evaluate(() => {
      const sel = document.querySelector('#picks .pick[data-id="nio-ec6-base"] select[data-battery]');
      if (!sel) throw new Error('golden: battery select missing');
      sel.value = 'baas';
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await page.waitForTimeout(120);
    Object.assign(snap, await capturePage(page, origin));
  } else if (name === 'manual_scheme') {
    await open();
    const hit = Object.entries(api.catalog || {}).flatMap(([bid, series]) => Object.entries(series || {}).flatMap(([sid, s]) => (s.models || []).filter((m) => !(m.schemes || []).length).map((m) => ({ bid, sid, mid: m.id }))))[0];
    if (!hit) throw new Error('golden: no no-scheme model');
    await clickChip(page, `#brandRow .chip[data-brand="全部"]`);
    // 用品牌过滤，确保系列芯片可见
    const brandName = (api.brands || []).find((b) => b.id === hit.bid).name;
    await clickChip(page, `#brandRow .chip[data-brand="${brandName}"]`);
    await clickChip(page, `#seriesList .chip[data-series="${hit.bid}|${hit.sid}"]`);
    await clickChip(page, `#trimRows .chip[data-id="${hit.mid}"]`);
    await page.waitForTimeout(80);
    const ok = await page.evaluate((mid) => {
      const card = document.querySelector(`#picks .pick[data-id="${mid}"]`);
      if (!card) return 'no card';
      const tg = card.querySelector('[data-manual-toggle]');
      if (!tg) return 'no toggle';
      tg.click();
      const form = document.querySelector(`#picks .manual-form[data-manual-form="${mid}"]`);
      if (!form) return 'no form';
      form.querySelector('[name="name"]').value = 'golden 手动方案';
      form.querySelector('[name="down"]').value = '0';
      form.querySelector('[name="term"]').value = '60';
      form.querySelector('[name="tail"]').value = '0';
      form.querySelector('.mf-from').value = '1';
      form.querySelector('.mf-to').value = '60';
      form.querySelector('.mf-m').value = '2000';
      form.querySelector('.mf-save').click();
      return 'ok';
    }, hit.mid);
    if (ok !== 'ok') throw new Error('golden manual_scheme: ' + ok);
    await page.waitForTimeout(120);
    Object.assign(snap, await capturePage(page, origin));
  } else if (name === 'deeplink') {
    await open();
    const exp = await captureExport(page, origin);
    const rawUrl = exp.data && exp.data.reproduce_url;
    if (!rawUrl) throw new Error('golden: no reproduce_url');
    const url = rawUrl.replace('http://<ORIGIN>', origin);
    await ctx.close();
    return await runDeepLink(browser, url, origin);
  } else {
    throw new Error('golden: unknown scenario ' + name);
  }

  snap.errors = errors;
  await ctx.close();
  return snap;
}

async function runDeepLink(browser, url, origin) {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, acceptDownloads: true, timezoneId: 'Asia/Shanghai', locale: 'zh-CN' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForSelector('.pick', { timeout: 30000 });
  await page.waitForTimeout(150);
  const snap = await capturePage(page, origin);
  snap.errors = errors;
  await ctx.close();
  return snap;
}

const SCENARIOS = ['default', 'profile_custom', 'profile_selects', 'budget_tight', 'budget_high', 'view_cumulative_log', 'net_ins_res_expect', 'battery_baas', 'manual_scheme', 'deeplink'];

function diffJson(a, b, p, out) {
  if (out.length >= 20) return;
  if (a === b) return;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') {
    out.push(`${p}: ${JSON.stringify(a)?.slice(0, 160)} !== ${JSON.stringify(b)?.slice(0, 160)}`);
    return;
  }
  if (Array.isArray(a) !== Array.isArray(b)) { out.push(`${p}: array/object mismatch`); return; }
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) diffJson(a[k], b[k], `${p}.${k}`, out);
}

(async () => {
  if (!fs.existsSync(path.join(PUBLIC, 'vibecoding', 'car-finance', 'index.json'))) {
    console.error(`golden: 未找到 ${path.join(PUBLIC, 'vibecoding', 'car-finance', 'index.json')}，请先执行 hugo 构建`);
    process.exit(2);
  }
  const api = JSON.parse(fs.readFileSync(path.join(PUBLIC, 'vibecoding', 'car-finance', 'index.json'), 'utf8'));
  const srv = await startServer();
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined });
  const result = { version: 1, scenarios: {} };
  let failed = 0;
  try {
    for (const name of SCENARIOS) {
      result.scenarios[name] = await runScenario(browser, srv, api, name);
    }
  } finally {
    await browser.close();
    srv.close();
  }
  if (UPDATE) {
    fs.mkdirSync(path.dirname(GOLDEN_PATH), { recursive: true });
    fs.writeFileSync(GOLDEN_PATH, JSON.stringify(result, null, 1), 'utf8');
    console.log(`golden: baseline written (${SCENARIOS.length} scenarios, ${fs.statSync(GOLDEN_PATH).size} bytes) -> ${GOLDEN_PATH}`);
    process.exit(0);
  }
  if (!fs.existsSync(GOLDEN_PATH)) { console.error('golden: missing baseline; run with --update first'); process.exit(2); }
  const base = JSON.parse(fs.readFileSync(GOLDEN_PATH, 'utf8'));
  for (const name of SCENARIOS) {
    const diffs = [];
    diffJson(base.scenarios[name], result.scenarios[name], name, diffs);
    if (diffs.length) { failed++; console.log(`FAIL  ${name}`); diffs.forEach((d) => console.log('      ' + d)); }
    else console.log(`PASS  ${name}`);
  }
  console.log(failed ? `\ngolden: ${failed} scenario(s) differ` : `\ngolden: all ${SCENARIOS.length} scenarios match baseline`);
  process.exit(failed ? 1 : 0);
})();
