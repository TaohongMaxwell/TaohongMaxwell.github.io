// car-finance 前端冒烟测试（构建后：node scripts/car-finance/smoke.cjs [public 目录]）
// 需要 Playwright 的 chromium：
//   - 本地：NODE_PATH="$(npm root -g)/@playwright/mcp/node_modules" node scripts/car-finance/smoke.cjs
//   - 可设 PLAYWRIGHT_CHROMIUM_EXECUTABLE 指定浏览器可执行文件
// 检查：页面可加载且无 console / page 报错；数据更新日期；默认 5 款；表 1 28 行 / 表 2 25 行含 C-IASI 与 C-NCAP 行；
// 对比视图「每月最低需要构成」5 行；车型卡片「查看明细」按钮 + 三段式弹窗（开/关/Esc/遮罩/焦点/inert）；
// 双口径推荐随预算重算；导出数据可下载为合法 JSON（三件事字段之和 = 每月最低需要）+ ?s= 复核链接还原；
// 本机记忆只保存与默认不同的方案；无官方方案车型可选中并手动填写方案；无 TXT 导出按钮；点击步骤导航立即高亮目标；
// 系列面板默认最多 3 行 + 上一页 / 下一页 / 展开全部 / 收起；图表不绘制逐月圆点；标尺浮窗实线实心点 / 虚线空心点；
// 国标符合：第 5 区顶部卡片（数量口径）+ 政策表「已选车型」7 列胶囊 + 弹窗国标符合段 + 随已选车型联动 + 保存图片。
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
      hasCiasi: !!Array.from(tbody('#basicTable')).find((tr) => tr.textContent.includes('碰撞安全（C-IASI 分指数）')),
      hasCncap: !!Array.from(tbody('#basicTable')).find((tr) => tr.textContent.includes('碰撞安全（C-NCAP 星级）')),
      hasChannel: !!Array.from(tbody('#basicTable')).find((tr) => tr.textContent.includes('销售渠道 / 价格 / 赠品') && tr.textContent.includes('直营 + 授权经销') && tr.textContent.includes('全国统一价')),
      exportBtn: !!q('#exportData'),
      exportTxt: !!q('#exportTxt'),
      toggleExpect: !!q('#toggleExpect'),
      navLinks: document.querySelectorAll('#cfcNav a[data-nav]').length,
      hasRequiredRow: !!Array.from(tbody('#financeTable')).find((tr) => tr.textContent.includes('每月最低需要')),
      partsRows: document.querySelectorAll('#partsView .parts-row').length,
      detailBtns: document.querySelectorAll('#picks [data-detail]').length,
      detailText: (q('#picks [data-detail]') || {}).textContent || '',
    };
  });

  check('无 console / page 报错', errors.length === 0, errors.join(' | '));
  check('数据更新日期 = ' + api.snapshot_date, info.meta === `数据更新于 ${api.snapshot_date}`, info.meta);
  check('默认 5 款已选车型', info.picks === 5, `picks=${info.picks}`);
  check('表 1 有 28 行数据且含「每月最低需要」行', info.table1 === 28 && info.hasRequiredRow, `rows=${info.table1} required=${info.hasRequiredRow}`);
  check('表 2 有 25 行数据且含 C-IASI / C-NCAP 行', info.table2 === 25 && info.hasCiasi && info.hasCncap, `rows=${info.table2} ciasi=${info.hasCiasi} cncap=${info.hasCncap}`);
  check('表 2 第 1 行显示销售渠道 / 价格 / 赠品标签', info.hasChannel, `hasChannel=${info.hasChannel}`);
  check('对比视图「每月最低需要构成」有 5 行堆叠条', info.partsRows === 5, `partsRows=${info.partsRows}`);

  // 构成图两条月供参考线：期望月供（设置值，取 state.monthlyBudget）与建议上限（算出值），各行同一 x 坐标（固定列宽对齐）
  const lineInfo = await page.evaluate(() => {
    const lefts = (s) => [...document.querySelectorAll(s)].map((el) => Math.round(el.getBoundingClientRect().left));
    const caps = lefts('#partsView .parts-cap');
    const exps = lefts('#partsView .parts-expect');
    const bars = lefts('#partsView .parts-bar');
    const legend = (document.querySelector('#partsView .parts-legend') || {}).textContent || '';
    const same = (a) => a.length > 0 && new Set(a).size === 1;
    return { ok: same(caps) && same(exps) && same(bars) && caps.length === exps.length && caps.length === bars.length && /期望月供/.test(legend) && /建议上限/.test(legend), detail: `caps=${[...new Set(caps)].join('/')} exps=${[...new Set(exps)].join('/')} bars=${[...new Set(bars)].join('/')}` };
  });
  check('构成图两条月供参考线（期望月供设置值 / 建议上限算出值）且各行对齐', lineInfo.ok, lineInfo.detail);
  check('车型卡片有「查看明细」按钮', info.detailBtns === 5 && info.detailText.trim() === '查看明细', `detailBtns=${info.detailBtns} text=${info.detailText.trim()}`);
  check('存在「导出数据」且无 TXT 导出', info.exportBtn && !info.exportTxt, `exportData=${info.exportBtn} exportTxt=${info.exportTxt}`);
  check('存在「隐藏期望月供」按钮', info.toggleExpect, '');
  check('浮窗步骤导航 6 项', info.navLinks === 6, `links=${info.navLinks}`);

  // 国标符合：第 5 区顶部卡片（数量口径，不写百分比）+ 政策表「已选车型」列（7 列，符合 / 不符合 / 未核实三组胶囊）
  const compPolicyCount = (api.policies || []).filter((p) => p.compliance === true).length;
  const nonStdPolicyCount = (api.policies || []).filter((p) => p.compliance !== true).length;
  const compCard = await page.evaluate((n) => {
    const rows = [...document.querySelectorAll('#policySummary .polpick')];
    const sums = rows.map((r) => r.textContent.replace(/\s+/g, ' ').trim());
    const heads = [...document.querySelectorAll('.poltable thead th')].map((x) => x.textContent.trim());
    const trs = [...document.querySelectorAll('#policyBody tr')];
    const pills = [...document.querySelectorAll('#policyBody .polpill')];
    const cells = trs.map((tr) => tr.querySelector('.polmodels'));
    const sumTxt = (document.getElementById('policySummary') || {}).textContent || '';
    return {
      rows: rows.length, sums, heads, trs: trs.length, cellsOk: trs.every((tr) => tr.children.length === 7),
      pills: pills.length, met: pills.filter((p) => p.classList.contains('met')).length,
      notMet: pills.filter((p) => p.classList.contains('not_met')).length,
      unverified: pills.filter((p) => p.classList.contains('unverified')).length,
      nonStd: cells.filter((c) => c && /不适用（政策）/.test(c.textContent)).length,
      neutralBadge: document.querySelectorAll('#policySummary .polpick .pick-badge.gate-neutral').length,
      overBadge: document.querySelectorAll('#policySummary .polpick .pick-badge.gate-over').length,
      count: (document.getElementById('policyCount') || {}).textContent,
      noPct: !/%/.test(sumTxt),
    };
  }, compPolicyCount);
  const compCountRe = new RegExp('符合 \\d+ ?/ ?' + compPolicyCount + ' 项');
  check('国标政策顶部卡片按已选车型列符合数量（无百分比）+ 政策表「已选车型」列 7 列胶囊',
    compCard.rows === info.picks && compCard.sums.some((s) => compCountRe.test(s)) && compCard.noPct
      && compCard.heads.length === 7 && compCard.heads[4] === '对普通人购车的影响' && compCard.heads[5] === '已选车型' && compCard.heads[6] === '来源'
      && compCard.trs === api.policies.length
      && compCard.cellsOk && compCard.pills > 0 && compCard.met > 0 && compCard.notMet > 0 && compCard.unverified > 0
      && compCard.nonStd === nonStdPolicyCount && compCard.count === String(api.policies.length)
      && compCard.neutralBadge > 0 && compCard.overBadge > 0,
    `rows=${compCard.rows} sum=${compCard.sums[2] || ''} heads=${compCard.heads.length} trs=${compCard.trs} pills=${compCard.pills}(met=${compCard.met},not_met=${compCard.notMet},un=${compCard.unverified}) nonStd=${compCard.nonStd} badges=${compCard.neutralBadge}/${compCard.overBadge}`);

  // 查看明细弹窗「4 国标符合」段：数量 + 12 项国标胶囊 + 可展开逐项依据
  const compModal = await page.evaluate((n) => {
    const btn = document.querySelector('#picks .pick[data-id="li-i6-rwd"] [data-detail]');
    if (!btn) return { ok: false, detail: 'li-i6-rwd not in default picks' };
    btn.click();
    const m = document.querySelector('.pickmodal');
    const open = !!(m && !m.hidden);
    const pills = m ? m.querySelectorAll('.pm-polpills .polpill').length : 0;
    const items = m ? m.querySelectorAll('.pm-polfold .pm-pollist li').length : 0;
    const sum = m ? ((m.querySelector('.pm-polsum') || {}).textContent || '').replace(/\s+/g, ' ').trim() : '';
    const hasSec = m ? [...m.querySelectorAll('.pm-sec')].some((s) => /国标符合/.test(s.textContent)) : false;
    const c = m && m.querySelector('.pm-close'); if (c) c.click();
    const closed = !m || m.hidden;
    const sumRe = new RegExp('符合 \\d+ / ' + n + ' 项');
    return { ok: open && closed && hasSec && pills === n && items === n && sumRe.test(sum), detail: `open=${open} closed=${closed} sec=${hasSec} pills=${pills}/${n} items=${items}/${n} sum=${sum.slice(0, 40)}` };
  }, compPolicyCount);
  check('查看明细弹窗含「国标符合」段（数量 + 国标胶囊 + 逐项依据）', compModal.ok, compModal.detail);

  // 国标符合卡片与政策表胶囊随已选车型实时联动（删一款后同步，再点「默认」恢复 5 款）
  const compSync = await page.evaluate(() => {
    const beforePicks = document.querySelectorAll('#picks .pick').length;
    const beforeRows = document.querySelectorAll('#policySummary .polpick').length;
    const del = document.querySelector('#picks .pick .delbtn');
    if (!del) return { ok: false, detail: 'no delbtn' };
    del.click();
    const afterPicks = document.querySelectorAll('#picks .pick').length;
    const afterRows = document.querySelectorAll('#policySummary .polpick').length;
    const def = document.getElementById('defaultSelected'); if (def) def.click();
    const restored = document.querySelectorAll('#picks .pick').length;
    const restoredRows = document.querySelectorAll('#policySummary .polpick').length;
    return { ok: beforeRows === beforePicks && afterPicks === beforePicks - 1 && afterRows === afterPicks && restored === 5 && restoredRows === 5, detail: `before=${beforePicks}/${beforeRows} after=${afterPicks}/${afterRows} restored=${restored}/${restoredRows}` };
  });
  check('国标符合卡片与政策表胶囊随已选车型实时联动', compSync.ok, compSync.detail);

  // 国标卡片可左右移动：与已选车型卡片、表 1 / 表 2 共用顺序（点国标卡片右移 → 四处一起变，随后移回还原）
  const compOrder = await page.evaluate(() => {
    const ids = () => ({
      picks: [...document.querySelectorAll('#picks .pick')].map((x) => x.dataset.id),
      polsum: [...document.querySelectorAll('#policySummary .polpick')].map((x) => x.dataset.id),
      t1: [...document.querySelectorAll('#financeTable thead .tblmove[data-move="-1"]')].map((b) => b.dataset.id),
      t2: [...document.querySelectorAll('#basicTable thead .tblmove[data-move="-1"]')].map((b) => b.dataset.id),
    });
    const before = ids();
    const row = document.querySelector('#policySummary .polpick');
    const btn = row && row.querySelector('.sortbtn[data-move="1"]');
    if (!row || !btn || before.picks.length < 2) return { ok: false, detail: 'no sort button' };
    btn.click();
    const mid = ids();
    const back = document.querySelector(`#policySummary .polpick[data-id="${before.picks[0]}"] .sortbtn[data-move="-1"]`);
    if (back) back.click();
    const after = ids();
    const moved = JSON.stringify(before.picks) !== JSON.stringify(mid.picks)
      && mid.picks[0] === before.picks[1] && mid.polsum[0] === before.picks[1] && mid.t1[0] === before.picks[1] && mid.t2[0] === before.picks[1]
      && JSON.stringify(mid.picks) === JSON.stringify(mid.polsum) && JSON.stringify(mid.picks) === JSON.stringify(mid.t1) && JSON.stringify(mid.picks) === JSON.stringify(mid.t2);
    const restored = JSON.stringify(after.picks) === JSON.stringify(before.picks) && JSON.stringify(after.polsum) === JSON.stringify(before.polsum);
    return { ok: moved && restored, detail: `before=${before.picks.join(',')} mid=${mid.picks.join(',')} restored=${restored}` };
  });
  check('国标卡片左右移动与已选车型卡片、表 1、表 2 绑定同一顺序', compOrder.ok, compOrder.detail);

  // 查看明细弹窗「保存为图片」：新增国标符合段不破坏 Canvas 导出
  await page.evaluate(() => { const b = document.querySelector('#picks .pick[data-id="li-i6-rwd"] [data-detail]'); if (b) b.click(); });
  const [pngDl] = await Promise.all([
    page.waitForEvent('download', { timeout: 10000 }).catch(() => null),
    page.click('#pmPng'),
  ]);
  const pngName = pngDl ? pngDl.suggestedFilename() : '';
  await page.evaluate(() => { const c = document.querySelector('.pickmodal .pm-close'); if (c) c.click(); });
  check('查看明细弹窗「保存为图片」仍可输出 PNG（含国标符合段）', !!pngDl && /\.png$/.test(pngName), pngName || 'no download');

  // 导出数据：触发下载并校验 JSON
  let exportJson = null;
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 10000 }).catch(() => null),
    page.click('#exportData'),
  ]);
  if (!download) check('点击「导出数据」触发下载', false, 'no download event');
  else {
    const buf = fs.readFileSync(await download.path(), 'utf8');
    let j = null; try { j = JSON.parse(buf); } catch (e) {}
    exportJson = j;
    check('导出文件为合法 JSON 且含 5 款车型', !!(j && Array.isArray(j.models) && j.models.length === 5), download.suggestedFilename());
    const r0 = j && j.models[0] && j.models[0].results;
    const sumOk = !!(r0 && Math.abs(r0.monthly_loan + r0.monthly_fixed + r0.monthly_variable - r0.monthly_min_required) < 0.01);
    check('导出结果含三件事字段且 车本身月供+固定+浮动 = 每月最低需要',
      !!(r0 && typeof r0.monthly_loan === 'number' && typeof r0.monthly_fixed === 'number' && typeof r0.monthly_variable === 'number' && typeof r0.monthly_min_required === 'number' && sumOk),
      r0 ? `loan=${r0.monthly_loan} fixed=${r0.monthly_fixed} variable=${r0.monthly_variable} required=${r0.monthly_min_required}` : '');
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

  // 查看明细弹窗：点击卡片「查看明细」打开三段式卡片弹窗（每月三件事 / 提车一次性 / 5 年总账），可关闭
  const modalOk = await page.evaluate(() => {
    const btn = document.querySelector('#picks [data-detail]');
    if (!btn) return { ok: false, detail: 'no button' };
    btn.click();
    const m = document.querySelector('.pickmodal');
    const open = !!(m && !m.hidden);
    const parts = document.querySelectorAll('#pmBody .pm-part').length;
    const tiles = document.querySelectorAll('#pmBody .pm-tile').length;
    const eq = document.querySelectorAll('#pmBody .pm-eq-item').length;
    const hero = !!document.querySelector('#pmBody .pm-big');
    const dateRe = /数据更新于 \d{4}-\d{2}-\d{2} · 查询日期 \d{4}-\d{2}-\d{2}/;
    const headTime = (document.querySelector('#pmSub .pm-time') || {}).textContent || '';
    const footTime = (document.getElementById('pmFootNote') || {}).textContent || '';
    const dateOnly = !/\d{2}:\d{2}/.test(headTime + footTime);
    const timeOk = dateRe.test(headTime) && dateRe.test(footTime) && dateOnly;
    if (m) { const c = m.querySelector('.pm-close'); if (c) c.click(); }
    const closed = !m || m.hidden;
    return { ok: open && closed && hero && parts === 3 && tiles >= 5 && eq === 3 && timeOk, detail: `open=${open} closed=${closed} hero=${hero} parts=${parts} tiles=${tiles} eq=${eq} timeOk=${timeOk} head=${headTime.trim()}` };
  });
  check('点击「查看明细」打开三段式卡片弹窗（含数据更新日期 + 查询日期，只写日期）并可关闭', modalOk.ok, modalOk.detail);

  // 弹窗交互：打开后焦点进弹窗 + 背景 .wrap inert + 页面滚动锁（只有卡片面板可滚动）；Esc 关闭并归还焦点
  const yBeforeOpen = await page.evaluate(() => window.scrollY);
  await page.click('#picks [data-detail]');
  await page.waitForSelector('.pickmodal:not([hidden])', { timeout: 5000 });
  const opened = await page.evaluate(() => {
    const m = document.querySelector('.pickmodal');
    const p = m.querySelector('.pickpanel');
    const evBackdrop = new WheelEvent('wheel', { bubbles: true, cancelable: true });
    m.dispatchEvent(evBackdrop);
    const evPanel = new WheelEvent('wheel', { bubbles: true, cancelable: true });
    p.dispatchEvent(evPanel);
    return {
      focusInModal: !!(document.activeElement && document.activeElement.closest && document.activeElement.closest('.pickmodal')),
      wrapInert: !!(document.querySelector('.cfc-page > .wrap') || {}).inert,
      bodyFixed: document.body.style.position === 'fixed',
      htmlLocked: document.documentElement.classList.contains('cfc-scroll-lock'),
      backdropBlocked: evBackdrop.defaultPrevented,
      panelAllowed: !evPanel.defaultPrevented,
      panelScrollable: p.scrollHeight > p.clientHeight,
    };
  });
  await page.keyboard.press('Escape');
  const escRes = await page.evaluate(() => {
    const m = document.querySelector('.pickmodal');
    const ae = document.activeElement;
    return {
      hidden: !m || m.hidden,
      focusBack: !!(ae && ae.matches && ae.matches('#picks [data-detail]')),
      wrapInert: !!(document.querySelector('.cfc-page > .wrap') || {}).inert,
      bodyRestored: document.body.style.position === '',
      htmlUnlocked: !document.documentElement.classList.contains('cfc-scroll-lock'),
      scrollY: window.scrollY,
    };
  });
  const scrollOk = opened.bodyFixed && opened.htmlLocked && opened.backdropBlocked && opened.panelAllowed && escRes.bodyRestored && escRes.htmlUnlocked && Math.abs(escRes.scrollY - yBeforeOpen) < 2;
  check('弹窗打开：焦点进弹窗 + 背景 inert + 页面滚动锁（仅卡片内部滚动，遮罩滚轮被拦截）；Esc 关闭后焦点回按钮、解除 inert 并恢复滚动位置',
    opened.focusInModal && opened.wrapInert && scrollOk && escRes.hidden && escRes.focusBack && !escRes.wrapInert,
    `focusIn=${opened.focusInModal} inertOpen=${opened.wrapInert} locked=${opened.bodyFixed}/${opened.htmlLocked} backdropBlocked=${opened.backdropBlocked} panelAllowed=${opened.panelAllowed} panelScrollable=${opened.panelScrollable} hidden=${escRes.hidden} focusBack=${escRes.focusBack} restored=${escRes.bodyRestored}/${escRes.htmlUnlocked} scrollY=${yBeforeOpen}->${escRes.scrollY}`);

  await page.click('#picks [data-detail]');
  await page.waitForSelector('.pickmodal:not([hidden])', { timeout: 5000 });
  await page.mouse.click(4, 4); // 点遮罩（.pickmodal 全屏覆盖层左上角 padding 区）
  await page.waitForTimeout(120);
  const backdropClosed = await page.evaluate(() => { const m = document.querySelector('.pickmodal'); return !m || m.hidden; });
  check('点击弹窗遮罩可关闭', backdropClosed, `closed=${backdropClosed}`);

  // 双口径推荐随预算重算：调高月稳定结余 → 该车型默认从「推荐·月供压力最小」切到「推荐·钱最少」；恢复结余后还原
  const recRecompute = await page.evaluate(() => {
    const pickCard = [...document.querySelectorAll('#picks .pick')].find((p) => {
      const sel = p.querySelector('select[data-id]');
      if (!sel || !sel.selectedOptions[0]) return false;
      const opts = [...sel.options].map((o) => o.textContent);
      return opts.some((t) => t.includes('推荐·钱最少')) && sel.selectedOptions[0].textContent.includes('推荐·月供压力最小');
    });
    if (!pickCard) return { ok: false, detail: 'no dual-recommendation model among default picks' };
    const id = pickCard.dataset.id;
    const before = pickCard.querySelector('select[data-id]').value;
    const sp = document.getElementById('surplus');
    sp.value = '100000'; sp.dispatchEvent(new Event('input', { bubbles: true }));
    const sel2 = document.querySelector(`#picks .pick[data-id="${id}"] select[data-id]`);
    const afterTxt = sel2 && sel2.selectedOptions[0] ? sel2.selectedOptions[0].textContent : '';
    const after = sel2 ? sel2.value : '';
    sp.value = '6000'; sp.dispatchEvent(new Event('input', { bubbles: true }));
    const sel3 = document.querySelector(`#picks .pick[data-id="${id}"] select[data-id]`);
    const restored = sel3 ? sel3.value : '';
    return { ok: after !== before && afterTxt.includes('推荐·钱最少') && restored === before, detail: `id=${id} before=${before} after=${after} afterTxt=${afterTxt} restored=${restored}` };
  });
  check('双口径推荐随预算重算（调高结余→默认切到钱最少；恢复后还原）', recRecompute.ok, recRecompute.detail);

  // ?s= 复核链接：在新上下文打开导出的 reproduce_url，应还原同一组已选车型（顺序一致）
  if (exportJson && exportJson.data && exportJson.data.reproduce_url) {
    const ctx2 = await browser.newContext({ viewport: { width: 1366, height: 900 } });
    const p2 = await ctx2.newPage();
    try {
      await p2.goto(exportJson.data.reproduce_url, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await p2.waitForSelector('.pick', { timeout: 30000 });
      const ids = await p2.evaluate(() => [...document.querySelectorAll('.pick')].map((x) => x.dataset.id));
      const want = exportJson.models.map((m) => m.id);
      check('?s= 复核链接打开可还原同一组已选车型（顺序一致）', JSON.stringify(ids) === JSON.stringify(want), `got=${ids.join(',')}`);
    } catch (e) {
      check('?s= 复核链接打开可还原同一组已选车型（顺序一致）', false, String(e).slice(0, 120));
    } finally {
      await ctx2.close();
    }
  } else check('?s= 复核链接打开可还原同一组已选车型（顺序一致）', false, 'no reproduce_url in export');

  // 本机记忆只保存与默认不同的方案：初始 schemes 为空；手动切换方案后只记录该车型；恢复默认后移除
  const memOk = await page.evaluate(() => {
    const read = () => { try { return JSON.parse(localStorage.getItem('cfc-selection') || '{}'); } catch (e) { return {}; } };
    const beforeKeys = Object.keys(read().schemes || {});
    const sel = [...document.querySelectorAll('#picks select[data-id]')].find((s) => s.options.length > 1);
    if (!sel) return { ok: false, detail: 'no multi-scheme select' };
    const id = sel.dataset.id, orig = sel.value;
    const other = [...sel.options].find((o) => o.value !== orig);
    sel.value = other.value; sel.dispatchEvent(new Event('change', { bubbles: true }));
    const keys1 = Object.keys(read().schemes || {});
    const sel2 = document.querySelector(`#picks select[data-id="${id}"]`);
    if (sel2) { sel2.value = orig; sel2.dispatchEvent(new Event('change', { bubbles: true })); }
    const keys2 = Object.keys(read().schemes || {});
    return { ok: beforeKeys.length === 0 && keys1.length === 1 && keys1[0] === id && keys2.length === 0, detail: `before=${beforeKeys.length} afterPick=${keys1.join(',')} restored=${keys2.length}` };
  });
  check('本机记忆只保存与默认不同的方案（切换后记录、恢复默认后移除）', memOk.ok, memOk.detail);

  // 无官方方案车型：通过系列芯片选中 → 卡片显示待填方案 → 手动填写分段方案并保存 → 参与对比（构成图 +1 行）
  const catalogSeries = Object.values(api.catalog || {}).flatMap((b) => Object.entries(b || {}));
  const noSchemeHit = catalogSeries.flatMap(([seriesId, s]) => (s.models || []).filter((m) => !(m.schemes || []).length).map((m) => ({ seriesId, model: m })))[0];
  if (!noSchemeHit) check('无官方方案车型可选中并手动填写方案', false, 'no no-scheme model in data');
  else {
    const brandId = Object.keys(api.catalog).find((bid) => api.catalog[bid][noSchemeHit.seriesId]);
    const seriesKey = `${brandId}|${noSchemeHit.seriesId}`;
    const clicked = await page.evaluate(({ seriesKey, mid }) => {
      const sc = document.querySelector(`#seriesList .chip[data-series="${seriesKey}"]`);
      if (sc) sc.click();
      const tc = document.querySelector(`#trimRows .chip[data-id="${mid}"]`);
      if (!tc) return { ok: false, detail: 'chip not found' };
      tc.click();
      return { ok: true };
    }, { seriesKey, mid: noSchemeHit.model.id });
    if (!clicked.ok) check('无官方方案车型可选中并手动填写方案', false, clicked.detail);
    else {
      const manualOk = await page.evaluate((mid) => {
        const card = document.querySelector(`#picks .pick[data-id="${mid}"]`);
        if (!card) return { ok: false, detail: 'card not rendered' };
        const isNoScheme = card.classList.contains('pick-noscheme');
        const tg = card.querySelector('[data-manual-toggle]');
        if (!tg) return { ok: false, detail: 'no manual toggle' };
        tg.click();
        const form = document.querySelector(`#picks .manual-form[data-manual-form="${mid}"]`);
        if (!form) return { ok: false, detail: 'no manual form' };
        form.querySelector('[name="name"]').value = 'smoke 手动方案';
        form.querySelector('[name="down"]').value = '0';
        form.querySelector('[name="term"]').value = '60';
        form.querySelector('[name="tail"]').value = '0';
        form.querySelector('.mf-from').value = '1';
        form.querySelector('.mf-to').value = '60';
        form.querySelector('.mf-m').value = '2000';
        form.querySelector('.mf-save').click();
        const sel = document.querySelector(`#picks .pick[data-id="${mid}"] select[data-id]`);
        const txt = sel && sel.selectedOptions[0] ? sel.selectedOptions[0].textContent : '';
        const partsRows = document.querySelectorAll('#partsView .parts-row').length;
        return { ok: isNoScheme && !!sel && txt.includes('smoke 手动方案') && partsRows === 6, detail: `noScheme=${isNoScheme} sel=${!!sel} txt=${txt} partsRows=${partsRows}` };
      }, noSchemeHit.model.id);
      check('无官方方案车型可选中并手动填写方案', manualOk.ok, manualOk.detail);
    }
  }

  // 排序：厂商按销量合计降序；系列按首字母（同厂商相邻）；配置按价格升序
  const brandChips = await page.evaluate(() => [...document.querySelectorAll('#brandRow .chip')].filter((c) => c.dataset.brand && c.dataset.brand !== '全部').map((c) => c.dataset.brand));
  const brandTotals = new Map();
  for (const b of api.brands || []) brandTotals.set(b.name, 0);
  for (const bid of Object.keys(api.catalog || {})) {
    const brand = (api.brands || []).find((b) => b.id === bid);
    if (!brand) continue;
    let sum = 0;
    for (const sid of Object.keys(api.catalog[bid] || {})) sum += Number((api.catalog[bid][sid] || {}).sales) || 0;
    brandTotals.set(brand.name, sum);
  }
  const expectedBrands = (api.brands || []).map((b) => b.name).slice().sort((a, b) => (brandTotals.get(b) || 0) - (brandTotals.get(a) || 0));
  check('厂商按销量合计降序排序', JSON.stringify(brandChips) === JSON.stringify(expectedBrands), `got=${brandChips.join(',')}`);

  const sortCheck = await page.evaluate(() => {
    const bchip = document.querySelector('#brandRow .chip[data-brand="小米"]');
    if (bchip) bchip.click();
    const series = [...document.querySelectorAll('#seriesList .chip')].map((c) => c.textContent.split(' · ')[0].trim());
    const su7 = [...document.querySelectorAll('#seriesList .chip')].find((c) => c.textContent.split(' · ')[0].trim() === 'SU7');
    if (su7) su7.click();
    const trims = [...document.querySelectorAll('#trimRows .chip')].map((c) => c.textContent);
    const allChip = document.querySelector('#brandRow .chip[data-brand="全部"]');
    if (allChip) allChip.click();
    return { series, trims };
  });
  const zhCmp = (a, b) => a.localeCompare(b, 'zh-Hans-CN');
  const expectedSeries = ['SU7', 'SU7 Ultra', 'YU7', '澎程N70', '澎程N90'].slice().sort(zhCmp);
  const seriesOk = JSON.stringify(sortCheck.series) === JSON.stringify(expectedSeries);
  const trimPrices = sortCheck.trims.map((t) => { const m = t.match(/·\s*([0-9.]+)万/); return m ? Number(m[1]) : NaN; });
  const trimOk = trimPrices.length > 0 && trimPrices.every((v, i) => i === 0 || trimPrices[i - 1] <= v);
  check('系列按首字母（拼音）排序、配置按价格升序', seriesOk && trimOk, `series=${sortCheck.series.join('|')} trimPrices=${trimPrices.join(',')}`);

  // 系列面板：默认最多 3 行 + 上一页 / 下一页翻页 + 展开全部 / 收起
  const pagerCheck = await page.evaluate(() => {
    const stat = () => {
      const chips = [...document.querySelectorAll('#seriesList .chip')];
      const vis = chips.filter((c) => !c.classList.contains('pg-hide'));
      const rows = new Set(vis.map((c) => Math.round(c.offsetTop))).size;
      const pg = document.querySelector('#seriesPager');
      return {
        total: chips.length, visible: vis.length, rows,
        first: vis[0] ? vis[0].dataset.series : null,
        text: pg ? pg.textContent : '',
        next: !!pg && !!pg.querySelector('[data-pg="next"]:not([disabled])'),
        prevDisabled: !!pg && !!pg.querySelector('[data-pg="prev"][disabled]'),
        expand: !!pg && !!pg.querySelector('[data-pg="expand"]'),
      };
    };
    const s0 = stat();
    const nextBtn = document.querySelector('#seriesPager [data-pg="next"]');
    if (nextBtn) nextBtn.click();
    const s1 = stat();
    const expandBtn = document.querySelector('#seriesPager [data-pg="expand"]');
    if (expandBtn) expandBtn.click();
    const s2 = stat();
    const collapseBtn = document.querySelector('#seriesPager [data-pg="collapse"]');
    if (collapseBtn) collapseBtn.click();
    const s3 = stat();
    return { s0, s1, s2, s3 };
  });
  const pagerOk = pagerCheck.s0.rows > 0 && pagerCheck.s0.rows <= 3 && pagerCheck.s0.visible < pagerCheck.s0.total
    && pagerCheck.s0.next && pagerCheck.s0.prevDisabled && pagerCheck.s0.expand && /第 1 \/ \d+ 页/.test(pagerCheck.s0.text)
    && pagerCheck.s1.first !== pagerCheck.s0.first && pagerCheck.s1.rows > 0 && pagerCheck.s1.rows <= 3 && /第 2 \/ \d+ 页/.test(pagerCheck.s1.text)
    && pagerCheck.s2.visible === pagerCheck.s2.total && /收起/.test(pagerCheck.s2.text)
    && pagerCheck.s3.rows > 0 && pagerCheck.s3.rows <= 3 && pagerCheck.s3.visible < pagerCheck.s3.total;
  check('系列面板默认最多 3 行 + 下一页 / 展开全部 / 收起', pagerOk,
    `rows=${pagerCheck.s0.rows} vis=${pagerCheck.s0.visible}/${pagerCheck.s0.total} p2=${pagerCheck.s1.first}(${pagerCheck.s1.rows}行) expanded=${pagerCheck.s2.visible}/${pagerCheck.s2.total} collapsed=${pagerCheck.s3.rows}行`);

  // 图表不绘制逐月圆点（只保留实线 / 虚线）；标尺浮窗按所在线段用实心点（实线 / 贷款期内）或空心点（虚线 / 已还完车贷）
  const lineDotCheck = await page.evaluate(() => {
    const svg = document.getElementById('chart');
    const circles = svg.querySelectorAll('circle').length;
    const hit = document.getElementById('hit');
    const r = svg.getBoundingClientRect();
    const vb = svg.viewBox.baseVal;
    const hx = Number(hit.getAttribute('x')), hw = Number(hit.getAttribute('width'));
    const hy = Number(hit.getAttribute('y')), hh = Number(hit.getAttribute('height'));
    const cy = r.top + (hy + hh / 2) / vb.height * r.height;
    const cxOf = (px) => r.left + (px / vb.width) * r.width;
    const tip = document.getElementById('tip');
    const read = () => {
      const dots = [...tip.querySelectorAll('.tipdot')];
      return {
        shown: tip.style.display !== 'none',
        title: (tip.querySelector('b') || {}).textContent || '',
        total: dots.length,
        solid: dots.filter((d) => d.classList.contains('solid')).length,
        hollow: dots.filter((d) => d.classList.contains('hollow')).length,
      };
    };
    hit.dispatchEvent(new MouseEvent('mousemove', { clientX: cxOf(hx + 0.5), clientY: cy, bubbles: true }));
    const m0 = read();
    hit.dispatchEvent(new MouseEvent('mousemove', { clientX: cxOf(hx + hw - 0.5), clientY: cy, bubbles: true }));
    const mEnd = read();
    hit.dispatchEvent(new MouseEvent('click', { clientX: cxOf(hx + hw - 0.5), clientY: cy, bubbles: true }));
    const pinned = read();
    const pinLine = !!svg.querySelector('.pinline');
    hit.dispatchEvent(new MouseEvent('click', { clientX: cxOf(hx + hw - 0.5), clientY: cy, bubbles: true }));
    hit.dispatchEvent(new MouseEvent('mouseleave', { bubbles: true }));
    return { circles, m0, mEnd, pinned, pinLine };
  });
  const lineDotOk = lineDotCheck.circles === 0
    && lineDotCheck.m0.shown && lineDotCheck.m0.total > 0 && lineDotCheck.m0.solid === lineDotCheck.m0.total
    && lineDotCheck.mEnd.shown && lineDotCheck.mEnd.total > 0 && lineDotCheck.mEnd.hollow === lineDotCheck.mEnd.total
    && lineDotCheck.pinned.shown && lineDotCheck.pinned.hollow === lineDotCheck.pinned.total && lineDotCheck.pinLine;
  check('图表无圆点；浮窗实线实心点 / 虚线空心点（悬停 + 固定标尺）', lineDotOk,
    `circles=${lineDotCheck.circles} m0=${lineDotCheck.m0.solid}/${lineDotCheck.m0.total}(${lineDotCheck.m0.title}) end=${lineDotCheck.mEnd.hollow}/${lineDotCheck.mEnd.total}(${lineDotCheck.mEnd.title}) pinned=${lineDotCheck.pinned.hollow}/${lineDotCheck.pinned.total}`);

  await browser.close();
  srv.close();

  const failed = results.filter((r) => !r.ok);
  for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? '  [' + r.detail + ']' : ''}`);
  if (failed.length) { console.log(`\n${failed.length} 项失败`); process.exit(1); }
  console.log(`\n全部通过（${results.length} 项）`);
})().catch((e) => { console.error(e); process.exit(1); });
