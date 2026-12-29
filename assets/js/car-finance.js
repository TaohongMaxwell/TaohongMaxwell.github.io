(() => {
'use strict';
// HTML 转义：所有来自数据 API 的文本都应视为不可信输入，进 innerHTML / 属性前必须 esc()
function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
// 数据 API 加载：同目录 index.json（后端 = Hugo 由 data/car-finance/ 生成的静态 JSON）；失败显示错误 + 重试
const DATA_STATE_EL = document.getElementById('cfcDataState');
const API_URL = (document.querySelector('.cfc-page') && document.querySelector('.cfc-page').dataset.api) || 'index.json';
function setDataState(html, isError) {
  if (!DATA_STATE_EL) return;
  DATA_STATE_EL.hidden = false;
  DATA_STATE_EL.classList.toggle('error', !!isError);
  DATA_STATE_EL.innerHTML = html;
}
function hideDataState() { if (DATA_STATE_EL) DATA_STATE_EL.hidden = true; }
function showDataError(err) {
  const msg = err && err.message ? err.message : '未知错误';
  setDataState(`<span>数据加载失败：${esc(msg)}。</span> <button type="button" class="cfc-retry" id="cfcRetry">重试</button>`, true);
  const btn = document.getElementById('cfcRetry');
  if (btn) btn.onclick = () => { loadAndRun(); };
}
async function loadAndRun() {
  setDataState('<span>数据加载中…</span>', false);
  if (!window.CarFinanceData || typeof window.CarFinanceData.load !== 'function') {
    showDataError(new Error('数据访问层脚本 car-finance-data.js 未加载'));
    return;
  }
  try {
    const data = await window.CarFinanceData.load(API_URL);
    hideDataState();
    run(data);
  } catch (err) {
    showDataError(err);
  }
}

function run(DATA) {
const COLORS = ['#2563eb','#f59e0b','#10b981','#8b5cf6','#ec4899','#06b6d4','#f97316','#6366f1','#14b8a6','#e11d48'];
const BASE_MONTHS = 60;
let HORIZON = 72;
const CFG_KEYS = ['parkHome','parkWork','parkTemp','km','area','province','habit','elec','highway','maintFee','repairFee','washFee','plateFee','chargerFee','incTax','incIns','surplus','margin','chargeCond','seats','trip','cityLimit','energyActual','insFirst','insRenew'];
// 清理已废弃的旧本地键（口径已改：地区改为 area、达成率由地区×出行习惯自动算、保养/修车/洗车拆分），避免旧值残留被误用
const STALE_KEYS = ['region','rangeRate','maintTotal','parkFixed','tireLife','batterySwap','wash','maintenance','repair','repairOn','misc','maint','tire','wide'];
try { STALE_KEYS.forEach(k => localStorage.removeItem('cfc-' + k)); } catch (e) {}
// 用车地区：先选大区、再选省份；续航达成率最终按省份匹配（省份 → 冬季气温档位）。
// 每档 { city, highway } 单位 %：CLTC 实际占比（城区为主 / 高速为主）。
// 分档依据各省会 1 月平均气温：粤桂琼 ≥10℃ 最高；长江流域及南方湿冷 3–9℃ 中间档；
// 京津冀鲁豫陕 -3–3℃ 再低一档；晋蒙辽吉黑甘青宁新藏 ≤-4℃ 严寒最低。同一大区内省份可跨档（如山东 70 / 江苏 75）。
const RANGE_TIERS = {
  warm: { city: 80, highway: 65 },
  mild: { city: 75, highway: 60 },
  cold: { city: 70, highway: 55 },
  severe: { city: 65, highway: 50 }
};
// 大区 → 省份（31 个省级行政区；省份 id 写入 localStorage `cfc-province`，是实际生效的输入值）
const PROVINCES = [
  { id: 'guangdong', name: '广东', area: 'huanan', tier: 'warm' },
  { id: 'guangxi', name: '广西', area: 'huanan', tier: 'warm' },
  { id: 'hainan', name: '海南', area: 'huanan', tier: 'warm' },
  { id: 'shanghai', name: '上海', area: 'huadong', tier: 'mild' },
  { id: 'jiangsu', name: '江苏', area: 'huadong', tier: 'mild' },
  { id: 'zhejiang', name: '浙江', area: 'huadong', tier: 'mild' },
  { id: 'anhui', name: '安徽', area: 'huadong', tier: 'mild' },
  { id: 'fujian', name: '福建', area: 'huadong', tier: 'mild' },
  { id: 'jiangxi', name: '江西', area: 'huadong', tier: 'mild' },
  { id: 'shandong', name: '山东', area: 'huadong', tier: 'cold' },
  { id: 'hubei', name: '湖北', area: 'huazhong', tier: 'mild' },
  { id: 'hunan', name: '湖南', area: 'huazhong', tier: 'mild' },
  { id: 'henan', name: '河南', area: 'huazhong', tier: 'cold' },
  { id: 'beijing', name: '北京', area: 'huabei', tier: 'cold' },
  { id: 'tianjin', name: '天津', area: 'huabei', tier: 'cold' },
  { id: 'hebei', name: '河北', area: 'huabei', tier: 'cold' },
  { id: 'shanxi', name: '山西', area: 'huabei', tier: 'severe' },
  { id: 'neimenggu', name: '内蒙古', area: 'huabei', tier: 'severe' },
  { id: 'liaoning', name: '辽宁', area: 'dongbei', tier: 'severe' },
  { id: 'jilin', name: '吉林', area: 'dongbei', tier: 'severe' },
  { id: 'heilongjiang', name: '黑龙江', area: 'dongbei', tier: 'severe' },
  { id: 'chongqing', name: '重庆', area: 'xinan', tier: 'mild' },
  { id: 'sichuan', name: '四川', area: 'xinan', tier: 'mild' },
  { id: 'guizhou', name: '贵州', area: 'xinan', tier: 'mild' },
  { id: 'yunnan', name: '云南', area: 'xinan', tier: 'mild' },
  { id: 'xizang', name: '西藏', area: 'xinan', tier: 'severe' },
  { id: 'shaanxi', name: '陕西', area: 'xibei', tier: 'cold' },
  { id: 'gansu', name: '甘肃', area: 'xibei', tier: 'severe' },
  { id: 'qinghai', name: '青海', area: 'xibei', tier: 'severe' },
  { id: 'ningxia', name: '宁夏', area: 'xibei', tier: 'severe' },
  { id: 'xinjiang', name: '新疆', area: 'xibei', tier: 'severe' }
];
const DEFAULT_AREA = 'huadong';
const DEFAULT_PROVINCE = 'shanghai';
const provinceOf = id => PROVINCES.find(p => p.id === id);
const rangeRateOf = () => {
  const provEl = document.getElementById('province'), habitEl = document.getElementById('habit');
  const p = provinceOf(provEl ? provEl.value : DEFAULT_PROVINCE) || provinceOf(DEFAULT_PROVINCE);
  const t = RANGE_TIERS[p.tier] || RANGE_TIERS.mild;
  return habitEl && habitEl.value === 'highway' ? t.highway : t.city;
};
// 按大区重填省份下拉；preferred 在该大区内时选中它，否则选该大区第一个省份
function fillProvinceOptions(areaKey, preferred) {
  const sel = document.getElementById('province');
  if (!sel) return;
  const list = PROVINCES.filter(p => p.area === areaKey);
  sel.innerHTML = list.map(p => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join('');
  const pick = preferred && list.some(p => p.id === preferred) ? preferred : (list[0] ? list[0].id : '');
  if (pick) sel.value = pick;
}
// 轮胎成本随月里程自动估算：4 条 × 800 元，换胎周期按 4 万公里与 5 年（60 个月）先到者（默认非激烈驾驶）
const TIRE_SET_YUAN = 4 * 800, TIRE_LIFE_KM = 40000, TIRE_LIFE_MONTHS = 60;
const tireMonthly = km => {
  const k = Math.max(0, km);
  const months = k > 0 ? Math.min(TIRE_LIFE_MONTHS, TIRE_LIFE_KM / k) : TIRE_LIFE_MONTHS;
  return TIRE_SET_YUAN / months;
};
// 各价位畅销代表车型：初始选中与「默认」按钮共用 defaultIds()，
// 按 DATA.models 的 sales 字段在 PRICE_TIERS 五个价位档各选销量最高车系（同车系不重复；档内最低价在售配置）；销量随手动刷新更新，网页端不实时获取
const PRICE_TIERS = [[10,15],[15,20],[20,25],[25,35],[35,999]];
// 选车型第 2 区的价位筛选（按权益后裸车价）。边界按中文标签字面理解：10 万以内含 10 万；10–20 万为 10 万以上至 20 万（含）；
// 20–30 万为 20 万以上、不满 30 万；30 万及以上含 30 万。与 defaultIds 的五档无关。
const PRICE_RANGES = [
  { key: '全部', ok: () => true },
  { key: '10 万以内', ok: p => p <= 100000 },
  { key: '10–20 万', ok: p => p > 100000 && p <= 200000 },
  { key: '20–30 万', ok: p => p > 200000 && p < 300000 },
  { key: '30 万及以上', ok: p => p >= 300000 }
];
function defaultIds() {
  const used = new Set();
  const out = [];
  PRICE_TIERS.forEach(([lo, hi]) => {
    const tier = DATA.models.filter(m => m.price >= lo * 10000 && m.price < hi * 10000 && (m.schemes || []).length);
    const groups = new Map();
    tier.forEach(m => {
      const key = m.brand + '|' + m.series;
      const g = groups.get(key) || { key, sales: 0, items: [] };
      g.sales = Math.max(g.sales, m.sales || 0);
      g.items.push(m);
      groups.set(key, g);
    });
    // 排序与 scripts/car-finance/verify.py 的 defaultIds 镜像保持一致（销量 → 档内最低价 → 键名字典序兜底）
    const ranked = [...groups.values()].filter(g => g.sales > 0 && !used.has(g.key))
      .sort((a, b) => b.sales - a.sales || Math.min(...a.items.map(x => x.price)) - Math.min(...b.items.map(x => x.price)) || String(a.key).localeCompare(String(b.key)));
    if (!ranked.length) return;
    const pick = ranked[0];
    used.add(pick.key);
    out.push(pick.items.sort((a, b) => a.price - b.price)[0].id);
  });
  return out;
}
const DEFAULT_MONTHLY_BUDGET = 5000, DEFAULT_TOTAL_BUDGET = 250000, DEFAULT_RES_RATE = 35;
// ---------- 本机记忆 / 深链状态 / 手动金融方案（localStorage，不联网、不进发布数据） ----------
const LS_SELECTION = 'cfc-selection', LS_MANUAL = 'cfc-manualSchemes', LS_VIEW = 'cfc-view';
const MANUAL_PREFIX = 'manual:';
const lsGet = key => { try { const raw = localStorage.getItem(key); return raw == null ? null : JSON.parse(raw); } catch (e) { return null; } };
const lsSet = (key, val) => { try { localStorage.setItem(key, JSON.stringify(val)); return true; } catch (e) { return false; } };
const isPlainObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const pad2 = n => String(n).padStart(2, '0');
const dateStr = (d = new Date()) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
// 弹层（查看明细 / 放大图表）滚动锁：打开时固定 body 并保留原滚动位置，关闭后恢复；
// 只有弹窗卡片（.pickpanel / .zoompanel）内部可以上下滑动，背后的网页本身不滚动（含 iOS 触摸滚动）。
let pageScrollLock = null;
function lockPageScroll() {
  if (pageScrollLock) return;
  const y = window.scrollY || window.pageYOffset || 0;
  const sbw = window.innerWidth - document.documentElement.clientWidth;
  const body = document.body;
  const prev = { position: body.style.position, top: body.style.top, left: body.style.left, right: body.style.right, width: body.style.width, boxSizing: body.style.boxSizing, paddingRight: body.style.paddingRight };
  if (sbw > 0) body.style.paddingRight = sbw + 'px';
  body.style.position = 'fixed';
  body.style.top = `-${y}px`;
  body.style.left = '0';
  body.style.right = '0';
  body.style.width = '100%';
  body.style.boxSizing = 'border-box';
  document.documentElement.classList.add('cfc-scroll-lock');
  pageScrollLock = { y, prev };
}
function unlockPageScroll() {
  if (!pageScrollLock) return;
  const { y, prev } = pageScrollLock;
  pageScrollLock = null;
  const body = document.body;
  Object.keys(prev).forEach(k => { body.style[k] = prev[k]; });
  document.documentElement.classList.remove('cfc-scroll-lock');
  try { window.scrollTo({ top: y, left: 0, behavior: 'instant' }); } catch (e) { window.scrollTo(0, y); }
}
// 遮罩空白处的滚轮 / 触摸不滚动页面（仅放行卡片面板内部滚动）
function containModalScroll(overlayEl, panelSel) {
  const inPanel = ev => ev.target instanceof Element && !!ev.target.closest(panelSel);
  overlayEl.addEventListener('wheel', ev => { if (!inPanel(ev)) ev.preventDefault(); }, { passive: false });
  overlayEl.addEventListener('touchmove', ev => { if (!inPanel(ev)) ev.preventDefault(); }, { passive: false });
}
function parseIntStrict(v, min, max) {
  if (v === '' || v == null) return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) return null;
  return n;
}
// 月供分段校验：整数、1..term、无空洞无重叠、从 1 连续覆盖到期数
function checkPhases(raw, term) {
  const t = parseIntStrict(term, 1, 360);
  if (t == null) return { ok: false, error: '期数必须是 1–360 的整数' };
  if (!Array.isArray(raw) || !raw.length) return { ok: false, error: '至少需要一段月供' };
  const phases = [];
  for (const p of raw) {
    if (!p || typeof p !== 'object') return { ok: false, error: '月供分段格式不正确' };
    const from = parseIntStrict(p.from, 1, 360), to = parseIntStrict(p.to, 1, 360), m = parseIntStrict(p.m, 0, 99999999);
    if (from == null || to == null || m == null) return { ok: false, error: '分段必须是整数：起始月 / 结束月 ≥ 1，月供 ≥ 0' };
    if (from > to) return { ok: false, error: `分段 ${from}–${to}：起始月不能大于结束月` };
    if (to > t) return { ok: false, error: `分段 ${from}–${to} 超出期数 ${t}` };
    phases.push({ from, to, m });
  }
  phases.sort((a, b) => a.from - b.from || a.to - b.to);
  let next = 1;
  for (const p of phases) {
    if (p.from < next) return { ok: false, error: `月供分段有重叠（第 ${p.from} 月）` };
    if (p.from > next) return { ok: false, error: `月供分段有空洞（第 ${next}–${p.from - 1} 月未覆盖）` };
    next = p.to + 1;
  }
  if (next !== t + 1) return { ok: false, error: `月供分段未覆盖到期数（止于第 ${next - 1} 月，期数 ${t}）` };
  return { ok: true, phases, term: t };
}
// 手动方案输入 → 标准 scheme 形状（verify_status: 'manual'）；返回 {ok, scheme|error}
function buildManualScheme(raw) {
  if (!isPlainObj(raw)) return { ok: false, error: '手动方案数据格式不正确' };
  const name = (typeof raw.name === 'string' ? raw.name.trim() : '').slice(0, 40) || '手动方案';
  const down = parseIntStrict(raw.down, 0, 999999999);
  if (down == null) return { ok: false, error: '首付必须是不小于 0 的整数（元）' };
  const term = parseIntStrict(raw.term, 1, 360);
  if (term == null) return { ok: false, error: '期数必须是 1–360 的整数' };
  const chk = checkPhases(raw.phases, term);
  if (!chk.ok) return chk;
  const tail = raw.tail === '' || raw.tail == null ? 0 : parseIntStrict(raw.tail, 0, 999999999);
  if (tail == null) return { ok: false, error: '尾款必须是不小于 0 的整数（元）' };
  let interest = null;
  if (raw.interest !== '' && raw.interest != null) {
    interest = parseIntStrict(raw.interest, 0, 999999999);
    if (interest == null) return { ok: false, error: '总利息必须是不小于 0 的整数（元）或留空' };
  }
  const id = typeof raw.id === 'string' && /^manual:[a-z0-9-]+$/.test(raw.id) ? raw.id : newManualId();
  const collected = typeof raw.collected_at === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.collected_at) ? raw.collected_at : dateStr();
  return {
    ok: true,
    scheme: { id, name, down, term: chk.term, phases: chk.phases, tail, interest, note: '本机手动填写，非官方数据', source: '', collected_at: collected, valid_until: null, verify_status: 'manual', manual: true }
  };
}
function normalizeManualScheme(raw) {
  if (!isPlainObj(raw) || typeof raw.id !== 'string' || !/^manual:[a-z0-9-]+$/.test(raw.id)) return null;
  const r = buildManualScheme(raw);
  return r.ok && r.scheme.id === raw.id ? r.scheme : null;
}
const newManualId = () => `${MANUAL_PREFIX}${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
function loadManualStore() {
  const saved = lsGet(LS_MANUAL);
  const out = {};
  if (isPlainObj(saved) && saved.v === 1 && isPlainObj(saved.byModel)) {
    Object.keys(saved.byModel).forEach(mid => {
      const arr = saved.byModel[mid];
      if (!Array.isArray(arr)) return;
      const list = arr.map(normalizeManualScheme).filter(Boolean).slice(0, 20);
      if (list.length) out[mid] = list;
    });
  }
  return out;
}
let manualByModel = loadManualStore();
const saveManualStore = () => lsSet(LS_MANUAL, { v: 1, byModel: manualByModel });
const getManualSchemes = id => manualByModel[id] || [];
let manualDraft = null; // 手动方案表单状态 { modelId, editId, name, down, term, tail, interest, phases }
let pickModal = null;   // 车型卡片「成本明细」卡片式弹窗（首次打开时创建，单例复用）
let pickOpener = null;  // 打开弹窗的按钮，关闭后恢复焦点

const state = { selected: defaultIds(), scheme: {}, battery: {}, resRate: DEFAULT_RES_RATE, view: 'monthly', scale: 'seg', insMode: 'annual', budget: DEFAULT_MONTHLY_BUDGET, monthlyBudget: DEFAULT_MONTHLY_BUDGET, totalBudget: DEFAULT_TOTAL_BUDGET, showExpect: true, pinMonth: null, brandFilters: [], priceFilters: [], seriesPick: null, seriesPage: 0, seriesExpanded: false };
let seriesSig = ''; // 「系列」面板当前可选系列集合的签名：筛选条件变化时重置翻页 / 展开状态
// 本机记忆：视图 / 刻度 / 预算 / 参考线开关（cfc-view）；保险缴费方式沿用 cfc-insMode，残值率沿用 cfc-resRate
(function restoreViewState() {
  try {
    const savedInsMode = localStorage.getItem('cfc-insMode');
    if (savedInsMode === 'annual' || savedInsMode === 'monthly') state.insMode = savedInsMode;
  } catch (e) {}
  const saved = lsGet(LS_VIEW);
  if (!isPlainObj(saved) || saved.v !== 1) return;
  if (['monthly', 'cumulative', 'net'].includes(saved.view)) state.view = saved.view;
  if (['linear', 'seg', 'log'].includes(saved.scale)) state.scale = saved.scale;
  ['monthlyBudget', 'totalBudget'].forEach(k => { const x = Number(saved[k]); if (Number.isFinite(x) && x >= 0) state[k] = Math.round(x); });
  if (typeof saved.showExpect === 'boolean') state.showExpect = saved.showExpect;
  state.budget = state.view === 'monthly' ? state.monthlyBudget : state.totalBudget;
})();
const saveViewState = () => lsSet(LS_VIEW, { v: 1, view: state.view, scale: state.scale, monthlyBudget: state.monthlyBudget, totalBudget: state.totalBudget, showExpect: state.showExpect });
// 方案推荐（2026-12-27 起，两个推荐口径）：
// - 「钱最少」= 总支出最低（首付 + 各期月供合计 + 尾款，即总利息最少），并列取月供峰值最低；
// - 「月供压力最小」= 月供峰值（各期月供最大值，不含尾款）最低，并列取总支出最低；
// 只在官方方案里选；无官方方案时依次回退非手动方案 / 全部方案；全无则 null。
// 方案下拉：两者为同一方案标「（推荐方案）」，不同时分别标「（推荐·钱最少）」「（推荐·月供压力最小）」。
// 默认选中：若「钱最少」方案可承受（月供峰值 + 月均养车 ≤ 建议上限）→ 选它，否则选「月供压力最小」；
// 默认方案依赖固定开销 / 预算输入，用户手动选过的方案不跟随默认重算。
function schemeStats(s) {
  const phases = (s && Array.isArray(s.phases)) ? s.phases : [];
  const peak = phases.length ? Math.max(...phases.map(p => p.m)) : 0;
  const total = (s.down || 0) + phases.reduce((sum, p) => sum + p.m * (p.to - p.from + 1), 0) + (s.tail || 0);
  return { peak, total };
}
function schemeRecs(m) {
  const list = (m && m.schemes) || [];
  if (!list.length) return null;
  const official = list.filter(s => s.verify_status === 'official');
  const nonManual = list.filter(s => s.verify_status !== 'manual');
  const pool = official.length ? official : (nonManual.length ? nonManual : list);
  const st = s => schemeStats(s);
  const cheapest = pool.slice().sort((a, b) => st(a).total - st(b).total || st(a).peak - st(b).peak)[0] || null;
  const lowPeak = pool.slice().sort((a, b) => st(a).peak - st(b).peak || st(a).total - st(b).total)[0] || null;
  return { cheapest, lowPeak, pool };
}
function pickDefaultScheme(m) {
  const r = schemeRecs(m);
  if (!r) return null;
  const c = cfg(), bs = budgetState();
  const mf = monthlyFixedOf(m, c);
  const cheapOK = r.cheapest && (schemeStats(r.cheapest).peak + mf <= bs.cap);
  return cheapOK ? r.cheapest : r.lowPeak;
}
const DEFAULT_SCHEME = {};
// 换电车型（YAML 可选 battery_modes）按当前选择生成车型视图；并追加本机手动方案。
function viewOf(m) {
  let base = m;
  const modes = m.battery_modes;
  if (modes && modes.length) {
    const sel = (state.battery && state.battery[m.id]) || modes[0].id;
    const b = modes.find(x => x.id === sel) || modes[0];
    base = Object.assign({}, m, {
      price: b.price != null ? b.price : m.price,
      list_price: b.list_price != null ? b.list_price : m.list_price,
      schemes: (b.schemes && b.schemes.length) ? b.schemes : (m.schemes || []),
      battery_selected: b,
      _batteryMonthly: b.monthly_fee || 0
    });
  }
  const manual = getManualSchemes(m.id);
  if (manual.length) base = Object.assign({}, base, { schemes: [...(base.schemes || []), ...manual] });
  return base;
}
// 默认方案初始化依赖已加载的固定开销 / 预算输入，在 loadCfg() 与 restoreResRate 之后调用（见下方 initDefaultSchemes() 调用处）
function initDefaultSchemes() {
  DATA.models.forEach(m => {
    const ds = pickDefaultScheme(viewOf(m));
    DEFAULT_SCHEME[m.id] = ds ? ds.id : null;
    state.scheme[m.id] = DEFAULT_SCHEME[m.id];
  });
}
const rawById = id => DATA.models.find(m => m.id === id);
const byId = id => { const m = rawById(id); return m ? viewOf(m) : undefined; };
const schemeOf = (m, id) => {
  const list = (m && m.schemes) || [];
  if (!list.length) return null;
  return list.find(s => s.id === state.scheme[id]) || list.find(s => s.id === DEFAULT_SCHEME[id]) || list[0] || null;
};
function refreshDefaultScheme(id) {
  const raw = rawById(id);
  const ds = raw ? pickDefaultScheme(viewOf(raw)) : null;
  DEFAULT_SCHEME[id] = ds ? ds.id : null;
  return DEFAULT_SCHEME[id];
}
// 预算 / 固定开销等输入变化后重算默认方案：当前方案等于旧默认（用户没手动改过）的车型跟随新默认
function recomputeDefaultSchemes() {
  let selectedChanged = false;
  DATA.models.forEach(m => {
    const v = viewOf(m);
    const ds = v.schemes && v.schemes.length ? pickDefaultScheme(v) : null;
    const next = ds ? ds.id : null;
    const prev = DEFAULT_SCHEME[m.id];
    if (next !== prev) {
      const cur = state.scheme[m.id];
      if (cur == null || cur === prev) {
        state.scheme[m.id] = next;
        if (state.selected.includes(m.id)) selectedChanged = true;
      }
      DEFAULT_SCHEME[m.id] = next;
    }
  });
  return selectedChanged;
}
const nonEV = m => !!m.powertrain && m.powertrain !== '纯电';
const seatOkModel = m => m.seats != null ? m.seats >= 6 : /[67]座|六座|七座/.test(String(m.body || ''));
// 月均能源费：非纯电不计；填了「实际月电费」后所有纯电车型改按实际值（不再受 CLTC 电耗是否公布限制）
const energyOf = (m, c) => nonEV(m) ? 0 : (c.energyActual > 0 ? c.energyActual : (m.cltc_kwh_100km ? c.km * (m.cltc_kwh_100km / 100) / (c.rangeRate / 100) * 1.1 * c.elec : 0));
const energyCounted = (m, c) => !nonEV(m) && (c.energyActual > 0 || !!m.cltc_kwh_100km);
const fmt = n => Math.round(n).toLocaleString('zh-CN');
const yuan = n => '¥' + fmt(n);
// 存储层结构化字段 → 表格展示文本；缺失（null）统一显示「未核实」
const fmtSizeMm = s => (s && s.length != null && s.width != null && s.height != null) ? `${s.length}×${s.width}×${s.height}` : '未核实';
const fmtCurbKg = v => v == null ? '未核实' : (typeof v === 'object' ? `${v.min}–${v.max}` : v);
// 用 canvas 实测 SVG 文本宽度（SVG 字体与 .cfc-page 一致），供参考线胶囊避让使用
function measureSvgText(text, size) {
  try {
    const ctx = measureSvgText._c || (measureSvgText._c = document.createElement('canvas').getContext('2d'));
    ctx.font = `${size}px system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif`;
    return ctx.measureText(String(text)).width;
  } catch (e) { return String(text).length * size; }
}
const cfg = () => {
  const num = k => Number(document.getElementById(k).value) || 0;
  const km = num('km');
  return { parkHome:num('parkHome'), parkWork:num('parkWork'), parkTemp:num('parkTemp'), km, elec:num('elec'), highway:num('highway'),
           maintFee:num('maintFee'), repairFee:num('repairFee'), washFee:num('washFee'),
           maintTotal: num('maintFee') + num('repairFee') + num('washFee'), tire: tireMonthly(km), rangeRate: rangeRateOf(),
           plateFee:num('plateFee'), chargerFee:num('chargerFee'), insMode: state.insMode,
           // 可选「实际值覆盖」：>0 时替代对应估算（0 / 留空 = 继续按公式与车价估算）
           energyActual:num('energyActual'), insFirst:num('insFirst'), insRenew:num('insRenew'),
           incTax:document.getElementById('incTax').checked, incIns:document.getElementById('incIns').checked };
};
// 链接标题函数由数据访问层按域名（hostname 精确 / 子域后缀）构建；品牌 / 来源 / 静态站点表见 car-finance-data.js
const linkTitle = DATA.linkTitle;
function linkHtml(url) {
  const s = String(url);
  if (!/^https?:\/\//i.test(s)) return esc(s);
  return `<a href="${esc(s)}" target="_blank" rel="noopener">${esc(linkTitle(s))}</a>`;
}
function linkify(text) {
  // 非链接文本转义；URL 段转义后生成链接（数据文本按不可信输入处理）
  return String(text == null ? '' : text).split(/(https?:\/\/[^\s|｜]+)/g)
    .map((part, i) => (i % 2 ? linkHtml(part) : esc(part))).join('');
}
// 销售渠道 / 全国统一价 / 4S 店赠品（品牌级公开信息整理；字段见 brands.yaml channel_*，仅作信息标注）
const CHANNEL_LABEL = { direct: '直营', mixed: '直营 + 授权经销', dealer: '授权经销' };
function channelInfoOf(m) {
  return {
    channel: m.brand_channel || null,
    unified: typeof m.brand_unified_price === 'boolean' ? m.brand_unified_price : null,
    gifts: typeof m.brand_dealer_gifts === 'boolean' ? m.brand_dealer_gifts : null,
    basis: m.brand_channel_basis || '',
    verifiedAt: m.brand_channel_verified_at || ''
  };
}
function channelBadgeItems(m) {
  const c = channelInfoOf(m);
  const items = [];
  if (c.channel && CHANNEL_LABEL[c.channel]) items.push({ cls: 'ch-' + c.channel, txt: CHANNEL_LABEL[c.channel] });
  if (c.unified === true) items.push({ cls: 'ch-unified', txt: '全国统一价' });
  else if (c.unified === false) items.push({ cls: 'ch-nonunified', txt: '门店价可能有差异' });
  else items.push({ cls: 'ch-unknown', txt: '价格是否统一待确认' });
  if (c.channel === 'mixed' && c.unified === true) {
    if (c.gifts === true) items.push({ cls: 'ch-gift', txt: '门店可谈赠品' });
    else if (c.gifts === false) items.push({ cls: 'ch-nogift', txt: '门店无额外赠品' });
    else items.push({ cls: 'ch-gift', txt: '门店赠品暂无记录' });
  }
  return items;
}
function channelTip(m) {
  const c = channelInfoOf(m);
  return '渠道 / 价格口径为公开信息整理' + (c.verifiedAt ? '（核验日 ' + c.verifiedAt + '）' : '') + (c.basis ? '：' + c.basis : '') + '；具体以品牌官方与门店为准';
}
function channelBadgesHtml(m) {
  return channelBadgeItems(m).map(b => `<span class="chtag ${b.cls}" title="${esc(channelTip(m))}">${esc(b.txt)}</span>`).join('');
}
function channelCellHtml(m) {
  return `<span class="chcell" title="${esc(channelTip(m))}">${channelBadgeItems(m).map(b => `<span class="chtag ${b.cls}">${esc(b.txt)}</span>`).join(' ')}</span>`;
}
const saveCfg = () => { try { CFG_KEYS.forEach(k => {
  const el = document.getElementById(k);
  localStorage.setItem('cfc-' + k, el.type === 'checkbox' ? el.checked : el.value);
}); } catch (e) {} };
const loadCfg = () => { try { CFG_KEYS.forEach(k => {
  const v = localStorage.getItem('cfc-' + k);
  if (v === null) return;
  const el = document.getElementById(k);
  if (el.type === 'checkbox') el.checked = v === 'true'; else el.value = v;
}); } catch (e) {} };
loadCfg();
// 用车大区 ↔ 省份联动：本地存了 cfc-province 就以省份为准反推大区；只有旧的大区值时取该大区第一个省份
(function initAreaProvince() {
  const areaEl = document.getElementById('area');
  if (!areaEl || !document.getElementById('province')) return;
  let savedProv = null;
  try { savedProv = localStorage.getItem('cfc-province'); } catch (e) {}
  const p = provinceOf(savedProv);
  const areaKey = p ? p.area : (PROVINCES.some(x => x.area === areaEl.value) ? areaEl.value : DEFAULT_AREA);
  areaEl.value = areaKey;
  fillProvinceOptions(areaKey, p ? p.id : null);
})();
// 固定开销预设：选择预设值即写入输入框；手动改成非预设值时下拉显示「自定义」
function syncPreset(k) {
  const input = document.getElementById(k), sel = document.querySelector(`select[data-preset="${k}"]`);
  if (!input || !sel) return;
  const v = Number(input.value) || 0;
  const hit = [...sel.options].find(o => o.value !== '' && Number(o.value) === v);
  sel.value = hit ? hit.value : '';
}
function initPresets() {
  document.querySelectorAll('select[data-preset]').forEach(sel => {
    const k = sel.dataset.preset, input = document.getElementById(k);
    syncPreset(k);
    sel.onchange = () => {
      if (sel.value === '') { syncPreset(k); return; } // 选「自定义」时下拉回到与输入框一致的状态
      input.value = sel.value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    };
  });
}
initPresets();
// 残值率只有一个全局输入框，作用于全部车型；仅存 cfc-resRate（用户改过才写入）
(function restoreResRate() {
  let v = null;
  try { v = localStorage.getItem('cfc-resRate'); } catch (e) {}
  if (v === null || v === '') return;
  const r = Number(v);
  if (Number.isNaN(r) || r < 0 || r > 100) return;
  state.resRate = r;
  document.getElementById('resRate').value = v;
})();
// 此时固定开销 / 预算输入已从本机记忆恢复（loadCfg + restoreResRate），再按输入算默认方案
initDefaultSchemes();

// ---------- 状态持久化 / 深链（?s=base64url(JSON)） ----------
function snapshotCfgDom() {
  const out = {};
  CFG_KEYS.forEach(k => { const el = document.getElementById(k); if (!el) return; out[k] = el.type === 'checkbox' ? !!el.checked : el.value; });
  return out;
}
// includeDefaults=false：本机记忆只保存用户明确选过的方案（与当前默认不同），默认方案每次按推荐规则 / 预算重算；
// includeDefaults=true：?s= 复核链接保存全部当前方案，保证打开即精确复现
function snapshotSelection(includeDefaults) {
  const schemes = {}, battery = {};
  state.selected.forEach(id => {
    const sid = state.scheme[id];
    if (sid != null && (includeDefaults || sid !== DEFAULT_SCHEME[id])) schemes[id] = sid;
    if (state.battery[id] != null) battery[id] = state.battery[id];
  });
  return { v: 1, selected: state.selected.slice(), schemes, battery };
}
const saveSelectionState = () => lsSet(LS_SELECTION, snapshotSelection(false));
function restoreSelection(saved) {
  if (!isPlainObj(saved) || saved.v !== 1 || !Array.isArray(saved.selected)) return false;
  const ids = [];
  saved.selected.forEach(id => { if (typeof id === 'string' && rawById(id) && !ids.includes(id) && ids.length < 10) ids.push(id); });
  if (saved.selected.length && !ids.length) return false; // 旧车型全部失效 → 回退默认
  state.battery = {};
  if (isPlainObj(saved.battery)) ids.forEach(id => {
    const raw = rawById(id);
    const modes = (raw && raw.battery_modes) || [];
    const b = saved.battery[id];
    if (modes.length && modes.some(x => x.id === b)) state.battery[id] = b;
  });
  state.selected = ids;
  state.scheme = {};
  ids.forEach(id => {
    const v = viewOf(rawById(id));
    const avail = v.schemes || [];
    const wanted = isPlainObj(saved.schemes) ? saved.schemes[id] : null;
    const pick = avail.find(s => s.id === wanted) || avail.find(s => s.id === DEFAULT_SCHEME[id]) || avail[0] || null;
    state.scheme[id] = pick ? pick.id : null;
  });
  return true;
}
function applyViewFields(v) {
  if (!isPlainObj(v)) return;
  if (['monthly', 'cumulative', 'net'].includes(v.view)) state.view = v.view;
  if (['linear', 'seg', 'log'].includes(v.scale)) state.scale = v.scale;
  if (v.insMode === 'annual' || v.insMode === 'monthly') {
    state.insMode = v.insMode;
    try { localStorage.setItem('cfc-insMode', state.insMode); } catch (e) {}
  }
  ['monthlyBudget', 'totalBudget'].forEach(k => { const x = Number(v[k]); if (Number.isFinite(x) && x >= 0) state[k] = Math.round(x); });
  if (typeof v.showExpect === 'boolean') state.showExpect = v.showExpect;
  if (v.resRate != null) {
    const r = Number(v.resRate);
    if (Number.isFinite(r) && r >= 0 && r <= 100) {
      state.resRate = r;
      const el = document.getElementById('resRate'); if (el) el.value = String(r);
      try { localStorage.setItem('cfc-resRate', String(r)); } catch (e) {}
    }
  }
  state.budget = state.view === 'monthly' ? state.monthlyBudget : state.totalBudget;
}
function applyCfgSnapshot(cfgObj) {
  if (!isPlainObj(cfgObj)) return;
  CFG_KEYS.forEach(k => {
    if (!(k in cfgObj) || k === 'province') return;
    const el = document.getElementById(k);
    if (!el) return;
    if (el.type === 'checkbox') el.checked = !!cfgObj[k];
    else el.value = String(cfgObj[k]).slice(0, 32);
    try { localStorage.setItem('cfc-' + k, el.type === 'checkbox' ? el.checked : el.value); } catch (e) {}
  });
  const areaEl = document.getElementById('area');
  const provEl = document.getElementById('province');
  if (areaEl && provEl) {
    const p = provinceOf(String(cfgObj.province || ''));
    const areaKey = p ? p.area : (PROVINCES.some(x => x.area === String(cfgObj.area)) ? String(cfgObj.area) : (PROVINCES.some(x => x.area === areaEl.value) ? areaEl.value : DEFAULT_AREA));
    areaEl.value = areaKey;
    fillProvinceOptions(areaKey, p ? p.id : null);
    try { localStorage.setItem('cfc-province', provEl.value); } catch (e) {}
  }
  document.querySelectorAll('select[data-preset]').forEach(sel => syncPreset(sel.dataset.preset));
}
const b64uEncode = text => {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  bytes.forEach(b => { bin += String.fromCharCode(b); });
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
function b64uDecode(str) {
  const s = String(str).replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(s + '='.repeat((4 - (s.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)));
}
function currentFullState() {
  const sel = snapshotSelection(true);
  const manual = {};
  sel.selected.forEach(id => { if (manualByModel[id] && manualByModel[id].length) manual[id] = manualByModel[id]; });
  return {
    v: 1, selected: sel.selected, schemes: sel.schemes, battery: sel.battery,
    manualByModel: manual,
    cfg: snapshotCfgDom(),
    view: { view: state.view, scale: state.scale, insMode: state.insMode, monthlyBudget: state.monthlyBudget, totalBudget: state.totalBudget, showExpect: state.showExpect, resRate: state.resRate }
  };
}
const encodeStateParam = () => b64uEncode(JSON.stringify(currentFullState()));
function decodeStateParam(str) {
  try { const obj = JSON.parse(b64uDecode(str)); return isPlainObj(obj) && obj.v === 1 ? obj : null; } catch (e) { return null; }
}
// 恢复顺序：URL ?s= 深链状态优先，其次本机 localStorage；非法项丢弃 / 回退默认
let initialSource = 'default';
(function restoreInitialState() {
  const sParam = new URLSearchParams(location.search).get('s');
  const urlState = sParam ? decodeStateParam(sParam) : null;
  if (urlState) {
    if (isPlainObj(urlState.manualByModel)) {
      Object.keys(urlState.manualByModel).forEach(mid => {
        const arr = Array.isArray(urlState.manualByModel[mid]) ? urlState.manualByModel[mid].map(normalizeManualScheme).filter(Boolean).slice(0, 20) : [];
        if (arr.length) manualByModel[mid] = arr;
      });
    }
    applyCfgSnapshot(urlState.cfg);
    // 深链的固定开销 / 预算输入已覆盖 DOM：按深链输入重算默认方案，避免之后的输入变化把深链默认方案误判为手动选择
    initDefaultSchemes();
    applyViewFields(urlState.view);
    if (restoreSelection(urlState)) initialSource = 'url';
    // 深链状态落地到本机记忆，刷新后仍保留
    saveManualStore();
    saveSelectionState();
    saveViewState();
  } else {
    const savedSel = lsGet(LS_SELECTION);
    if (savedSel && restoreSelection(savedSel)) initialSource = 'saved';
  }
})();

function monthlyLoan(scheme, m) {
  let v = 0;
  for (const p of scheme.phases) if (m >= p.from && m <= p.to) v = p.m;
  return v;
}
// 若在第 m 月卖车，需要结清的剩余月供与尾款（按剩余各期月供合计，不考虑提前还款减免利息）
function remainingLoan(scheme, m) {
  let v = (m < scheme.term && scheme.tail) ? scheme.tail : 0;
  for (let k = m + 1; k <= scheme.term; k++) v += monthlyLoan(scheme, k);
  return v;
}
// 第 m 月卖车残值估算：0 月裸车价 → 60 月「裸车价 × 残值率」匀速折旧，60 月后沿用同斜率，最低为 0
function resaleValue(price, ratePct, m) {
  const r = Math.max(0, Math.min(100, Number(ratePct) || 0)) / 100;
  return Math.max(0, price * (1 - (1 - r) * m / BASE_MONTHS));
}
// 购置税口径（2026–2027 年新能源汽车减半征收）：全额税额 T = 车价 ÷ 1.13 × 10%，应纳税额 = T − min(T/2, 15000) + 上牌费；
// 未计入购置税时返回 0。cashflow / costParts / 第 1 区汇总共用此函数，避免口径复制。
function taxOf(price, c) {
  const taxFull = price / 1.13 * 0.10;
  return c.incTax ? taxFull - Math.min(taxFull / 2, 15000) + c.plateFee : 0;
}
function cashflow(model, scheme, c) {
  const arr = new Array(HORIZON + 1).fill(0);
  const tax = taxOf(model.price, c);
  // 保险按同一家保险公司的统一估价口径（预估，不是实际保单）：首年车价×2.89% 提车时（第 0 月）一次性计入。
  // 读者填了「实际首年保费 / 实际续保费」时直接改用实际值（对所有已选车型生效）；
  // 续保车价×2.31%/年：annual 模式按年实缴——第 13、25、37、49…月各计入一次（第 13 月起为第二年，不摊到每月）；
  // monthly 模式——续保按 5 年 4 次均摊到 60 个月，每月计入 price×0.0231×4/60
  const ins1 = c.incIns ? (c.insFirst > 0 ? c.insFirst : model.price * 0.0289) : 0;
  const insRenew = c.incIns ? (c.insRenew > 0 ? c.insRenew : model.price * 0.0231) : 0;
  const insMonth = c.incIns && c.insMode === 'monthly' ? insRenew * 4 / 60 : 0;
  // 能源费：默认 月里程 × CLTC 电耗 ÷ 100 ÷ 续航达成率 × 1.1（充电损耗）× 电价；填了实际月电费则直接取实际值
  const energy = energyOf(model, c);
  // 家充桩安装费：一次性，在提车月（第 0 月）计入（与购置税/上牌开关无关，按用户填写值计入）
  arr[0] += scheme.down + tax + ins1 + (c.chargerFee || 0);
  for (let m = 1; m <= HORIZON; m++) {
    arr[m] += monthlyLoan(scheme, m) + c.parkHome + c.parkWork + c.parkTemp + c.highway + c.maintTotal + c.tire + energy + insMonth + (model._batteryMonthly || 0);
    if (c.incIns && c.insMode === 'annual' && m >= 13 && (m - 13) % 12 === 0) arr[m] += insRenew;
  }
  if (scheme.tail) arr[scheme.term] += scheme.tail;
  return arr;
}
function series() {
  const c = cfg();
  // 只纳入有可用方案（官方 / 媒体 / 手动）的已选车型；无方案车型保留在已选与卡片中，但不进图表与对比表
  const usable = state.selected.map((id, i) => {
    const m = byId(id);
    const sc = m ? schemeOf(m, id) : null;
    return m && sc ? { id, i, m, sc } : null;
  }).filter(Boolean);
  const maxTerm = usable.length ? Math.max(...usable.map(x => x.sc.term)) : 0;
  HORIZON = Math.max(BASE_MONTHS, maxTerm + 12);
  // 横轴缩短后固定标尺月份可能越界（会显示 ¥NaN），越界时取消固定
  if (state.pinMonth !== null && state.pinMonth > HORIZON) state.pinMonth = null;
  return usable.map(({ i, m, sc }) => {
    const cf = cashflow(m, sc, c);
    const cum = []; let sum = 0;
    cf.forEach(v => { sum += v; cum.push(sum); });
    // 残值率统一用第 1 区「残值率 %」（2026-12-27 起数据内无核实来源的 res_default 已统一置 null）；
    // 以后有可核实来源的车型残值数据才写回 res_default 单独覆盖
    const rate = m.res_default ?? state.resRate;
    const res = m.price * rate / 100;
    const net = cum.map((v, k) => v + remainingLoan(sc, k) - resaleValue(m.price, rate, k));
    return { model:m, scheme:sc, color:COLORS[i], cf, cum, net, res, resRate: rate };
  });
}

// 排序由数据访问层完成：品牌顺序 = brands 数组顺序 → 车系文件 order → 配置价格升序

// 数据过期提示：已选车型当前方案的截止日早于本地当天 → 提示条列出过期款数（最早截止日）；
// 否则若全库众数截止日 DATA.valid_until 已过 → 显示「多数方案活动截止日已过」；同时把浮窗导航的数据更新日胶囊标红
function updateStaleNotice() {
  const d = new Date(), pad = n => String(n).padStart(2, '0');
  const today = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const expiredSel = state.selected.map(id => {
    const m = byId(id); const sc = m ? schemeOf(m, id) : null;
    return sc && sc.valid_until && sc.valid_until < today ? sc.valid_until : '';
  }).filter(Boolean).sort();
  const staleAll = !!DATA.valid_until && today > DATA.valid_until;
  const el = document.getElementById('staleNotice');
  const snap = document.getElementById('cfcSnap');
  if (!expiredSel.length && !staleAll) {
    if (el) el.hidden = true;
    if (snap) snap.classList.remove('expired');
    return;
  }
  const msg = expiredSel.length
    ? `已选车型中 ${expiredSel.length} 款当前方案的活动截止日已过（最早 ${expiredSel[0]}），数据更新于 ${DATA.snapshot_date}，实际方案与价格以品牌官网为准。`
    : `数据更新于 ${DATA.snapshot_date}，多数方案活动截止日 ${DATA.valid_until} 已过，实际方案与价格以品牌官网为准。`;
  if (el) { el.textContent = msg; el.hidden = false; }
  if (snap) { snap.classList.add('expired'); snap.title = '已过期：' + msg; }
}

function toggleModel(id) {
  if (state.selected.includes(id)) {
    if (state.selected.length <= 1) return;
    state.selected = state.selected.filter(x => x !== id);
  } else {
    if (state.selected.length >= 10) return;
    state.selected.push(id);
  }
  state._beforeSeats = null; // 手动改选后不再用「6 人以上」之前的旧选择回滚覆盖
  renderAll();
}
// 调整已选车型顺序（卡片左右按钮与表头左右按钮共用）：卡片、表 1 / 表 2 列序同步；图表仍按裸车价排序
function moveSelected(id, dir) {
  const i = state.selected.indexOf(id), j = i + dir;
  if (i < 0 || j < 0 || j >= state.selected.length) return;
  [state.selected[i], state.selected[j]] = [state.selected[j], state.selected[i]];
  renderAll();
}
// 中文/字母混合排序（zh-Hans-CN：中文按拼音，字母按字符序列）
function collateZh(a, b) { return String(a).localeCompare(String(b), 'zh-Hans-CN'); }
// 系列名的排序键：去掉开头的品牌名（「理想L6」→「L6」、「极氪001」→「001」；鸿蒙智行的「问界 …」等子品牌前缀保留）
function seriesSortKey(m) {
  const s = String((m && m.series) || '').trim(), b = String((m && m.brand) || '').trim();
  return (b && s.startsWith(b)) ? (s.slice(b.length).trim() || s) : s;
}
function renderFilters() {
  const models = DATA.models;
  // 厂商按销量合计降序排序（销量 = 各车系 sales 之和，同车系只计一次；无销量的品牌保持品牌注册表原顺序）；「全部」恒在首位
  const brandSales = new Map();
  { const seen = new Set();
    models.forEach(m => {
      const k = m.brand_id + '|' + m.series_id;
      if (seen.has(k)) return;
      seen.add(k);
      brandSales.set(m.brand, (brandSales.get(m.brand) || 0) + (m.sales || 0));
    });
  }
  const brandNames = [...new Set(models.map(m => m.brand))];
  const brands = ['全部', ...brandNames.slice().sort((a, b) => (brandSales.get(b) || 0) - (brandSales.get(a) || 0))];
  const brandRank = new Map(brands.map((b, i) => [b, i]));
  // 价位：多选（并集），再点一次取消；未选任何项时「全部」高亮
  document.getElementById('priceRow').innerHTML = PRICE_RANGES.map(r => {
    const on = r.key === '全部' ? state.priceFilters.length === 0 : state.priceFilters.includes(r.key);
    return `<button type="button" class="chip ${on ? 'on' : ''}" data-range="${r.key}" aria-pressed="${on}">${r.key}</button>`;
  }).join('');
  document.querySelectorAll('#priceRow .chip').forEach(b => b.onclick = () => {
    const k = b.dataset.range;
    if (k === '全部') state.priceFilters = [];
    else state.priceFilters = state.priceFilters.includes(k) ? state.priceFilters.filter(x => x !== k) : [...state.priceFilters, k];
    renderFilters();
  });
  // 厂商：同样多选（并集），再点一次取消
  document.getElementById('brandRow').innerHTML = brands.map(b => {
    const on = b === '全部' ? state.brandFilters.length === 0 : state.brandFilters.includes(b);
    return `<button type="button" class="chip ${on ? 'on' : ''}" data-brand="${esc(b)}" aria-pressed="${on}">${esc(b)}</button>`;
  }).join('');
  document.querySelectorAll('#brandRow .chip').forEach(b => b.onclick = () => {
    const k = b.dataset.brand;
    if (k === '全部') state.brandFilters = [];
    else state.brandFilters = state.brandFilters.includes(k) ? state.brandFilters.filter(x => x !== k) : [...state.brandFilters, k];
    renderFilters();
  });
  const priceSel = PRICE_RANGES.filter(r => r.key !== '全部' && state.priceFilters.includes(r.key));
  const brandSel = state.brandFilters;
  const priceOf = m => byId(m.id).price;
  // 价位内部多选取并集、厂商内部多选取并集，两者之间同时满足（AND）；价位按当前显示的裸车价判断（换电车型随所选电池方案联动）
  const brandPool = models.filter(m => !brandSel.length || brandSel.includes(m.brand));
  const priceOk = m => !priceSel.length || priceSel.some(r => r.ok(priceOf(m)));
  // 自检「6 人以上」自动筛选 6/7 座车型（不隐藏已选，只在已选提示里标出）
  const seatsEl = document.getElementById('seats');
  const only6 = seatsEl && seatsEl.value === '6';
  const visible = brandPool.filter(m => priceOk(m) && (!only6 || seatOkModel(m)));
  const chipHtml = m => {
    const sel = state.selected.includes(m.id);
    const noSc = !((m.schemes || []).length);
    return `<button type="button" class="chip ${sel ? 'selected' : ''}${noSc ? ' chip-noscheme' : ''}" data-id="${esc(m.id)}" aria-pressed="${sel}"${noSc ? ' title="暂无官方金融方案，选中后可手动填写方案"' : ''}>${esc(m.model)} · ${(priceOf(m)/10000).toFixed(2)}万${noSc ? ' · 暂无方案' : ''}</button>`;
  };
  // 系列维度：按「品牌 + 系列」分组（受价位 / 厂商 / 自检筛选约束），点系列 → 在「配置」维度列出该系列的不同配置
  const groups = new Map();
  visible.forEach(m => {
    const key = m.brand_id + '|' + m.series_id; // 用 id 作分组键（比系列显示名更稳）
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(m);
  });
  // 当前选中的系列若被筛选条件排除，就清掉选中态
  if (state.seriesPick && !groups.has(state.seriesPick)) state.seriesPick = null;
  const seriesLabelOf = items => {
    const m = items[0];
    if (brandSel.length === 1) return m.series;
    return String(m.series).startsWith(m.brand) ? m.series : `${m.brand} ${m.series}`;
  };
  const seriesListEl = document.getElementById('seriesList');
  const trimRowsEl = document.getElementById('trimRows');
  if (!visible.length) {
    const pool = models.filter(m => !brandSel.length || brandSel.includes(m.brand));
    const ps = (pool.length ? pool : models).map(priceOf);
    const lo = Math.min(...ps), hi = Math.max(...ps);
    const brandWho = brandSel.length ? brandSel.join(' / ') : '全部厂商';
    const priceWho = priceSel.length ? priceSel.map(r => r.key).join(' / ') : '全部价位';
    seriesListEl.innerHTML = `<div class="muted">没有符合条件的车型（${esc(brandWho)} · ${esc(priceWho)}，收录车型价格 ${(lo / 10000).toFixed(2)}–${(hi / 10000).toFixed(2)} 万元）${only6 ? '；已按「6 人以上」只显示 6/7 座车型' : ''}，换组条件试试。</div>`;
    seriesSig = '';
    state.seriesPage = 0;
    state.seriesExpanded = false;
    if (trimRowsEl) trimRowsEl.innerHTML = '';
  } else {
    // 系列排序：先按厂商（销量降序，同厂商相邻），同厂商内按系列名首字母升序（中文按拼音，比较前去掉品牌前缀）
    const seriesEntries = [...groups.entries()].sort((a, b) => {
      const ma = a[1][0], mb = b[1][0];
      return (brandRank.get(ma.brand) ?? 999) - (brandRank.get(mb.brand) ?? 999)
        || collateZh(seriesSortKey(ma), seriesSortKey(mb))
        || String(a[0]).localeCompare(String(b[0]));
    });
    seriesListEl.innerHTML = `<div class="chips">${seriesEntries.map(([key, items]) => {
      const on = state.seriesPick === key;
      const ps = items.map(priceOf);
      const lo = Math.min(...ps) / 10000, hi = Math.max(...ps) / 10000;
      const range = lo === hi ? `${lo.toFixed(2)}万` : `${lo.toFixed(2)}–${hi.toFixed(2)}万`;
      return `<button type="button" class="chip ${on ? 'on' : ''}" data-series="${esc(key)}" aria-pressed="${on}">${esc(seriesLabelOf(items))} · ${items.length} 款 · ${range}</button>`;
    }).join('')}</div><div class="seriespager" id="seriesPager"></div>`;
    // 筛选条件变化（可选系列集合变化）时回到第 1 页并收起「展开全部」
    const sig = seriesEntries.map(([k]) => k).join('\u0001');
    if (sig !== seriesSig) { seriesSig = sig; state.seriesPage = 0; state.seriesExpanded = false; }
    seriesListEl.querySelectorAll('.chip').forEach(b => b.onclick = () => {
      const k = b.dataset.series;
      state.seriesPick = state.seriesPick === k ? null : k;
      if (state.seriesPick) showModelPane('trim');
      renderFilters();
    });
    applySeriesPager();
    if (trimRowsEl) {
      if (state.seriesPick && groups.has(state.seriesPick)) {
        // 配置按售价升序，同价按配置名
        const items = groups.get(state.seriesPick).slice().sort((a, b) => priceOf(a) - priceOf(b) || collateZh(pickTrimOf(a), pickTrimOf(b)));
        trimRowsEl.innerHTML = `<div class="chips">${items.map(chipHtml).join('')}</div>`;
      } else {
        trimRowsEl.innerHTML = '';
      }
      trimRowsEl.querySelectorAll('.chip').forEach(b => b.onclick = () => toggleModel(b.dataset.id));
    }
  }
  document.getElementById('selectedCount').textContent = `已选 ${state.selected.length} / 10 款`;
  // 抽屉左侧导航小字摘要：「筛选」显示已选条件数，「系列」显示可选系列数，「配置」显示当前系列与配置数
  const filterCount = state.priceFilters.length + state.brandFilters.length;
  let trimSub = '未选系列';
  if (state.seriesPick && groups.has(state.seriesPick)) {
    const it = groups.get(state.seriesPick);
    trimSub = `${it[0].series} · ${it.length} 款`;
  }
  const dims = { dimFilterSub: filterCount ? `已选 ${filterCount} 项` : '全部', dimSeriesSub: `${groups.size} 个系列`, dimTrimSub: trimSub };
  Object.entries(dims).forEach(([id, txt]) => { const el = document.getElementById(id); if (el) el.textContent = txt; });
}
// 「系列」面板翻页：默认最多显示 3 行芯片；底部提供 上一页 / 下一页 与「展开全部」（展开后为「收起」）。
// 行数按实际布局测量（不同屏宽每行芯片数不同），仅在面板可见时折叠；面板隐藏时保持全部芯片，切入「系列」时再计算。
function applySeriesPager() {
  const wrap = document.getElementById('seriesList');
  if (!wrap) return;
  const chips = [...wrap.querySelectorAll('.chip')];
  const pager = wrap.querySelector('#seriesPager');
  if (!chips.length || !pager) return;
  const measurable = wrap.clientWidth > 0 && wrap.offsetParent !== null; // 用容器判断可见性（首枚芯片可能正处于上一页的隐藏态）
  let pages = null;
  if (measurable) {
    pages = [];
    let start = 0;
    while (start < chips.length) {
      for (let i = 0; i < start; i++) chips[i].classList.add('pg-hide');
      for (let i = start; i < chips.length; i++) chips[i].classList.remove('pg-hide');
      let rows = 0, prevTop = null, end = chips.length;
      for (let i = start; i < chips.length; i++) {
        const top = chips[i].offsetTop;
        if (prevTop === null || Math.abs(top - prevTop) > 1) {
          rows++;
          prevTop = top;
          if (rows > 3) { end = i; break; }
        }
      }
      if (end <= start) end = start + 1; // 兜底：至少前进 1 个芯片，避免死循环
      pages.push([start, end]);
      start = end;
    }
  }
  const total = chips.length;
  if (!pages) {
    chips.forEach(c => c.classList.remove('pg-hide'));
    pager.innerHTML = '';
    return;
  }
  const totalPages = pages.length;
  if (totalPages <= 1) {
    chips.forEach(c => c.classList.remove('pg-hide'));
    pager.innerHTML = '';
    return;
  }
  if (state.seriesPage >= totalPages) state.seriesPage = totalPages - 1;
  if (state.seriesPage < 0) state.seriesPage = 0;
  if (state.seriesExpanded) {
    chips.forEach(c => c.classList.remove('pg-hide'));
    pager.innerHTML = `<span class="pginfo" aria-live="polite">全部 ${total} 个系列</span><span class="spacer"></span><button type="button" class="pinbtn pgbtn" data-pg="collapse">收起</button>`;
  } else {
    const [s, e] = pages[state.seriesPage];
    chips.forEach((c, i) => c.classList.toggle('pg-hide', i < s || i >= e));
    pager.innerHTML = `<span class="pginfo" aria-live="polite">第 ${state.seriesPage + 1} / ${totalPages} 页 · 共 ${total} 个系列</span><span class="spacer"></span>`
      + `<button type="button" class="pinbtn pgbtn" data-pg="prev" ${state.seriesPage === 0 ? 'disabled' : ''}>上一页</button>`
      + `<button type="button" class="pinbtn pgbtn" data-pg="next" ${state.seriesPage === totalPages - 1 ? 'disabled' : ''}>下一页</button>`
      + `<button type="button" class="pinbtn pgbtn" data-pg="expand">展开全部</button>`;
  }
  pager.querySelectorAll('[data-pg]').forEach(btn => {
    btn.onclick = () => {
      const act = btn.dataset.pg;
      if (act === 'prev') state.seriesPage = Math.max(0, state.seriesPage - 1);
      else if (act === 'next') state.seriesPage = Math.min(totalPages - 1, state.seriesPage + 1);
      else if (act === 'expand') state.seriesExpanded = true;
      else if (act === 'collapse') state.seriesExpanded = false;
      applySeriesPager();
    };
  });
}
let seriesPagerResizeT = null;
window.addEventListener('resize', () => {
  clearTimeout(seriesPagerResizeT);
  seriesPagerResizeT = setTimeout(applySeriesPager, 120);
});
// 车型筛选抽屉：左侧维度导航（筛选 / 系列 / 配置）切换右侧选项面板
function showModelPane(dim) {
  const tabs = [...document.querySelectorAll('#modelDrawer .mdtab')];
  const panes = [...document.querySelectorAll('#modelDrawer .mdpane')];
  tabs.forEach(t => { const on = t.dataset.dim === dim; t.classList.toggle('on', on); t.setAttribute('aria-expanded', on ? 'true' : 'false'); });
  panes.forEach(p => { const on = p.dataset.pane === dim; p.classList.toggle('on', on); });
  if (dim === 'series') applySeriesPager();
}
(function initModelDrawer() {
  const tabs = [...document.querySelectorAll('#modelDrawer .mdtab')];
  if (!tabs.length) return;
  tabs.forEach(tab => tab.addEventListener('click', () => showModelPane(tab.dataset.dim)));
})();
function phaseRowHtml(p) {
  return `<div class="mf-phase">
    <label>起始月<input type="number" class="mf-from" min="1" step="1" value="${esc(p.from)}"></label>
    <label>结束月<input type="number" class="mf-to" min="1" step="1" value="${esc(p.to)}"></label>
    <label>月供 ¥<input type="number" class="mf-m" min="0" step="100" value="${esc(p.m)}"></label>
    <button type="button" class="mf-rm" title="删除该分段" aria-label="删除该分段">×</button>
  </div>`;
}
function manualFormHtml(id) {
  if (!manualDraft || manualDraft.modelId !== id) return '';
  const d = manualDraft;
  const phases = (Array.isArray(d.phases) && d.phases.length) ? d.phases : [{ from: 1, to: d.term || 60, m: 0 }];
  return `<form class="manual-form" data-manual-form="${esc(id)}" novalidate>
    <div class="mf-title">${d.editId ? '编辑手动方案' : '新增手动方案'}（仅保存在本机浏览器，不属官方数据）</div>
    <div class="mf-grid">
      <label>方案名（可选）<input type="text" name="name" maxlength="40" value="${esc(d.name || '')}" placeholder="手动方案"></label>
      <label>首付 ¥<input type="number" name="down" min="0" step="100" value="${esc(d.down ?? 0)}"></label>
      <label>期数<input type="number" name="term" min="1" max="360" step="1" value="${esc(d.term ?? 60)}"></label>
      <label>尾款 ¥<input type="number" name="tail" min="0" step="100" value="${esc(d.tail ?? 0)}"></label>
      <label>总利息 ¥（可空）<input type="number" name="interest" min="0" step="100" value="${esc(d.interest ?? '')}" placeholder="未公布"></label>
    </div>
    <div class="mf-phases">
      <div class="mf-ptitle">月供分段（第 1 期到最后一期必须连续覆盖，不能有空缺或重叠）：</div>
      <div class="mf-phase-rows">${phases.map(phaseRowHtml).join('')}</div>
      <button type="button" class="pinbtn mf-add" data-mf-add>＋ 添加分段</button>
    </div>
    <div class="mf-error" role="alert" hidden></div>
    <div class="mf-actions">
      <button type="submit" class="pinbtn mf-save">保存并选中</button>
      <button type="button" class="pinbtn" data-mf-cancel>取消</button>
    </div>
  </form>`;
}
// 已选车型卡片标题拆两行：第一行「品牌 + 系列」（系列名已含品牌时不再重复），第二行「配置名」（model 去掉系列前缀）
function pickSeriesOf(m) {
  const s = String(m.series || '').trim(), b = String(m.brand || '').trim();
  if (!s) return b;
  return s.startsWith(b) ? s : `${b} ${s}`;
}
function pickTrimOf(m) {
  if (typeof m.trim === 'string' && m.trim) return m.trim;
  const s = String(m.series || '').trim(), mdl = String(m.model || '').trim();
  if (!s || !mdl) return mdl;
  let t = '';
  if (mdl.startsWith(s)) t = mdl.slice(s.length);
  else { const i = mdl.indexOf(s); if (i >= 0) t = mdl.slice(i + s.length); }
  t = t.replace(/^\s*(?:\+|＋|·|-|—)\s*/, '').trim();
  return t || mdl;
}
// 分段月供文本（弹窗与保存图片共用）：如「第 1–36 期 ¥3,397；第 37–60 期 ¥3,820」
function phaseTxtOf(sc) {
  return ((sc && sc.phases) || []).map(ph => ph.from === ph.to ? `第 ${ph.from} 期 ${yuan(ph.m)}` : `第 ${ph.from}–${ph.to} 期 ${yuan(ph.m)}`).join('；');
}
// ---------- 国标符合（第 5 区顶部卡片 / 政策表「已选车型」列 / 成本明细弹窗 / 保存图片） ----------
// 口径：policies 中 compliance === true 的行为可判定国标；车型 policy_compliance 缺省记录按未核实（unverified）。
// 「符合」= 厂商公开宣称达标或公开配置已具备，不等于第三方认证，最终以合格证与公告批次为准。
const COMPLIANCE_STATUS = {
  met: { label: '符合', mark: '✓' },
  not_met: { label: '不符合', mark: '✕' },
  unverified: { label: '未核实', mark: '?' }
};
const compliancePolicies = () => (DATA.policies || []).filter(p => p && p.compliance === true);
const fullModelName = m => `${pickSeriesOf(m)} ${pickTrimOf(m)}`.replace(/\s+/g, ' ').trim();
const compactModelName = m => `${m.series || m.brand || ''} ${pickTrimOf(m)}`.replace(/\s+/g, ' ').trim();
function modelPolicyCompliance(m) {
  const list = compliancePolicies();
  const map = m && isPlainObj(m.policy_compliance) ? m.policy_compliance : {};
  let met = 0, notMet = 0, recorded = 0;
  const rows = list.map(p => {
    const rec = isPlainObj(map[p.id]) ? map[p.id] : null;
    const status = rec && COMPLIANCE_STATUS[rec.status] ? rec.status : 'unverified';
    if (rec) recorded++;
    if (status === 'met') met++;
    else if (status === 'not_met') notMet++;
    return { policy: p, status, basis: rec && typeof rec.basis === 'string' ? rec.basis : '', source: rec && typeof rec.source === 'string' ? rec.source : null };
  });
  return { total: list.length, met, notMet, unverified: list.length - met - notMet, recorded, rows };
}
let complianceMetaCache = null;
function complianceMeta() {
  if (complianceMetaCache) return complianceMetaCache;
  let models = 0, verifiedAt = '';
  (DATA.models || []).forEach(m => {
    const map = m && isPlainObj(m.policy_compliance) ? m.policy_compliance : null;
    if (!map || !Object.keys(map).length) return;
    models++;
    Object.keys(map).forEach(k => {
      const d = map[k] && map[k].verified_at;
      if (typeof d === 'string' && d > verifiedAt) verifiedAt = d;
    });
  });
  complianceMetaCache = { models, verifiedAt };
  return complianceMetaCache;
}
// 数量口径的达成情况：符合 X / N 项 · 不符合 Y · 未核实 Z（不写百分比）；完全未录入的车型只标「暂无记录」
function complianceCountHtml(co) {
  if (!co.recorded) return `<span class="polsum-none" title="该车型尚未录入国标符合数据，${co.total} 项国标均按未核实处理">暂无记录</span>`;
  const parts = [`<b class="polsum-met">符合 ${co.met} / ${co.total} 项</b>`];
  if (co.notMet) parts.push(`<span class="polsum-nm">不符合 ${co.notMet}</span>`);
  if (co.unverified) parts.push(`<span class="polsum-un">未核实 ${co.unverified}</span>`);
  return parts.join('<span class="polsum-sep">·</span>');
}
// 政策表「已选车型」单元格：按 符合 / 不符合 / 未核实 三组小号胶囊列出已选车型（非国标政策行显示不适用）
function policyComplianceCellHtml(p, sel) {
  if (p.compliance !== true) return '<span class="muted">不适用（政策）</span>';
  if (!sel.length) return '<span class="muted">未选择车型</span>';
  const groups = { met: [], not_met: [], unverified: [] };
  sel.forEach(({ m }) => {
    const map = m && isPlainObj(m.policy_compliance) ? m.policy_compliance : {};
    const rec = isPlainObj(map[p.id]) ? map[p.id] : null;
    const status = rec && COMPLIANCE_STATUS[rec.status] ? rec.status : 'unverified';
    const full = fullModelName(m);
    const tip = rec && rec.basis ? `${full}｜${COMPLIANCE_STATUS[status].label}：${rec.basis}` : `${full}｜未核实：暂无国标核验记录`;
    groups[status].push(`<span class="polpill ${status}" title="${esc(tip)}">${esc(compactModelName(m))}</span>`);
  });
  return ['met', 'not_met', 'unverified'].filter(k => groups[k].length).map(k =>
    `<div class="polpgroup"><span class="polplabel ${k}">${COMPLIANCE_STATUS[k].label}</span><span class="polpitems">${groups[k].join('')}</span></div>`
  ).join('');
}
function renderPolicyViews() {
  const policies = DATA.policies || [];
  const cps = compliancePolicies();
  const sel = state.selected.map(id => ({ id, m: byId(id) })).filter(x => x.m);
  const meta = complianceMeta();
  const sumEl = document.getElementById('policySummary');
  if (sumEl) {
    // 视觉与「已选车型」.pick 卡片一致：网格布局 + 圆点 / 车系 + 右侧数量 / 徽章 + 配置名 + 2 列统计面板 + 底部操作
    const cards = sel.map(({ id, m }, i) => {
      const co = modelPolicyCompliance(m);
      const seriesName = pickSeriesOf(m), trimName = pickTrimOf(m);
      const verdict = !co.recorded
        ? '<span class="pick-badge gate-noscheme">暂无记录</span>'
        : (co.notMet
          ? `<span class="pick-badge gate-over" title="不符合 ${co.notMet} 项">存在不符合</span>`
          : '<span class="pick-badge gate-neutral" title="已核验项中未见不符合；未核验项不等同于符合">未见不符合</span>');
      const primary = co.recorded
        ? `<span class="pick-price">符合 ${co.met}/${co.total} 项</span>`
        : '<span class="pick-price">未核实</span>';
      const stats = co.recorded
        ? [
          ['符合', `${co.met} 项`],
          ['不符合', `${co.notMet} 项`],
          ['未核实', `${co.unverified} 项`],
          ['已核验', `${co.recorded} 项`]
        ]
        : [
          ['符合', '—'],
          ['不符合', '—'],
          ['未核实', `${co.total} 项`],
          ['已核验', '暂无记录']
        ];
      const metaTxt = co.recorded
        ? `口径：公开宣称达标 / 公开配置具备 · 核验 ${meta.verifiedAt || '—'}`
        : `尚未录入国标符合数据 · 共 ${co.total} 项按未核实处理`;
      const nm = `${seriesName} ${trimName}`.replace(/\s+/g, ' ').trim();
      return `<article class="polpick" data-id="${esc(id)}">
        <div class="head">
          <div class="pick-h1">
            <strong><span class="dot" style="background:${COLORS[i] || '#9aa5a1'}"></span>${esc(seriesName)}</strong>
            <span class="pick-head-r">${primary}${verdict}</span>
          </div>
          <div class="pick-h2">${esc(trimName)}</div>
        </div>
        <div class="pick-stats">${stats.map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>
        <div class="pick-foot">
          <span class="pick-meta">${esc(metaTxt)}</span>
          <span class="pick-acts">
            <button type="button" class="sortbtn" data-move="-1" data-id="${esc(id)}" title="左移（已选车型卡片、表 1、表 2 与国标卡片、政策表同步；图表按价格排序不受影响）" aria-label="左移 ${esc(nm)}" ${i === 0 ? 'disabled' : ''}>←</button>
            <button type="button" class="sortbtn" data-move="1" data-id="${esc(id)}" title="右移（已选车型卡片、表 1、表 2 与国标卡片、政策表同步；图表按价格排序不受影响）" aria-label="右移 ${esc(nm)}" ${i === sel.length - 1 ? 'disabled' : ''}>→</button>
          </span>
        </div>
      </article>`;
    }).join('');
    sumEl.innerHTML = `<div class="polsum-head"><b>已选车型国标符合情况</b><span class="muted">共 ${cps.length} 项国标${meta.models ? ` · 已收录 ${meta.models} 款车型` : ''}</span></div>` +
      (cards ? `<div class="polsum-list">${cards}</div>` : '<div class="muted">未选择车型</div>') +
      `<div class="polsum-note muted">「符合」按厂商公开宣称达标或公开配置已具备的口径，不等于第三方认证，最终以机动车整车出厂合格证与工信部公告批次为准；未录入的车型显示「暂无记录」，按未核实处理，不计为符合或不符合。${meta.verifiedAt ? `数据核验日 ${esc(meta.verifiedAt)}。` : ''}</div>`;
    // 左右移动：与已选车型卡片 / 表 1 / 表 2 共用 moveSelected() 与同一 state.selected 顺序
    sumEl.querySelectorAll('.sortbtn').forEach(btn => btn.onclick = () => moveSelected(btn.dataset.id, Number(btn.dataset.move)));
  }
  const body = document.getElementById('policyBody');
  if (body) {
    body.innerHTML = policies.map(p => `<tr>
      <td><span class="poltag ${esc(p.status_key)}">${esc(p.status)}</span></td>
      <td class="polcode">${esc(p.code)}</td>
      <td class="poltitle"><b>${esc(p.title)}</b><br><span class="polwhat">${esc(p.what)}</span></td>
      <td>${esc(p.when)}</td>
      <td class="polimpact">${esc(p.impact)}</td>
      <td class="polmodels">${policyComplianceCellHtml(p, sel)}</td>
      <td class="polsrc">${(p.sources || []).map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.label)}</a>`).join('')}</td>
    </tr>`).join('') || '<tr><td colspan="7" class="muted">暂无政策数据</td></tr>';
  }
  const countEl = document.getElementById('policyCount');
  if (countEl) countEl.textContent = String(policies.length);
}
// 车型卡片「成本明细」卡片式弹窗：按「每月三件事 → 提车一次性 → 5 年总账」三段结构化展示，
// 与车型卡片徽章「每月最低需要」、表 1「三、每月成本（三件事）」与对比视图构成图同口径（costParts）。
function pickModalBody(m, sc, ctx) {
  const { c, bs, aff, sx } = ctx;
  const p = aff.p;
  const park = c.parkHome + c.parkWork + c.parkTemp;
  const phaseTxt = phaseTxtOf(sc);
  const segPct = v => (p.required > 0 ? (v / p.required * 100) : 0).toFixed(2);
  const share = v => p.required > 0 ? Math.round(v / p.required * 100) : 0;
  const resRate = sx ? sx.resRate : (m.res_default ?? state.resRate);
  const resVal = sx ? sx.res : m.price * resRate / 100;
  const total = sx ? sx.cum[BASE_MONTHS] : null;
  const net = sx ? sx.net[BASE_MONTHS] : null;
  const capInside = bs.cap > 0 && p.required > 0 && bs.cap < p.required;
  const capPos = capInside ? (bs.cap / p.required * 100).toFixed(2) : 0;
  const evCounted = energyCounted(m, c);
  return `<div class="pm-hero">
    <div class="pm-hero-main">
      <div class="pm-kicker">每月最低需要（元/月）</div>
      <div class="pm-big">${yuan(p.required)}<span>/月</span></div>
    </div>
    <div class="pm-verdict">
      <span class="pick-badge ${aff.cls}">${aff.status}</span>
      <div class="pm-limit">建议上限 ${yuan(bs.cap)}/月<br>${esc(aff.diff)}</div>
    </div>
  </div>
  <div class="pm-barwrap">
    <div class="pm-bar" role="img" aria-label="每月最低需要构成：车本身月供 ${yuan(p.peak)}、固定开销 ${yuan(p.fixed)}、浮动开销 ${yuan(p.variable)}">
      <span class="pseg pseg-loan" style="width:${segPct(p.peak)}%"></span>
      <span class="pseg pseg-fixed" style="width:${segPct(p.fixed)}%"></span>
      <span class="pseg pseg-var" style="width:${segPct(p.variable)}%"></span>
      ${capInside ? `<span class="pm-cap" style="left:${capPos}%" title="建议上限 ${yuan(bs.cap)}/月"></span>` : ''}
    </div>
    <div class="pm-barlegend">
      <span><i class="pdot pdot-loan"></i>车本身月供 ${yuan(p.peak)} · ${share(p.peak)}%</span>
      <span><i class="pdot pdot-fixed"></i>固定开销 ${yuan(p.fixed)} · ${share(p.fixed)}%</span>
      <span><i class="pdot pdot-var"></i>浮动开销（随车型）${yuan(p.variable)} · ${share(p.variable)}%</span>
      ${capInside ? `<span class="pm-caplegend">┆ 建议上限 ${yuan(bs.cap)}</span>` : ''}
    </div>
  </div>
  <div class="pm-parts">
    <div class="pm-part pm-part-loan">
      <div class="pm-part-h"><span><i class="pdot pdot-loan"></i>① 车本身月供</span><span class="muted">月供峰值</span></div>
      <div class="pm-part-v">${yuan(p.peak)}<small>/月</small></div>
      <div class="pm-part-d">${esc(phaseTxt)}${p.tail ? `；第 ${p.term} 月另需尾款 ${yuan(p.tail)}` : ''}</div>
    </div>
    <div class="pm-part pm-part-fixed">
      <div class="pm-part-h"><span><i class="pdot pdot-fixed"></i>② 固定开销</span><span class="muted">不随车型</span></div>
      <div class="pm-part-v">${yuan(p.fixed)}<small>/月</small></div>
      <ul class="pm-list">
        <li><span>停车（家+公司+临停）</span><b>${yuan(park)}</b></li>
        <li><span>高速通行</span><b>${yuan(c.highway)}</b></li>
        <li><span>轮胎均摊</span><b>${yuan(c.tire)}</b></li>
        <li><span>保养 / 修车预留 / 洗车</span><b>${yuan(c.maintTotal)}</b></li>
      </ul>
    </div>
    <div class="pm-part pm-part-var">
      <div class="pm-part-h"><span><i class="pdot pdot-var"></i>③ 浮动开销</span><span class="muted">随车型</span></div>
      <div class="pm-part-v">${yuan(p.variable)}<small>/月</small></div>
      <ul class="pm-list">
        <li><span>能源费${evCounted ? '' : '（未计）'}</span><b>${evCounted ? yuan(p.energy) : '—'}</b></li>
        <li><span>续保月均${c.incIns ? '' : '（未计入）'}</span><b>${c.incIns ? yuan(p.insMonthly) : '—'}</b></li>
        ${p.baas ? `<li><span>电池租用</span><b>${yuan(p.baas)}</b></li>` : ''}
      </ul>
      ${p.energyNote ? `<div class="pm-part-warn">${esc(p.energyNote)}</div>` : ''}
    </div>
  </div>
  <div class="pm-read">每月最低需要 = ① 车本身月供 + ② 固定开销 + ③ 浮动开销（与车型卡片徽章、表 1「三、每月成本（三件事）」同口径）；按所选方案与当前输入估算，不是实际账单。</div>
  <div class="pm-sec">
    <div class="pm-sech"><span class="pm-secnum">2</span>提车一次性 <span class="muted">提车那天要准备的钱，不计入每月三件事</span></div>
    <div class="pm-tiles">
      <div class="pm-tile pm-tile-total"><span>提车一次性合计</span><b>${yuan(p.upfront)}</b></div>
      <div class="pm-tile"><span>首付</span><b>${yuan(p.down)}</b></div>
      <div class="pm-tile"><span>购置税与上牌</span><b>${yuan(p.tax)}</b></div>
      <div class="pm-tile"><span>首年保险</span><b>${c.incIns ? yuan(p.ins1) : '未计入'}</b></div>
      <div class="pm-tile"><span>家充桩安装</span><b>${yuan(p.charger)}</b></div>
    </div>
    ${p.tail ? `<div class="pm-callout"><b>尾款提示</b>：第 ${p.term} 月另有尾款 ${yuan(p.tail)}，需提前预留（未计入月供，已计入 5 年总支出）。</div>` : ''}
  </div>
  <div class="pm-sec">
    <div class="pm-sech"><span class="pm-secnum">3</span>5 年总账 <span class="muted">回血成本 = 5 年总支出 − 5 年后卖车残值</span></div>
    <div class="pm-eq">
      <div class="pm-eq-item"><span>5 年总支出</span><b>${total != null ? yuan(total) : '—'}</b><small>5 年实际花出去的钱</small></div>
      <span class="pm-op">−</span>
      <div class="pm-eq-item"><span>5 年后残值（残值率 ${resRate}%）</span><b>${yuan(resVal)}</b><small>卖车可变现，不是额外收益</small></div>
      <span class="pm-op">=</span>
      <div class="pm-eq-item pm-eq-res"><span>5 年净成本</span><b>${net != null ? yuan(net) : '—'}</b><small>${net != null ? '≈ ' + yuan(net / BASE_MONTHS) + '/月' : ''}</small></div>
    </div>
  </div>
  ${pickModalComplianceHtml(m)}`;
}
// 碰撞安全与维修性胶囊行（C-IASI 四指数 + C-NCAP 星级）：批次与来源进 tooltip，无记录不渲染胶囊
const CIRAS_LABEL = { 'G+': '优秀+', G: '优秀', A: '良好', M: '一般', P: '较差' };
function cirasTip(prefix, g, basis, source) {
  return `${prefix}${esc(CIRAS_LABEL[g] || g)}（相对评级，非维修报价）${basis ? ' · ' + esc(basis) : ''}${source ? ' · 来源 ' + esc(source) : ''}`;
}
function cirasChip(g, label, basis, source) {
  if (!g) return '';
  const cls = g === 'G+' ? 'gplus' : String(g).toLowerCase();
  return `<span class="ciras ciras-${cls}" title="${esc(cirasTip(`C-IASI ${label}分指数：`, g, basis, source))}">${esc(label)}-${esc(g)}</span>`;
}
function safetyLineOf(m) {
  // 保存图片用单行文本版（与 safetyCapsulesHtml 同数据同口径）：固定列全部测评项目
  const miss = (checked) => (checked ? '暂无测试' : '待核实');
  const iasiItems = [
    ['乘员安全', m.cias_occupant], ['行人安全', m.cias_pedestrian],
    ['辅助安全', m.cias_assist], ['耐撞与维修经济性', m.repair_economy],
  ].map(([label, g]) => g ? `${label}-${g}` : `${label}-${miss(m.cias_checked)}`).join(' · ');
  const cncap = m.cncap
    ? `星级-${m.cncap}${m.cncap_basis ? `（${m.cncap_basis}）` : ''}`
    : `星级-${miss(m.cncap_checked)}`;
  return [`中保研 C-IASI：${iasiItems}`, `中汽中心：${cncap}`];
}
// 无测评数据时的空态：已核查官网无记录 → 「暂无测试」；未核查 → 「待核实」
function safetyMissingTxt(m, checkedKey) {
  return m[checkedKey] ? '暂无测试' : '待核实';
}
// 固定显示全部测评项目（中保研四指数 + 中汽中心星级），无数据的项目显示「暂无测试 / 待核实」
function safetyCapsulesHtml(m) {
  const iasiSlots = [
    ['乘员', m.cias_occupant, 'cias_basis', 'cias_source'],
    ['行人', m.cias_pedestrian, 'cias_basis', 'cias_source'],
    ['辅助', m.cias_assist, 'cias_basis', 'cias_source'],
    ['耐撞', m.repair_economy, 'repair_economy_basis', 'repair_economy_source'],
  ].map(([label, g, basisKey, srcKey]) =>
    g
      ? cirasChip(g, label, m[basisKey], m[srcKey])
      : `<span class="ciras ciras-none" title="${esc(`中保研 ${label}分指数：${safetyMissingTxt(m, 'cias_checked')}（官网已核查无记录为「暂无测试」，本站未核查为「待核实」）`)}">${esc(label)}-${esc(safetyMissingTxt(m, 'cias_checked'))}</span>`
  );
  const cncapSlot = m.cncap
    ? `<span class="ciras ciras-cncap${m.cncap === '五星PLUS' || m.cncap === '五星' ? '' : ' ciras-low'}" title="${esc(`中汽中心 C-NCAP 碰撞测试星级：${m.cncap}${m.cncap_basis ? ' · ' + esc(m.cncap_basis) : ''}${m.cncap_source ? ' · 来源 ' + esc(m.cncap_source) : ''}`)}">${esc('星级-' + m.cncap)}</span>`
    : `<span class="ciras ciras-none" title="${esc(`中汽中心 C-NCAP 碰撞测试：暂无测试（官网已核查无记录）或待核实（本站未核查）`)}">${esc('星级-' + safetyMissingTxt(m, 'cncap_checked'))}</span>`;
  return `<div class="pm-safety">
    <span class="pm-safety-h">碰撞安全与维修性</span>
    <span class="pm-safety-org">中保研</span>${iasiSlots.join('')}
    <span class="pm-safety-org">中汽中心</span>${cncapSlot}
  </div>`;
}
// 成本明细弹窗「4 国标符合」段：数量式达成情况 + 12 项国标胶囊 + 可展开的逐项依据 + 碰撞安全与维修性胶囊行
function pickModalComplianceHtml(m) {
  const co = modelPolicyCompliance(m);
  const pills = co.rows.map(r => {
    const st = COMPLIANCE_STATUS[r.status];
    const short = r.policy.short || r.policy.code;
    return `<span class="polpill ${r.status}" title="${esc(`${short}｜${st.label}：${r.basis || '暂无国标核验记录'}`)}">${st.mark} ${esc(short)}</span>`;
  }).join('');
  const basis = co.rows.map(r => {
    const st = COMPLIANCE_STATUS[r.status];
    const short = r.policy.short || r.policy.code;
    return `<li><span class="polpill ${r.status}">${st.mark} ${esc(short)}</span><b>${st.label}</b> <span class="pm-polbasis">${esc(r.basis || '暂无国标核验记录')}${r.source ? ' ' + linkHtml(r.source) : ''}</span></li>`;
  }).join('');
  return `<div class="pm-sec">
    <div class="pm-sech"><span class="pm-secnum">4</span>国标符合 <span class="muted">共 ${co.total} 项国标</span></div>
    <div class="pm-polsum">${complianceCountHtml(co)}<span class="muted">「符合」按厂商公开宣称 / 公开配置已具备口径，最终以合格证与公告为准；悬停胶囊看依据</span></div>
    <div class="pm-polpills">${pills}</div>
    <details class="pm-polfold"><summary>逐项依据（${co.total} 项）</summary><ul class="pm-pollist">${basis}</ul></details>
    ${safetyCapsulesHtml(m)}
  </div>`;
}
function closePickModal() {
  if (pickModal && !pickModal.hidden) {
    pickModal.hidden = true;
    unlockPageScroll();
    const wrap = document.querySelector('.cfc-page > .wrap');
    if (wrap) wrap.inert = false;
    if (pickOpener && pickOpener.focus) pickOpener.focus();
  }
}
function openPickModal(id, opener) {
  const pageEl = document.querySelector('.cfc-page');
  if (!pageEl) return;
  const m = byId(id), sc = schemeOf(m, id);
  if (!m || !sc) return;
  const c = cfg(), bs = budgetState();
  const aff = affordOf(m, sc, c, bs);
  const sx = series().find(x => x.model.id === id) || null;
  closeZoom(); // 与放大图表浮层互斥：同一时间只开一个模态层
  if (!pickModal) {
    pickModal = document.createElement('div');
    pickModal.id = 'pickModal';
    pickModal.className = 'pickmodal';
    pickModal.hidden = true;
    pickModal.innerHTML = '<div class="pickpanel" role="dialog" aria-modal="true" aria-labelledby="pmTitle">' +
      '<div class="pm-head"><div class="pm-headmain"><h3 id="pmTitle"></h3><div class="pm-sub" id="pmSub"></div></div>' +
      '<button type="button" class="zoomclose pm-close" aria-label="关闭明细">×</button></div>' +
      '<div class="pm-body" id="pmBody"></div>' +
      '<div class="pm-foot"><button type="button" class="pinbtn pm-png" id="pmPng">保存为图片</button>' +
      '<button type="button" class="pinbtn" id="pmCloseBtn">关闭</button>' +
      '<span class="muted pm-foot-note" id="pmFootNote"></span></div></div>';
    pageEl.appendChild(pickModal);
    pickModal.addEventListener('click', ev => { if (ev.target === pickModal) closePickModal(); });
    containModalScroll(pickModal, '.pickpanel');
    pickModal.querySelector('.pm-close').onclick = closePickModal;
    pickModal.querySelector('#pmCloseBtn').onclick = closePickModal;
  }
  const queriedAt = dateStr();
  const dataAt = DATA.snapshot_date || '—';
  document.getElementById('pmTitle').textContent = `${pickSeriesOf(m)} ${pickTrimOf(m)}`.replace(/\s+/g, ' ').trim();
  document.getElementById('pmSub').innerHTML =
    `<span class="pm-price">${yuan(m.price)}</span><span>权益后裸车价${m.list_price && m.list_price !== m.price ? '（指导价 ' + yuan(m.list_price) + '）' : ''}</span>` +
    `<span class="pick-badge ${aff.cls}">${aff.status}</span>` +
    `<span class="pm-channel">${channelBadgesHtml(m)}</span>` +
    `<span class="pm-time" title="截图传播或留存时请保留本行日期信息">数据更新于 ${esc(dataAt)} · 查询日期 ${esc(queriedAt)}</span>` +
    `<span class="pm-scheme-txt">方案：${esc(sc.name)} · ${sc.term} 期 · 首付 ${yuan(sc.down)} · 月供（首期）${yuan(monthlyLoan(sc, 1))} · 尾款 ${sc.tail ? yuan(sc.tail) : '无'} · 总利息 ${sc.interest == null ? '未公布' : yuan(sc.interest)}</span>`;
  const footNote = document.getElementById('pmFootNote');
  if (footNote) footNote.textContent = `数据更新于 ${dataAt} · 查询日期 ${queriedAt} · 估算口径：保险按车价估算、能源费按 CLTC 电耗与续航达成率估算、残值 = 裸车价 × 残值率；实际价格与金融方案以品牌官方为准。`;
  document.getElementById('pmBody').innerHTML = pickModalBody(m, sc, { c, bs, aff, sx });
  const pngBtn = document.getElementById('pmPng');
  if (pngBtn) pngBtn.onclick = () => savePickPng(id);
  pickModal.hidden = false;
  lockPageScroll();
  // 模态期间把背景内容设为 inert：键盘/读屏不可操作背景，弹窗内容不会因背景状态变化而过期
  const wrap = pageEl.querySelector('.wrap');
  if (wrap) wrap.inert = true;
  pickOpener = opener || null;
  const closeBtn = pickModal.querySelector('.pm-close');
  if (closeBtn) closeBtn.focus();
}
// 车型卡片「保存为图片」：Canvas 2D 手绘一张信息卡 PNG（不引入外部库），内容与展开的成本明细一致
function savePickPng(id) {
  const m = byId(id), sc = schemeOf(m, id);
  if (!m || !sc) return;
  const c = cfg(), bs = budgetState();
  const aff = affordOf(m, sc, c, bs), p = aff.p;
  const sx = series().find(x => x.model.id === id) || null;
  const FONT = 'system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
  const W = 760, PAD = 28, DPR = 2;
  const INK = '#1f2328', MUTED = '#6b7280', LINE = '#e5e7eb', BG = '#ffffff';
  const C_LOAN = '#2563eb', C_FIXED = '#0b7a5b', C_VAR = '#d97706';
  const measure = document.createElement('canvas').getContext('2d');
  let y = PAD;
  const drawFns = [];
  const wrap = (text, font, maxW) => {
    measure.font = font;
    const out = [];
    let cur = '';
    for (const ch of String(text)) {
      if (cur && measure.measureText(cur + ch).width > maxW) { out.push(cur); cur = ch; }
      else cur += ch;
    }
    if (cur) out.push(cur);
    return out.length ? out : [''];
  };
  const addText = (text, { font = `13px ${FONT}`, color = INK, lh = 19, gap = 0 } = {}) => {
    const lines = wrap(text, font, W - PAD * 2);
    const startY = y;
    drawFns.push(ctx => {
      ctx.font = font; ctx.fillStyle = color; ctx.textBaseline = 'top'; ctx.textAlign = 'left';
      lines.forEach((ln, i) => ctx.fillText(ln, PAD, startY + i * lh));
    });
    y += lines.length * lh + gap;
  };
  const addRow = (label, value, { bold = false, sub = '', valColor = INK } = {}) => {
    const font = `${bold ? '700' : '600'} 15px ${FONT}`;
    const startY = y;
    drawFns.push(ctx => {
      ctx.textBaseline = 'top';
      ctx.font = font; ctx.fillStyle = INK; ctx.textAlign = 'left';
      ctx.fillText(label, PAD, startY);
      ctx.textAlign = 'right'; ctx.fillStyle = valColor;
      ctx.fillText(value, W - PAD, startY);
      ctx.textAlign = 'left';
    });
    y += 22;
    if (sub) addText(sub, { font: `12px ${FONT}`, color: MUTED, lh: 17 });
    y += 8;
  };
  const addSep = () => {
    const startY = y + 4;
    drawFns.push(ctx => { ctx.strokeStyle = LINE; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(PAD, startY + 0.5); ctx.lineTo(W - PAD, startY + 0.5); ctx.stroke(); });
    y += 14;
  };
  const addBar = (parts, total) => {
    const startY = y, H = 16, bw = W - PAD * 2;
    drawFns.push(ctx => {
      let x = PAD;
      parts.forEach(([val, color]) => {
        const w = total > 0 ? bw * val / total : 0;
        if (w > 0) { ctx.fillStyle = color; ctx.fillRect(x, startY, Math.max(1, w), H); }
        x += w;
      });
    });
    y += H + 10;
  };
  const park = c.parkHome + c.parkWork + c.parkTemp;
  const phaseTxt = phaseTxtOf(sc);
  const exportedAt = dateStr();
  const dataAt = DATA.snapshot_date || '—';

  addText(`${m.brand} ${m.series} ${pickTrimOf(m)}`.replace(/\s+/g, ' ').trim(), { font: `700 22px ${FONT}`, lh: 30, gap: 2 });
  addText(`数据更新于 ${dataAt} · 查询日期 ${exportedAt}`, { font: `12px ${FONT}`, color: MUTED, lh: 17, gap: 2 });
  addText(`权益后裸车价 ${yuan(m.price)}${m.list_price && m.list_price !== m.price ? `（指导价 ${yuan(m.list_price)}）` : ''} · 预算判断：${aff.status}（建议上限 ${yuan(bs.cap)}/月，${aff.diff}）`, { font: `13px ${FONT}`, color: MUTED, lh: 19, gap: 2 });
  addText(`方案：${sc.name} · ${sc.term} 期 · 首付 ${yuan(sc.down)} · 月供（首期）${yuan(monthlyLoan(sc, 1))} · 尾款 ${sc.tail ? yuan(sc.tail) : '无'} · 总利息 ${sc.interest == null ? '未公布' : yuan(sc.interest)}`, { font: `13px ${FONT}`, lh: 19, gap: 8 });
  addSep();
  addText('每月成本（当前生活方式）', { font: `700 15px ${FONT}`, lh: 22, gap: 4 });
  addBar([[p.peak, C_LOAN], [p.fixed, C_FIXED], [p.variable, C_VAR]], p.required);
  addRow('① 车本身月供（月供峰值）', yuan(p.peak), { sub: phaseTxt + (p.tail ? `；第 ${p.term} 月另需尾款 ${yuan(p.tail)}（需提前预留，未计入月供）` : '') });
  addRow('② 固定开销（不随车型）', yuan(p.fixed), { sub: `停车 ${yuan(park)} · 高速通行 ${yuan(c.highway)} · 轮胎均摊 ${yuan(c.tire)} · 保养 ${yuan(c.maintFee)} · 修车预留 ${yuan(c.repairFee)} · 洗车 ${yuan(c.washFee)}` });
  addRow('③ 浮动开销（随车型）', yuan(p.variable), { sub: `能源费 ${yuan(p.energy)} · 续保月均 ${yuan(p.insMonthly)}${p.baas ? ` · 电池租用 ${yuan(p.baas)}` : ''}${p.energyNote ? `（${p.energyNote}）` : ''}` });
  addRow('每月最低需要（①+②+③）', yuan(p.required), { bold: true });
  addRow('提车一次性', yuan(p.upfront), { bold: true, sub: `首付 ${yuan(p.down)} + 购置税与上牌 ${yuan(p.tax)} + 首年保险 ${c.incIns ? yuan(p.ins1) : '未计入'} + 家充桩 ${yuan(p.charger)}` });
  addSep();
  addText('5 年总账', { font: `700 15px ${FONT}`, lh: 22, gap: 4 });
  if (sx) {
    addRow('5 年总支出', yuan(sx.cum[BASE_MONTHS]));
    addRow(`5 年后残值（估算，残值率 ${sx.resRate}%）`, yuan(sx.res));
    addRow('5 年净成本（总支出 − 残值）', yuan(sx.net[BASE_MONTHS]));
    addRow('5 年全成本月均', yuan(sx.net[BASE_MONTHS] / BASE_MONTHS) + '/月');
  }
  const co = modelPolicyCompliance(m);
  addSep();
  addText(`国标符合（共 ${co.total} 项国标）`, { font: `700 15px ${FONT}`, lh: 22, gap: 4 });
  if (co.recorded) {
    const metList = co.rows.filter(r => r.status === 'met').map(r => r.policy.short || r.policy.code);
    addText(`符合 ${co.met} / ${co.total} 项${co.notMet ? ` · 不符合 ${co.notMet}` : ''}${co.unverified ? ` · 未核实 ${co.unverified}` : ''}${metList.length ? `；符合项：${metList.join('、')}` : ''}`, { font: `13px ${FONT}`, lh: 19 });
  } else {
    addText(`暂无国标符合记录（${co.total} 项国标均未核实）`, { font: `13px ${FONT}`, color: MUTED, lh: 19 });
  }
  addText('口径：厂商公开宣称或公开配置已具备，不等于第三方认证；最终以合格证与工信部公告批次为准。', { font: `11px ${FONT}`, color: MUTED, lh: 16 });
  const scn = safetyLineOf(m);
  if (scn) {
    addSep();
    addText('碰撞安全与维修性', { font: `700 15px ${FONT}`, lh: 22, gap: 4 });
    scn.forEach(t => addText(t, { font: `13px ${FONT}`, lh: 19 }));
    addText('口径：相对评级（第三方测评，非维修报价）；星级为 2023 版规程。', { font: `11px ${FONT}`, color: MUTED, lh: 16 });
  }
  addSep();
  addText(`数据更新于 ${dataAt} · 查询日期 ${exportedAt} · Hong's Site · 新能源车成本预算`, { font: `12px ${FONT}`, color: MUTED, lh: 17 });
  addText('估算口径：保险按车价估算；能源费按 CLTC 电耗与续航达成率估算；残值 = 裸车价 × 残值率（估算）；实际价格与金融方案以品牌官方为准。', { font: `11px ${FONT}`, color: MUTED, lh: 16 });

  const H = Math.ceil(y + PAD);
  const canvas = document.createElement('canvas');
  canvas.width = W * DPR; canvas.height = H * DPR;
  const ctx = canvas.getContext('2d');
  ctx.scale(DPR, DPR);
  ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = LINE; ctx.lineWidth = 1; ctx.strokeRect(0.5, 0.5, W - 1, H - 1);
  drawFns.forEach(fn => fn(ctx));
  const fname = `car-finance-${String(m.series || '').replace(/[\\/:*?"<>|\s]+/g, '-')}-${String(pickTrimOf(m)).replace(/[\\/:*?"<>|\s]+/g, '-')}.png`;
  canvas.toBlob(blob => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = fname;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, 'image/png');
}
function renderPicks() {
  const c0 = cfg(), bs0 = budgetState();
  document.getElementById('picks').innerHTML = state.selected.map((id, i) => {
    const raw = rawById(id);
    const m = byId(id), sc = schemeOf(m, id);
    const bm = m.battery_selected;
    const manualList = getManualSchemes(id);
    const batteryHtml = m.battery_modes && m.battery_modes.length > 1
      ? `<div class="field"><label>电池方案</label><select data-battery="${esc(id)}">${m.battery_modes.map(b => `<option value="${esc(b.id)}" ${b.id === bm.id ? 'selected' : ''}>${esc(b.name)}${b.recommended ? '（推荐）' : ''}</option>`).join('')}</select></div>`
      : '';
    const sortActs = `<button type="button" class="sortbtn" data-move="-1" data-id="${esc(id)}" title="左移（卡片、表 1、表 2 同步；图表按价格排序不受影响）" aria-label="左移 ${esc(m.brand)} ${esc(m.model)}" ${i === 0 ? 'disabled' : ''}>←</button>
      <button type="button" class="sortbtn" data-move="1" data-id="${esc(id)}" title="右移（卡片、表 1、表 2 同步；图表按价格排序不受影响）" aria-label="右移 ${esc(m.brand)} ${esc(m.model)}" ${i === state.selected.length - 1 ? 'disabled' : ''}>→</button>
      <button type="button" class="delbtn" data-del="${esc(id)}" title="移除该车型" aria-label="移除 ${esc(m.brand)} ${esc(m.model)}" ${state.selected.length <= 1 ? 'disabled' : ''}>×</button>`;
    const toggleLabel = manualDraft && manualDraft.modelId === id ? '收起手动方案' : (manualList.length ? '管理手动方案' : '＋ 手动方案');
    const manualToggle = `<button type="button" class="pinbtn manual-toggle" data-manual-toggle="${esc(id)}">${toggleLabel}</button>`;
    const listHtml = manualList.length
      ? `<div class="mf-managed"><span class="mf-managed-k">手动方案：</span>${manualList.map(ms => `<span class="mf-item">${esc(ms.name)} <button type="button" class="mf-link" data-mf-edit="${esc(ms.id)}" data-mid="${esc(id)}">编辑</button><button type="button" class="mf-link" data-mf-del="${esc(ms.id)}" data-mid="${esc(id)}">删除</button></span>`).join('')}</div>`
      : '';
    const formHtml = manualFormHtml(id);
    const manualExtras = (listHtml || formHtml) ? `<div class="manual-box">${listHtml}${formHtml}</div>` : '';
    if (!sc) {
      const note = raw && raw.finance_note ? esc(raw.finance_note) : '';
      return `<article class="pick pick-noscheme" data-id="${esc(id)}">
        <div class="head">
          <div class="pick-h1">
            <strong><span class="dot" style="background:${COLORS[i]}"></span>${esc(pickSeriesOf(m))}</strong>
            <span class="pick-head-r">
              <span class="pick-price">${yuan(m.price)}</span>
              <span class="pick-badge gate-noscheme" title="暂无可用金融方案：请先添加手动方案，或等待官方数据更新">待填方案</span>
            </span>
          </div>
          <div class="pick-h2">${esc(pickTrimOf(m))}</div>
        </div>
        <div class="pick-channel">${channelBadgesHtml(m)}</div>
        ${batteryHtml}
        <div class="pick-noscheme-tip">暂无官方金融方案${note ? '（' + note + '）' : ''}。可点「＋ 手动方案」填写本机方案，保存后即可参与图表与对比表。</div>
        <div class="pick-scheme-row"><span class="pick-noscheme-label">暂无官方方案</span>${manualToggle}</div>
        ${manualExtras}
        <div class="pick-foot">
          <span class="pick-meta">来源：${m.finance_url ? linkHtml(m.finance_url) : (m.spec_url ? linkHtml(m.spec_url) : '无')} · 暂无官方方案</span>
          <span class="pick-acts">${sortActs}</span>
        </div>
      </article>`;
    }
    const recs = schemeRecs(m);
    const recCheap = recs && recs.cheapest && recs.cheapest.verify_status === 'official' ? recs.cheapest.id : null;
    const recPeak = recs && recs.lowPeak && recs.lowPeak.verify_status === 'official' ? recs.lowPeak.id : null;
    const options = m.schemes.map(s => {
      const tag = s.verify_status === 'manual' ? '（手动）' : '';
      let rec = '';
      if (m.schemes.length > 1 && s.verify_status === 'official') {
        const isC = s.id === recCheap, isP = s.id === recPeak;
        rec = isC && isP ? '（推荐方案）' : isC ? '（推荐·钱最少）' : isP ? '（推荐·月供压力最小）' : '';
      }
      return `<option value="${esc(s.id)}" ${s.id === sc.id ? 'selected' : ''}>${esc(s.name)} · ${s.term}期${tag}${rec}</option>`;
    }).join('');
    // 统计项固定五项（首付 / 月供（首期）/ 期数 / 总利息 / 尾款），没有数据的一律写「无」
    const stats = [
      ['首付', yuan(sc.down)],
      ['月供（首期）', yuan(monthlyLoan(sc, 1))],
      ['期数', sc.term + ' 期'],
      ['总利息', sc.interest == null ? '未公布' : yuan(sc.interest)],
      ['尾款', sc.tail ? yuan(sc.tail) : '无']
    ];
    if (m._batteryMonthly) stats.push(['电池租用', yuan(m._batteryMonthly) + '/月']);
    const aff = affordOf(m, sc, c0, bs0);
    const isOfficial = sc.verify_status === 'official', isManual = sc.verify_status === 'manual';
    const tagCls = isManual ? 'manual' : isOfficial ? 'official' : 'media';
    const tagTxt = isManual ? '手动填写' : isOfficial ? '官方' : '媒体转述';
    const srcHtml = isManual ? '来源：本机手动填写（非官方数据）' : `来源：${sc.source ? linkHtml(sc.source) : '无'}`;
    const financeHtml = `金融方案页：${m.finance_url ? linkHtml(m.finance_url) : '无'}`;
    const until = `截止 ${sc.valid_until ? esc(sc.valid_until) : '无'}`;
    return `<article class="pick" data-id="${esc(id)}">
      <div class="head">
        <div class="pick-h1">
          <strong><span class="dot" style="background:${COLORS[i]}"></span>${esc(pickSeriesOf(m))}</strong>
          <span class="pick-head-r">
            <span class="pick-price">${yuan(m.price)}</span>
            <span class="pick-badge ${aff.cls}" title="${esc(pickBadgeTitle(aff, bs0))}">${aff.status}</span>
          </span>
        </div>
        <div class="pick-h2">${esc(pickTrimOf(m))}</div>
      </div>
      <div class="pick-channel">${channelBadgesHtml(m)}</div>
      ${batteryHtml}
      <div class="pick-scheme-row">
        <select data-id="${esc(id)}" aria-label="${esc(m.brand)} ${esc(m.model)} 金融方案">${options}</select>
        ${manualToggle}
      </div>
      ${manualExtras}
      <div class="pick-stats">${stats.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('')}</div>
      <div class="pick-expandrow">
        <button type="button" class="pinbtn pick-expand" data-detail="${esc(id)}" aria-haspopup="dialog" aria-controls="pickModal">查看明细</button>
        <span class="muted pd-hint">每月三件事 + 提车一次性 + 5 年总账 + 国标符合（弹窗）</span>
      </div>
      <div class="pick-foot">
        <span class="pick-meta"><span class="pick-tag ${tagCls}">${tagTxt}</span>${financeHtml} · ${srcHtml} · ${until}</span>
        <span class="pick-acts">${sortActs}</span>
      </div>
    </article>`;
  }).join('');
  // 方案下拉：切换并持久化（renderAll 内写 cfc-selection）
  document.querySelectorAll('#picks select[data-id]').forEach(sel => sel.onchange = () => {
    state.scheme[sel.dataset.id] = sel.value;
    renderAll();
  });
  document.querySelectorAll('#picks .sortbtn').forEach(btn => btn.onclick = () => moveSelected(btn.dataset.id, Number(btn.dataset.move)));
  document.querySelectorAll('#picks .delbtn').forEach(btn => btn.onclick = () => toggleModel(btn.dataset.del));
  // 成本明细：卡片式弹窗（三段结构化：每月三件事 → 提车一次性 → 5 年总账）
  document.querySelectorAll('#picks [data-detail]').forEach(btn => btn.onclick = () => openPickModal(btn.dataset.detail, btn));
  document.querySelectorAll('#picks select[data-battery]').forEach(sel => sel.onchange = () => {
    const id = sel.dataset.battery;
    const cur = state.scheme[id], prevDef = DEFAULT_SCHEME[id];
    state.battery[id] = sel.value;
    refreshDefaultScheme(id); // 按新电池方案的方案列表重算默认
    // 与「用户手动选过的方案不跟随默认」全局规则一致：当前方案为空或仍等于旧默认 → 跟随新默认；
    // 否则保留用户选择（仅当该方案在新电池方案下不存在时才回退新默认）
    if (cur == null || cur === prevDef) state.scheme[id] = DEFAULT_SCHEME[id];
    else if (!(((viewOf(rawById(id)) || {}).schemes) || []).some(s => s.id === cur)) state.scheme[id] = DEFAULT_SCHEME[id];
    renderAll();
  });
  // 手动方案：展开 / 收起表单
  document.querySelectorAll('#picks [data-manual-toggle]').forEach(btn => btn.onclick = () => {
    const id = btn.dataset.manualToggle;
    if (manualDraft && manualDraft.modelId === id) manualDraft = null;
    else manualDraft = { modelId: id, editId: null, name: '', down: 0, term: 60, tail: 0, interest: '', phases: [{ from: 1, to: 60, m: 0 }] };
    renderPicks();
  });
  document.querySelectorAll('#picks [data-mf-edit]').forEach(btn => btn.onclick = () => {
    const id = btn.dataset.mid, sid = btn.dataset.mfEdit;
    const sc = getManualSchemes(id).find(x => x.id === sid);
    if (!sc) return;
    manualDraft = { modelId: id, editId: sc.id, name: sc.name, down: sc.down, term: sc.term, tail: sc.tail, interest: sc.interest == null ? '' : sc.interest, phases: sc.phases.map(p => ({ ...p })) };
    renderPicks();
  });
  document.querySelectorAll('#picks [data-mf-del]').forEach(btn => btn.onclick = () => {
    const id = btn.dataset.mid, sid = btn.dataset.mfDel;
    const list = getManualSchemes(id);
    const sc = list.find(x => x.id === sid);
    if (!sc || !window.confirm(`删除手动方案「${sc.name}」？`)) return;
    manualByModel[id] = list.filter(x => x.id !== sid);
    if (!manualByModel[id].length) delete manualByModel[id];
    saveManualStore();
    if (manualDraft && manualDraft.modelId === id && manualDraft.editId === sid) manualDraft = null;
    refreshDefaultScheme(id);
    const avail = (viewOf(rawById(id)).schemes) || [];
    if (!avail.some(s => s.id === state.scheme[id])) state.scheme[id] = avail.some(s => s.id === DEFAULT_SCHEME[id]) ? DEFAULT_SCHEME[id] : (avail[0] ? avail[0].id : null);
    renderAll();
  });
  document.querySelectorAll('#picks [data-mf-cancel]').forEach(btn => btn.onclick = () => { manualDraft = null; renderPicks(); });
  document.querySelectorAll('#picks .manual-form').forEach(form => {
    form.querySelector('[data-mf-add]').onclick = () => {
      const rows = form.querySelector('.mf-phase-rows');
      const last = rows.querySelector('.mf-phase:last-child');
      let from = 1;
      if (last) { const to = Number(last.querySelector('.mf-to').value) || 0; from = Math.min(359, Math.max(1, to + 1)); }
      const term = Number(form.querySelector('[name="term"]').value) || 60;
      const holder = document.createElement('div');
      holder.innerHTML = phaseRowHtml({ from, to: Math.max(from, term), m: 0 });
      rows.appendChild(holder.firstElementChild);
    };
    form.querySelector('.mf-phase-rows').addEventListener('click', e => {
      const rm = e.target.closest('.mf-rm');
      if (!rm) return;
      if (form.querySelectorAll('.mf-phase').length <= 1) return;
      rm.closest('.mf-phase').remove();
    });
    form.onsubmit = e => {
      e.preventDefault();
      const errEl = form.querySelector('.mf-error');
      const res = buildManualScheme({
        id: manualDraft && manualDraft.editId ? manualDraft.editId : undefined,
        name: form.querySelector('[name="name"]').value,
        down: form.querySelector('[name="down"]').value,
        term: form.querySelector('[name="term"]').value,
        tail: form.querySelector('[name="tail"]').value,
        interest: form.querySelector('[name="interest"]').value,
        phases: [...form.querySelectorAll('.mf-phase')].map(row => ({
          from: row.querySelector('.mf-from').value,
          to: row.querySelector('.mf-to').value,
          m: row.querySelector('.mf-m').value
        }))
      });
      if (!res.ok) {
        if (errEl) { errEl.hidden = false; errEl.textContent = res.error; }
        return;
      }
      const id = manualDraft ? manualDraft.modelId : null;
      if (!id) return;
      const list = (manualByModel[id] || []).slice();
      const idx = list.findIndex(x => x.id === res.scheme.id);
      if (idx >= 0) list[idx] = res.scheme; else list.push(res.scheme);
      manualByModel[id] = list;
      saveManualStore();
      refreshDefaultScheme(id);
      state.scheme[id] = res.scheme.id;
      manualDraft = null;
      renderAll();
    };
  });
}
function buildTangents(pts) {
  const n = pts.length, dx = [], slope = [], tan = new Array(n).fill(0);
  if (n < 2) return tan;
  for (let i = 0; i < n - 1; i++) {
    dx[i] = pts[i + 1].x - pts[i].x;
    slope[i] = (pts[i + 1].y - pts[i].y) / dx[i];
  }
  tan[0] = slope[0]; tan[n - 1] = slope[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (slope[i - 1] * slope[i] <= 0) tan[i] = 0;
    else {
      const w1 = 2 * dx[i] + dx[i - 1], w2 = dx[i] + 2 * dx[i - 1];
      tan[i] = (w1 + w2) / (w1 / slope[i - 1] + w2 / slope[i]);
    }
  }
  return tan;
}
function cubicPath(pts, tan, from, to) {
  if (to <= from) return '';
  let d = `M${pts[from].x.toFixed(1)},${pts[from].y.toFixed(1)}`;
  for (let i = from; i < to; i++) {
    const h = (pts[i + 1].x - pts[i].x) / 3;
    d += ` C${(pts[i].x + h).toFixed(1)},${(pts[i].y + h * tan[i]).toFixed(1)} ${(pts[i + 1].x - h).toFixed(1)},${(pts[i + 1].y - h * tan[i + 1]).toFixed(1)} ${pts[i + 1].x.toFixed(1)},${pts[i + 1].y.toFixed(1)}`;
  }
  return d;
}
const TICK_STEPS = [1000, 2000, 2500, 5000, 10000, 20000, 50000, 100000, 200000, 500000];
function niceStep(maxVal, targetLines) {
  const raw = maxVal / (targetLines || 5);
  return TICK_STEPS.find(step => step >= raw) || Math.ceil(raw / 100000) * 100000;
}
function tickLabel(v) {
  const n = v >= 10000 ? v / 10000 : v / 1000;
  const s = Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, '');
  return s + (v >= 10000 ? 'w' : 'k');
}
// 固定开销左栏汇总：每类当前花销；涉及车型/售价的按已选车型给出约多少到多少
// 每月成本「三件事」（2026-12-27 起，与车型卡片徽章「每月最低需要」同口径）：
// ① 车本身月供 = 月供峰值（各期月供最大值，不含尾款，尾款单独提示）；
// ② 固定开销 = 停车（家 + 公司 + 临时）+ 高速通行 + 轮胎均摊 + 保养 + 修车预留 + 洗车（不随车型）；
// ③ 浮动开销（随车型）= 能源费 + 续保月均 + 电池租用（如有）；
// 每月最低需要 = ① + ② + ③；提车一次性（首付 + 购置税与上牌 + 首年保险 + 家充桩）与残值另列，不进这三件事。
function fixedMonthlyOf(c) {
  return c.parkHome + c.parkWork + c.parkTemp + c.highway + c.maintTotal + c.tire;
}
// 月均养车成本 = ② 固定开销 + ③ 浮动开销（不含月供；不含首年保险与提车一次性）
function monthlyFixedOf(m, c) {
  const energy = energyOf(m, c);
  const insMonthly = c.incIns ? (c.insRenew > 0 ? c.insRenew * 4 / 60 : m.price * 0.0231 * 4 / 60) : 0;
  return fixedMonthlyOf(c) + energy + insMonthly + (m._batteryMonthly || 0);
}
function costParts(m, sc, c) {
  const peak = sc && sc.phases && sc.phases.length ? Math.max(...sc.phases.map(p => p.m)) : 0;
  const fixed = fixedMonthlyOf(c);
  const energy = energyOf(m, c);
  const insMonthly = c.incIns ? (c.insRenew > 0 ? c.insRenew * 4 / 60 : m.price * 0.0231 * 4 / 60) : 0;
  const baas = m._batteryMonthly || 0;
  const variable = energy + insMonthly + baas;
  const required = peak + fixed + variable;
  // 提车一次性：首付 + 购置税与上牌 + 首年保险 + 家充桩
  const tax = taxOf(m.price, c);
  const ins1 = c.incIns ? (c.insFirst > 0 ? c.insFirst : m.price * 0.0289) : 0;
  const down = sc ? (sc.down || 0) : 0;
  const charger = c.chargerFee || 0;
  const upfront = down + tax + ins1 + charger;
  const tail = sc ? (sc.tail || 0) : 0;
  const term = sc ? sc.term : 0;
  // 能源费未计的原因（用于提示）：增程/插混不计；纯电电耗未公布不计；填了实际月电费则计入
  const energyNote = nonEV(m)
    ? `${m.powertrain || '非纯电'}车未计能源费（含油费，实际更高）`
    : (!energyCounted(m, c) ? '电耗未公布，能源费未计（实际更高）' : '');
  return { peak, fixed, energy, insMonthly, baas, variable, required, down, tax, ins1, charger, upfront, tail, term, energyNote };
}
const sumRange = vals => {
  if (!vals.length) return '—';
  const lo = Math.min(...vals), hi = Math.max(...vals);
  return Math.abs(hi - lo) < 0.5 ? yuan(lo) : `${yuan(lo)}–${yuan(hi)}`;
};
function renderFixedSums(c) {
  const set = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
  const models = state.selected.map(id => byId(id)).filter(Boolean);
  // 卡片展示只保留「类别 + 当前金额」，不再输出拆分明细与解释性小字
  // 停车
  set('sumPark', `约 ${yuan(c.parkHome + c.parkWork + c.parkTemp)}/月`);
  // 充电（能源费随所选车型电耗变化；填了「实际月电费」则直接按实际值；增程 / 插混不计纯电能源费）
  const hasEV = models.some(m => energyCounted(m, c));
  if (!models.length) set('sumEnergy', '选择车型后显示');
  else if (c.energyActual > 0 && hasEV) set('sumEnergy', `约 ${yuan(c.energyActual)}/月`);
  else {
    const en = models.filter(m => energyCounted(m, c)).map(m => energyOf(m, c));
    set('sumEnergy', en.length ? `约 ${sumRange(en)}/月` : '未计入能源费');
  }
  // 里程（高速 + 轮胎均摊）
  set('sumTrip', `约 ${yuan(c.highway + c.tire)}/月`);
  // 保养与维护（保养 + 修车预留 + 洗车）；保险单独一行简写（首年 / 续保）
  set('sumMaint', `约 ${yuan(c.maintTotal)}/月`);
  if (!c.incIns) { set('sumInsA', '未计入'); set('sumInsB', ''); }
  else if (!models.length) { set('sumInsA', '选择车型后显示'); set('sumInsB', ''); }
  else {
    const prices = models.map(m => m.price);
    const firstTxt = c.insFirst > 0 ? yuan(c.insFirst) : `约 ${sumRange(prices.map(p => p * 0.0289))}`;
    const renewArr = prices.map(p => p * 0.0231);
    set('sumInsA', `首年：${firstTxt}`);
    if (c.insMode === 'monthly') {
      const monthlyTxt = c.insRenew > 0 ? `约 ${yuan(c.insRenew * 4 / 60)}/月` : `约 ${sumRange(renewArr.map(v => v * 4 / 60))}/月`;
      set('sumInsB', `续保均摊：${monthlyTxt}`);
    } else {
      const annualTxt = c.insRenew > 0 ? `${yuan(c.insRenew)}/年` : `约 ${sumRange(renewArr)}/年`;
      set('sumInsB', `续保：${annualTxt}`);
    }
  }
  // 一次性费用与残值
  if (!models.length) {
    set('sumUpfront', '选择车型后显示');
    set('sumResale', '选择车型后显示');
  } else {
    set('sumResale', `约 ${sumRange(models.map(m => m.price * (m.res_default ?? state.resRate) / 100))}`);
    const charger = c.chargerFee || 0;
    if (c.incTax || charger > 0) {
      const upfront = models.map(m => taxOf(m.price, c) + charger);
      set('sumUpfront', `约 ${sumRange(upfront)}`);
    } else set('sumUpfront', '未计入购置税、上牌与家充桩');
  }
  // 开支汇总：三件事（车本身月供 / 固定开销 / 浮动开销（随车型））+ 提车一次性与残值（另列）
  const fixedMonthly = fixedMonthlyOf(c);
  set('sumFixed', `约 ${yuan(fixedMonthly)}/月`);
  set('sumFixedDetail', `停车 ${yuan(c.parkHome + c.parkWork + c.parkTemp)} · 高速通行 ${yuan(c.highway)} · 轮胎均摊 ${yuan(c.tire)} · 保养 ${yuan(c.maintFee)} · 修车预留 ${yuan(c.repairFee)} · 洗车 ${yuan(c.washFee)}`);
  if (!models.length) {
    set('sumLoan', '选择车型后显示');
    set('sumVariable', '选择车型后显示');
    set('sumLoanDetail', '选好车型后显示：车本身月供（月供峰值）与尾款提示。');
    set('sumVarDetail', '选好车型后显示：能源费、续保月均、电池租用（如有）。');
    set('sumOnceDetail', '');
    set('sumResaleDetail', '');
  } else {
    const rows = state.selected.map(id => {
      const m = byId(id), sc = schemeOf(m, id);
      if (!m || !sc) return null;
      return { m, sc, p: costParts(m, sc, c) };
    }).filter(Boolean);
    if (!rows.length) {
      set('sumLoan', '暂无可用方案');
      set('sumVariable', '暂无可用方案');
      set('sumLoanDetail', '所选车型暂无可用金融方案：请在车型卡片里添加手动方案后查看月供与提车一次性汇总。');
      set('sumVarDetail', '');
      set('sumOnceDetail', '');
      set('sumResaleDetail', `5 年后卖车可变现（残值）约 ${sumRange(models.map(x => x.price * (x.res_default ?? state.resRate) / 100))}（卖车回血，不是额外收益，不算开支）。`);
    } else {
      // ① 车本身月供（月供峰值）+ 尾款提示
      set('sumLoan', `约 ${sumRange(rows.map(x => x.p.peak))}/月`);
      const tailRows = rows.filter(x => x.p.tail);
      const tailTxt = tailRows.length ? `另：第 ${[...new Set(tailRows.map(x => x.p.term))].join(' / ')} 月有尾款约 ${sumRange(tailRows.map(x => x.p.tail))}，需提前预留（未计入月供）。` : '';
      set('sumLoanDetail', `车本身月供（月供峰值）约 ${sumRange(rows.map(x => x.p.peak))}/月（不含尾款）。${tailTxt}`);
      // ③ 浮动开销（随车型）：能源费 + 续保月均 + 电池租用
      set('sumVariable', `约 ${sumRange(rows.map(x => x.p.variable))}/月`);
      const evRows = rows.filter(x => energyCounted(x.m, c));
      const energyTxt = evRows.length ? `能源费约 ${sumRange(evRows.map(x => x.p.energy))}` : '能源费未计入';
      const insTxt = c.incIns ? `续保月均约 ${sumRange(rows.map(x => x.p.insMonthly))}` : '保险未计入';
      const baasRows = rows.filter(x => x.p.baas > 0);
      const baasTxt = baasRows.length ? ` + 电池租用约 ${sumRange(baasRows.map(x => x.p.baas))}` : '';
      const noEnergyRows = rows.filter(x => x.p.energyNote);
      const noEnergyTxt = noEnergyRows.length ? `（${noEnergyRows.length} 款未计能源费：增程/插混含油费或电耗未公布，实际更高）` : '';
      set('sumVarDetail', `浮动开销（随车型）= ${energyTxt} + ${insTxt}${baasTxt}${noEnergyTxt}。`);
      // 提车一次性与残值（不计入每月三件事）
      set('sumOnceDetail', `提车一次性约 ${sumRange(rows.map(x => x.p.upfront))}：首付约 ${sumRange(rows.map(x => x.p.down))} + 首年保险${c.incIns ? '约 ' + sumRange(rows.map(x => x.p.ins1)) : '未计入'} + 购置税与上牌${c.incTax ? '约 ' + sumRange(rows.map(x => x.p.tax)) : '未计入'} + 家充桩 ${yuan(c.chargerFee || 0)}。`);
      set('sumResaleDetail', `5 年后卖车可变现（残值）约 ${sumRange(rows.map(x => x.m.price * (x.m.res_default ?? state.resRate) / 100))}（卖车回血，不是额外收益，不算开支）。`);
    }
  }
}
function budgetState() {
  const surplus = Math.max(0, Number((document.getElementById('surplus') || {}).value) || 0);
  const marginPct = Math.min(50, Math.max(0, Number((document.getElementById('margin') || {}).value) || 0));
  const cap = surplus * (1 - marginPct / 100);
  return { surplus, marginPct, cap };
}
// 单个车型方案的预算承受判断：每月最低需要（车本身月供峰值 + 固定开销 + 浮动开销）对比建议上限 / 月稳定结余
function affordOf(m, sc, c, bs) {
  const p = costParts(m, sc, c);
  const required = p.required;
  let status = '超预算', cls = 'gate-over';
  if (required <= bs.cap) { status = '可承受'; cls = 'gate-ok'; }
  else if (required <= bs.surplus) { status = '偏紧'; cls = 'gate-tight'; }
  const diff = required <= bs.cap ? `余 ${yuan(bs.cap - required)}` : `超 ${yuan(required - bs.cap)}`;
  const tail = p.tail ? `；第 ${p.term} 月另有尾款 ${yuan(p.tail)}，需提前预留` : '';
  const parts = `车本身月供 ${yuan(p.peak)} + 固定开销 ${yuan(p.fixed)} + 浮动开销 ${yuan(p.variable)} = 每月最低需要 ${yuan(required)}`;
  return { status, cls, diff, tail, parts, p };
}
function renderGate(c) {
  const el = document.getElementById('gateOut');
  const bs = budgetState();
  const capEl = document.getElementById('gateCap');
  if (capEl) capEl.textContent = `${yuan(bs.cap)}/月`;
  const set = (id, txt) => { const e = document.getElementById(id); if (e) e.textContent = txt; };
  set('sumCap', `${yuan(bs.cap)}/月`);
  // 期望月供（月供视图）/ 全款预期支出（持有、回血视图）随视图切换，避免把全款预算标成「月供」
  const isCumView = state.view !== 'monthly';
  const budgetLabelEl = document.getElementById('sumBudgetLabel');
  if (budgetLabelEl) budgetLabelEl.textContent = isCumView ? '全款预期支出（图表参考线）' : '期望月供（图表参考线）';
  set('sumBudget', isCumView ? yuan(state.budget) : `${yuan(state.budget)}/月`);
  if (!el) return;
  // 这里只展示与钱有关的结论（车型可承受性标注在车型卡片上）
  el.innerHTML = `<div>可承受 ≤ <b>${yuan(bs.cap)}/月</b> · 偏紧 ≤ <b>${yuan(bs.surplus)}/月</b> · 超预算 &gt; <b>${yuan(bs.surplus)}/月</b></div>`;
}
// 预算输入变化时刷新车型卡片上的可承受 / 偏紧 / 超预算标注
function updatePickBadges() {
  const bs = budgetState(), c = cfg();
  document.querySelectorAll('#picks .pick').forEach(card => {
    const badge = card.querySelector('.pick-badge');
    const id = card.dataset.id;
    if (!badge || !id) return;
    const m = byId(id);
    if (!m) return;
    const sc = schemeOf(m, id);
    if (!sc) {
      badge.className = 'pick-badge gate-noscheme';
      badge.textContent = '待填方案';
      badge.title = '暂无可用金融方案：请先在卡片里添加手动方案后再查看预算承受力';
      return;
    }
    const a = affordOf(m, sc, c, bs);
    badge.className = 'pick-badge ' + a.cls;
    badge.textContent = a.status;
    badge.title = pickBadgeTitle(a, bs);
  });
}
// 车型卡片徽章 tooltip：逐项列出三件事之和 + 建议上限 + 尾款 / 能源费未计提示
function pickBadgeTitle(a, bs) {
  const note = a.p && a.p.energyNote ? `；${a.p.energyNote}` : '';
  return `${a.parts}；建议上限 ${yuan(bs.cap)}/月（${a.diff}）${a.tail}${note}`;
}
function renderSelfCheck() {
  const v = id => (document.getElementById(id) || {}).value || '';
  const charge = v('chargeCond'), seats = v('seats'), trip = v('trip'), city = v('cityLimit');
  const elec = Number((document.getElementById('elec') || {}).value) || 0;
  // 车位与家充提示：跟随「充电」文件夹里的车位与家充选择，显示在该字段下方
  const elCharge = document.getElementById('chargeMsg');
  const chargeLines = [];
  if (charge === 'none') chargeLines.push('<b>无固定车位</b>：纯电补能看周边公共充电条件，电价建议按公共桩 1.3 元/度估算，无便利充电条件时纯电要谨慎。');
  else if (charge === 'nocharge') chargeLines.push('<b>有车位但不能装家充</b>：纯电依赖公共充电，电价建议按 1.3 元/度估算，留意周边充电是否方便。');
  else if (charge === 'home') chargeLines.push('<b>有车位且能装家充</b>：可选家充电价预设（谷电 0.35 / 平峰 0.6 元/度），电费更低。');
  if (charge !== 'home' && elec > 0 && elec < 0.8) chargeLines.push('当前电价低于 0.8 元/度，更像家充电价；没有家充建议改为公共桩预设 1.3 元/度。');
  if (elCharge) elCharge.innerHTML = chargeLines.join('<br>');
  const el = document.getElementById('selfCheckMsg');
  if (!el) return;
  const lines = [];
  if (seats === '6') {
    const compat = DATA.models.filter(seatOkModel).length;
    const badSel = state.selected.map(id => byId(id)).filter(m => m && !seatOkModel(m));
    lines.push('<b>6 人以上</b>：下方车型已自动筛选 6/7 座（本页当前收录 ' + compat + ' 款）；' + (badSel.length ? '已选中还有 ' + badSel.length + ' 款非 6/7 座，需移除。' : '已选车型均符合 6/7 座。'));
  }
  else if (seats === '5') lines.push('<b>5 人满载</b>：重点看后排宽度、地台是否全平与后备厢空间。');
  if (trip === 'weekly') lines.push('<b>每周跨城</b>：纯电优先看长续航与快充速度，增程/插混更省心；本页非纯电未计能源费，仅供金融方案对照。');
  else if (trip === 'monthly') lines.push('<b>每月 1–2 次长途</b>：纯电看续航与沿途补能，增程/插混可减少补能焦虑；本页非纯电未计能源费。');
  if (city === 'beijing') lines.push('<b>北京</b>：新能源指标按当地规则申请；插混/增程车型按普通指标管理（以最新政策为准）。');
  else if (city === 'shanghai') lines.push('<b>上海</b>：纯电符合条件可申领新能源专用牌照；插混/增程不再发放专用牌照额度（以最新政策为准）。');
  else if (city === 'guangzhou') lines.push('<b>广州 / 深圳 / 杭州</b>：新能源指标通常可直接申领、不限行；以当地最新政策为准。');
  else if (city === 'tianjin') lines.push('<b>天津</b>：新能源指标按当地规则；插混/增程限行以交管最新通告为准。');
  else if (city === 'hainan') lines.push('<b>海南</b>：新能源直接申领绿牌、不限行；2030 年起禁售全新燃油车（存量可继续开）。');
  if (!lines.length) lines.push('当前条件未触发明显硬约束提示；限牌/限行以当地最新政策为准。');
  el.innerHTML = lines.join('<br>');
}
// 对比视图·「每月最低需要构成」（三件事）：每款已选车型一行横向堆叠条（车本身月供 / 固定开销 / 浮动开销（随车型）），
// 与车型卡片徽章、表 1「三、每月成本（三件事）」及卡片展开明细同口径（costParts）；虚线 = 建议上限。
function renderParts() {
  const el = document.getElementById('partsView');
  if (!el) return;
  const c = cfg(), bs = budgetState();
  const rows = state.selected.map((id, i) => {
    const m = byId(id), sc = schemeOf(m, id);
    if (!m || !sc) return null;
    const p = costParts(m, sc, c);
    return { id, i, m, sc, p, aff: affordOf(m, sc, c, bs) };
  }).filter(Boolean);
  if (!rows.length) {
    el.innerHTML = '<div class="muted parts-empty">暂无可对比车型：请先在「2. 车型选择」中勾选车型。</div>';
    return;
  }
  // 两条月供参考线：期望月供（用户设置，#budget / state.monthlyBudget）与建议上限（算出 = 月稳定结余 × (1 − 余量)）
  const expectVal = Number(state.monthlyBudget) || 0;
  const maxV = Math.max(...rows.map(r => r.p.required), bs.cap, expectVal, 1);
  const scaleMax = maxV * 1.05;
  const pct = v => (v / scaleMax * 100).toFixed(2);
  const capPct = bs.cap > 0 ? Math.min(100, bs.cap / scaleMax * 100) : 0;
  const expectPct = expectVal > 0 ? Math.min(100, expectVal / scaleMax * 100) : 0;
  const seg = (cls, val, title, label) => val > 0 ? `<span class="pseg ${cls}" style="width:${pct(val)}%" title="${esc(title)}">${label}</span>` : '';
  const park = c.parkHome + c.parkWork + c.parkTemp;
  const fixedTip = `固定开销（不随车型）${yuan(c.parkHome + c.parkWork + c.parkTemp)} 分项：停车 ${yuan(park)} · 高速通行 ${yuan(c.highway)} · 轮胎均摊 ${yuan(c.tire)} · 保养 ${yuan(c.maintFee)} · 修车预留 ${yuan(c.repairFee)} · 洗车 ${yuan(c.washFee)}`;
  const rowsHtml = rows.map(r => {
    const p = r.p;
    const showIn = (v, fmt) => (v / scaleMax * 100) >= 13 ? fmt(v) : '';
    const varTip = `浮动开销（随车型）${yuan(p.variable)} 分项：能源费 ${yuan(p.energy)} · 续保月均 ${yuan(p.insMonthly)}${p.baas ? ` · 电池租用 ${yuan(p.baas)}` : ''}${p.energyNote ? `（${p.energyNote}）` : ''}`;
    const loanTip = `车本身月供（月供峰值）${yuan(p.peak)}${p.tail ? `；第 ${p.term} 月另有尾款 ${yuan(p.tail)}（需提前预留，未计入月供）` : ''}`;
    const name = `${r.m.brand} ${r.m.series} ${pickTrimOf(r.m)}`.replace(/\s+/g, ' ').trim();
    return `<div class="parts-row">
      <div class="parts-name" title="${esc(name)} · ${esc(r.sc.name)} · ${r.sc.term} 期"><span class="dot" style="background:${COLORS[r.i]}"></span><span class="parts-nm">${esc(name)}</span><span class="parts-sc">${esc(r.sc.name)} · ${r.sc.term} 期</span></div>
      <div class="parts-plot">
        <div class="parts-bar" role="img" aria-label="每月最低需要构成：车本身月供 ${yuan(p.peak)}、固定开销 ${yuan(p.fixed)}、浮动开销 ${yuan(p.variable)}；合计 ${yuan(p.required)}">
          ${seg('pseg-loan', p.peak, loanTip, showIn(p.peak, v => yuan(v)))}
          ${seg('pseg-fixed', p.fixed, fixedTip, showIn(p.fixed, v => yuan(v)))}
          ${seg('pseg-var', p.variable, varTip, showIn(p.variable, v => yuan(v)))}
        </div>
        ${bs.cap > 0 ? `<span class="parts-cap" style="left:${capPct.toFixed(2)}%" aria-hidden="true"></span>` : ''}
        ${expectVal > 0 ? `<span class="parts-expect" style="left:${expectPct.toFixed(2)}%" aria-hidden="true"></span>` : ''}
      </div>
      <div class="parts-total"><b>${yuan(p.required)}</b><span class="pick-badge ${r.aff.cls}">${r.aff.status}</span></div>
    </div>`;
  }).join('');
  el.innerHTML = `<div class="parts-head"><div class="parts-title"><b>每月最低需要构成</b><span class="muted">车本身月供（月供峰值）＋ 固定开销（不随车型）＋ 浮动开销（随车型）</span></div></div>
    <div class="parts-legend">
      <span><i class="pdot pdot-loan"></i>车本身月供</span>
      <span><i class="pdot pdot-fixed"></i>固定开销（不随车型）</span>
      <span><i class="pdot pdot-var"></i>浮动开销（随车型：能源费 + 续保月均 + 电池租用）</span>
      ${expectVal > 0 ? `<span class="pexpect-legend" title="期望月供 = 你在第 1 区「预算承受」设置的期望月供（图表参考线）">┆ 期望月供 ${yuan(expectVal)}/月（设置）</span>` : ''}
      ${bs.cap > 0 ? `<span class="pcap-legend" title="建议上限 = 月稳定结余 × (1 − 余量)，由「预算承受」区算出">┆ 建议上限 ${yuan(bs.cap)}/月（算出）</span>` : ''}
    </div>
    <div class="parts-rows">${rowsHtml}</div>
    <div class="muted parts-note">按已选方案的月供峰值 + 当前固定开销与随车型的能源费 / 续保月均 / 电池租用估算；首付、购置税与上牌、首年保险、家充桩（提车一次性）和尾款不计入本图，见车型卡片「查看明细」（弹窗）与表 1。</div>`;
}
function renderChart() {
  // series() 按「已选车型」自定义顺序返回（颜色、卡片与表 1/表 2 列都与它一致）；
  // 图表（曲线与图例）固定按裸车价从低到高排序，不跟随卡片的自定义左右顺序
  const sSel = series(), isMonthly = state.view === 'monthly', isNet = state.view === 'net';
  const s = sSel.slice().sort((a, b) => a.model.price - b.model.price || String(a.model.id).localeCompare(String(b.model.id)));
  const arrs = s.map(x => isMonthly ? x.cf.slice() : isNet ? x.net.slice() : x.cum.slice());
  const c = cfg();
  renderFixedSums(c);
  renderParts();
  renderGate(c);
  syncFixNav(); // 左侧类别导航的小字金额一次同步（含预算承受的建议上限）
  updatePickBadges();
  renderSelfCheck();
  const tireEl = document.getElementById('tireCost');
  if (tireEl) tireEl.textContent = '≈ ' + yuan(c.tire);
  const rrEl = document.getElementById('rangeRateOut');
  if (rrEl) rrEl.textContent = '≈ ' + c.rangeRate + '%';
  const msEl = document.getElementById('maintSum');
  if (msEl) msEl.textContent = '≈ ' + yuan(c.maintTotal) + '/月';
  const svg = document.getElementById('chart');
  const W = 1000, H = 380, L = 62, R = 16, T = 20, B = 34, plotH = H - T - B;
  const X = m => L + (W - L - R) * m / HORIZON;

  const showBudgetOn = state.showExpect && state.budget > 0;
  // 图表附近的参考线开关（取消原「在图表显示」复选框，默认显示；仅此处可隐藏）
  const toggleExpect = document.getElementById('toggleExpect');
  if (toggleExpect) {
    const noValue = state.budget <= 0;
    toggleExpect.textContent = noValue ? '参考线未显示' : (isMonthly ? (state.showExpect ? '隐藏期望月供' : '显示期望月供') : (state.showExpect ? '隐藏全款预期支出' : '显示全款预期支出'));
    toggleExpect.title = isMonthly ? '显示或隐藏图表中的期望月供参考线' : '显示或隐藏图表中的全款预期支出参考线';
    toggleExpect.setAttribute('aria-pressed', state.showExpect ? 'true' : 'false');
    toggleExpect.classList.toggle('off', !state.showExpect || noValue);
    toggleExpect.disabled = noValue;
  }
  // 每月成本含第0月首付：若首付远高于月供，使用断轴，避免压扁月供曲线；隐藏参考线时预算值不参与纵轴范围
  const maxAll = Math.max(...arrs.flat(), showBudgetOn ? state.budget : 0, 1000);
  const maxMonthly = Math.max(...arrs.map(a => Math.max(...a.slice(1))), showBudgetOn ? state.budget : 0, 1000);
  // 纵轴刻度：线性 / 纵轴分段（仅每月成本）/ 对数（全部视图，上限随实际最大值浮动）
  const scaleRow = document.getElementById('scaleRow');
  const segBtn = scaleRow ? scaleRow.querySelector('[data-scale="seg"]') : null;
  if (segBtn) segBtn.style.display = isMonthly ? '' : 'none';
  // 数值过大（如误填上千万）时分段刻度会生成大量网格线并挤爆刻度文字，自动退回线性展示
  const segMode = isMonthly && state.scale === 'seg' && maxAll <= 1000000;
  const logMode = state.scale === 'log';
  // 非每月成本视图不显示「纵轴分段」按钮；此时若之前选的是分段，按线性展示并高亮「线性」
  document.querySelectorAll('[data-scale]').forEach(b => {
    const active = b.dataset.scale === 'log' ? logMode
      : b.dataset.scale === 'seg' ? segMode
      : !logMode && !segMode;
    b.classList.toggle('on', active);
  });
  const useBreak = !segMode && !logMode && isMonthly && maxAll > maxMonthly * 1.5;
  const stepLo = niceStep(maxMonthly, 5);
  const breakLo = Math.ceil(maxMonthly * 1.08 / stepLo) * stepLo;
  const stepHi = niceStep(maxAll, 5);
  const topHi = Math.ceil(maxAll / stepHi) * stepHi;
  const gap = 16, lowerH = plotH * 0.66, upperH = plotH - lowerH - gap;
  const yBreakTop = H - B - lowerH - gap;
  // 对数模式：刻度按 1~3~1~3 序列（1k、3k、1w、3w、10w、30w、100w…），下限 1k，
  // 上限取不小于当前数据（含可见的预期支出参考线）最大值的下一个刻度
  const LOG_MIN = 1000, LOG_BREAKS = [];
  for (let e = 3; e <= 8; e++) { LOG_BREAKS.push(Math.pow(10, e)); LOG_BREAKS.push(3 * Math.pow(10, e)); }
  const logMaxVal = Math.max(...arrs.flat(), showBudgetOn ? state.budget : 0, LOG_MIN);
  let logTop = LOG_BREAKS.find(v => v >= logMaxVal) || LOG_BREAKS[LOG_BREAKS.length - 1];
  if (logTop <= LOG_MIN) logTop = LOG_BREAKS[LOG_BREAKS.indexOf(LOG_MIN) + 1] || 30000;
  const logSpan = Math.log10(logTop) - Math.log10(LOG_MIN);
  // 纵轴分段模式：0–1w 每 1k 一格、1w 以上每 1w 一格，每格等高；线性模式沿用等距刻度与月供断轴
  const SEG_LOW = 10000;
  const segTop = Math.max(SEG_LOW, Math.ceil(maxAll / 10000) * 10000);
  const segHigh = Math.round((segTop - SEG_LOW) / 10000);
  const segBandH = plotH / (10 + segHigh);
  const Y = logMode
    ? (v => H - B - plotH * (Math.log10(Math.max(LOG_MIN, Math.min(logTop, v))) - Math.log10(LOG_MIN)) / logSpan)
    : segMode
    ? (v => v <= SEG_LOW
        ? H - B - segBandH * (Math.max(0, v) / 1000)
        : H - B - segBandH * (10 + (v - SEG_LOW) / 10000))
    : (v => {
        if (!useBreak) return H - B - plotH * v / topHi;
        if (v <= breakLo) return H - B - lowerH * v / breakLo;
        return yBreakTop - upperH * Math.min(1, (v - breakLo) / Math.max(1, topHi - breakLo));
      });
  const gridLine = (y, text) =>
    `<line x1="${L}" y1="${y.toFixed(1)}" x2="${W-R}" y2="${y.toFixed(1)}" class="grid" stroke-width="1"/>` +
    (text === null ? '' : `<text x="${L-8}" y="${(y+4).toFixed(1)}" text-anchor="end" font-size="11" class="tick" font-variant-numeric="tabular-nums">${text}</text>`);
  let g = '<defs>' + s.map((x, i) =>
    `<linearGradient id="grad${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${x.color}" stop-opacity="0.16"/><stop offset="100%" stop-color="${x.color}" stop-opacity="0.01"/></linearGradient>`
  ).join('') + '</defs>';

  if (logMode) {
    LOG_BREAKS.filter(v => v >= LOG_MIN && v <= logTop).forEach(v => {
      g += gridLine(Y(v), tickLabel(v));
    });
  } else if (segMode) {
    // 格高不足 13 时分档显示刻度文字（1k/1w 的网格仍逐格保留）
    const lblStep = [1, 2, 5, 10, 20, 50].find(k => segBandH * k >= 13) || 100;
    for (let i = 0; i <= 10; i++) {
      const v = i * 1000;
      g += gridLine(Y(v), (i % lblStep === 0 || i === 10) ? tickLabel(v) : null);
    }
    for (let n = 1; n <= segHigh; n++) {
      const v = SEG_LOW + n * 10000;
      g += gridLine(Y(v), v % (lblStep * 10000) === 0 ? tickLabel(v) : null);
    }
  } else if (useBreak) {
    for (let v = 0; v <= breakLo; v += stepLo) {
      const y = Y(v);
      g += gridLine(y, tickLabel(v));
    }
    for (let v = breakLo + stepHi; v <= topHi; v += stepHi) {
      const y = Y(v);
      g += gridLine(y, tickLabel(v));
    }
    g += `<line x1="${L}" y1="${yBreakTop}" x2="${L+16}" y2="${yBreakTop+5}" class="brk" stroke-width="1.5"/>`;
    g += `<line x1="${L}" y1="${H-B-lowerH+5}" x2="${L+16}" y2="${H-B-lowerH}" class="brk" stroke-width="1.5"/>`;
    g += `<text x="${L+22}" y="${(yBreakTop+H-B-lowerH)/2+4}" font-size="10" class="brkt">断档 · 第0月首付</text>`;
  } else {
    const step = niceStep(maxAll, 5), top = Math.ceil(maxAll / step) * step;
    for (let v = 0; v <= top; v += step) {
      const y = Y(v);
      g += gridLine(y, tickLabel(v));
    }
  }
  for (let m = 0; m <= HORIZON; m += 12) {
    g += `<line x1="${X(m)}" y1="${T}" x2="${X(m)}" y2="${H-B}" class="vgrid" stroke-width="1"/>`;
    g += `<text x="${X(m)}" y="${H-B+18}" text-anchor="middle" font-size="11" class="tick">${m === 0 ? '提车' : m + '月'}</text>`;
  }
  arrs.forEach((a, i) => {
    const term = s[i].scheme.term, color = s[i].color;
    const allPts = a.map((v, m) => ({ x: X(m), y: Y(v) }));
    const tan = buildTangents(allPts);
    const solidD = cubicPath(allPts, tan, 0, term);
    const dashD = cubicPath(allPts, tan, term, HORIZON);
    const base = H - B;
    g += `<path d="${solidD} L${allPts[term].x.toFixed(1)},${base} L${allPts[0].x.toFixed(1)},${base} Z" fill="url(#grad${i})"/>`;
    g += `<path d="${solidD}" fill="none" stroke="${color}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`;
    if (dashD) g += `<path d="${dashD}" fill="none" stroke="${color}" stroke-width="2.2" stroke-dasharray="5 5" stroke-linecap="round" opacity="0.85"/>`;
  });
  // 参考线与标签胶囊画在曲线之后（避免被曲线/渐变填充压住）；左右避让用实测文字宽
  if (showBudgetOn) {
    const y = Y(state.budget), label = `${isMonthly ? '期望月供' : '全款预期支出'} ${yuan(state.budget)}`;
    const w = measureSvgText(label, 10.5) + 18;
    const rectTop = Math.max(1, y - 19), rectBottom = y - 2;
    const overlapScore = x0 => {
      let score = 0;
      const x1 = x0 + w;
      arrs.forEach(a => {
        for (let px = x0; px <= x1; px += 4) {
          const t = Math.max(0, Math.min(HORIZON, (px - L) / (W - L - R) * HORIZON));
          const k = Math.floor(t), f = t - k;
          const nk = Math.min(HORIZON, k + 1);
          const val = a[k] + (a[nk] - a[k]) * f;
          const yy = Y(val);
          if (yy >= rectTop - 2 && yy <= rectBottom + 2) score++;
        }
      });
      return score;
    };
    const leftX = L + 4, rightX = W - R - w;
    const useLeft = overlapScore(leftX) < overlapScore(rightX);
    const boxX = useLeft ? leftX : rightX;
    const textY = Math.max(11, y - 7);
    g += `<line x1="${L}" y1="${y.toFixed(1)}" x2="${W-R}" y2="${y.toFixed(1)}" class="limline" stroke-width="1.5" stroke-dasharray="6 5" opacity="0.8"/>`;
    g += `<rect x="${boxX.toFixed(1)}" y="${rectTop.toFixed(1)}" width="${w.toFixed(1)}" height="17" rx="8.5" class="limbg"/>`;
    g += `<text x="${(useLeft ? boxX + 9 : boxX + w - 9).toFixed(1)}" y="${textY.toFixed(1)}" text-anchor="${useLeft ? 'start' : 'end'}" font-size="10.5" class="limtext">${label}</text>`;
  }
  if (state.pinMonth !== null) {
    const pm = state.pinMonth, px = X(pm);
    const pinX = Math.max(0, Math.min(px - 24, W - 48 - 2));
    g += `<line x1="${px.toFixed(1)}" y1="${T}" x2="${px.toFixed(1)}" y2="${H-B}" class="pinline" stroke-width="1.3" opacity="0.45"/>`;
    g += `<rect x="${pinX.toFixed(1)}" y="${T-18}" width="48" height="17" rx="8.5" class="pinbg"/>`;
    g += `<text x="${(pinX+24).toFixed(1)}" y="${T-6}" text-anchor="middle" font-size="10" class="pintext">第${pm}月</text>`;
  }
  g += `<rect id="hit" x="${L}" y="${T}" width="${W-L-R}" height="${plotH}" fill="transparent"/>`;
  g += `<line id="cross" x1="0" y1="${T}" x2="0" y2="${H-B}" class="cross" stroke-width="1" stroke-dasharray="3 3" visibility="hidden"/>`;
  svg.innerHTML = g;
  // 参考线标签胶囊按渲染后的文字实际宽度修正（按字符数估算会包不住中文全角字符）
  const limText = svg.querySelector('.limtext'), limBg = svg.querySelector('.limbg');
  if (limText && limBg) {
    const bb = limText.getBBox();
    limBg.setAttribute('x', (bb.x - 9).toFixed(1));
    limBg.setAttribute('width', (bb.width + 18).toFixed(1));
  }

  document.getElementById('legend').innerHTML = s.map((x, i) => {
    const total = isNet ? x.net[BASE_MONTHS] : x.cum[BASE_MONTHS];
    // 每月成本视图按 5 年 60 个月统计：首月 = 提车一次性（t=0）+ 第 1 个月支出（t=1），其后 t=2..60 各一个月
    const over = isMonthly
      ? (arrs[i][0] + arrs[i][1] > state.budget ? 1 : 0) + arrs[i].slice(2, BASE_MONTHS + 1).filter(v => v > state.budget).length
      : arrs[i].slice(1, BASE_MONTHS + 1).filter(v => v > state.budget).length;
    return `<span><i style="background:${x.color}"></i>
      ${esc(x.model.brand)} ${esc(x.model.model)}（${esc(x.scheme.name)}）· ${isNet ? '5 年回血成本（净支出）' : '5 年'} ${yuan(total)}
      ${showBudgetOn ? ` · ${isMonthly ? '超上限' : '超全款预算'} ${over} 月` : ''}</span>`;
  }).join('');
  const styleNote = isNet
    ? '回血成本 = 假设在本月卖车，卖车回血后自己最终承担的养车成本（净支出，不是卖车能拿回的钱）= 截至该月已花出的钱 + 剩余未还月供与尾款 − 该月卖车残值估算（假设卖车时结清剩余月供，不考虑提前还款减免利息；数值越高表示到这个月为止为这台车净掏的钱越多）；残值按 0 月裸车价 → 60 月「裸车价 × 残值率」匀速折旧，60 月后按同斜率继续（最低 0）；残值率统一用上方「残值率 %」（默认 35%，全部车型同一假设；有核实来源的车型残值数据才单独覆盖）。'
    : (state.view === 'cumulative' ? '持有成本 = 一直用车的实际累计支出，不扣残值（第 60 月与表 1「5 年总支出」一致）。' : '') +
      '实线＝贷款期内（含月供）｜虚线＝已还完车贷（不含月供，衔接处同样平滑）；浮窗中实心点＝该月仍在实线（贷款期内），空心点＝虚线（已还完车贷）。';
  const insNote = !c.incIns
    ? '保险未计入（勾选「计入保险费预估」后才计入）。'
    : c.insMode === 'annual'
      ? '保险按年实缴：首年保费在提车时（第 0 月）一次计入，之后每年续保一次，分别计入第 13、25、37、49…月，不摊到每个月。'
      : '保险平摊到每月：首年保费在提车时（第 0 月）计入，续保费用按 5 年 4 次均摊到每月，各月支出更平稳。';
  document.getElementById('chartNote').textContent =
    '单击图表固定 x 轴标尺与当月金额，再次单击同月或点击图表外侧取消；固定后浮窗停在标尺线旁、不随鼠标移动并保持显示，点击图表外侧可关闭。' +
    '悬停或固定标尺时，浮窗按当月金额从高到低列出各车型，并把预期支出参考线标注在对应位置。' +
    styleNote + insNote +
    (isMonthly ? '「超上限」月数按 5 年 60 个月计：首月 = 提车一次性支出 + 第 1 个月支出。' : '') +
    (logMode ? `当前为对数刻度：纵轴按 1k / 3k / 1w / 3w / 10w…（1~3~1~3）分级，当前上限 ${tickLabel(logTop)}，下限 1k；低于 1k 的数值贴底显示。` : '') +
    (segMode ? '当前为纵轴分段刻度：1 万以下按 1k 步进、1 万以上按 1w 步进（分段压缩，不是断轴；刻度过密时文字隔档显示）。' : '') +
    (isNet ? '' : `横轴自动延长至第 ${HORIZON} 月，保证每款车还完贷款后至少展示 12 个月的无贷款成本；`) +
    '表内「5 年总支出」仍按前 60 个月统计。' +
    (s.some(x => !energyCounted(x.model, c)) ? '非纯电车型（增程 / 插混等）或电耗未公布的纯电版本未计入能源费（可在第 1 区「充电」填写「实际月电费」直接计入纯电车型），其曲线与总支出低于实际花费，仅供金融方案对照。' : '');

  const tip = document.getElementById('tip'), cross = document.getElementById('cross');
  const pageEl = document.querySelector('.cfc-page');
  const limitOn = showBudgetOn;
  const limitLabel = isMonthly ? '期望月供' : '全款预期支出';
  const tipHtml = m => {
    // 浮窗标记忠实对应曲线线型：贷款期内（含第 term 月，实线）用实心点，还完车贷后（虚线）用空心点
    const rows = s.map((x, i) => {
      const solid = m <= x.scheme.term;
      return { v: arrs[i][m], html: `<span class="tipdot ${solid ? 'solid' : 'hollow'}" style="--c:${x.color}" aria-hidden="true"></span> ${esc(x.model.brand)} ${esc(x.model.model)}：${yuan(arrs[i][m])}` };
    });
    if (limitOn) rows.push({ v: state.budget, html: `<span class="tipref">┄</span> 参考线（${limitLabel}）：${yuan(state.budget)}` });
    rows.sort((a, b) => b.v - a.v);
    return `<b>第 ${m} 月${isNet ? ' · 回血成本（净支出）' : ''}</b><br>` + rows.map(r => r.html).join('<br>') +
      (isMonthly && c.incIns && c.insMode === 'annual' && m >= 13 && (m - 13) % 12 === 0 ? '<br><span class="tipnote">本月含当年续保保费</span>' : '') +
      (isNet ? '<br><span class="tipnote">净支出 = 已花出的钱 + 剩余贷款 − 卖车回血（不是回血金额）</span>' : '');
  };
  const monthFromEvent = e => {
    const r = svg.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width * W;
    return Math.max(0, Math.min(HORIZON, Math.round((px - L) / (W - L - R) * HORIZON)));
  };
  // 固定标尺后的浮窗位置：不跟鼠标，放在标尺线旁；在左右两侧与纵向候选中选遮挡曲线、参考线、标尺线最少的位置
  const placePinnedTip = m => {
    tip.innerHTML = tipHtml(m);
    tip.style.display = 'block';
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    const r = svg.getBoundingClientRect();
    if (!r.width || !r.height) return;
    if (r.bottom < 0 || r.top > innerHeight) return; // 图表不在视口内（如 resize 时已滚走）：保留原文档坐标，避免浮窗跳到视口顶部
    const sx = r.width / W, sy = r.height / H;
    const pinX = r.left + X(m) * sx;
    const gapX = 10;
    const minX = Math.max(8, r.left + 4), maxX = Math.min(innerWidth - tw - 8, r.right - tw - 4);
    const xs = [];
    const rightX = pinX + gapX, leftX = pinX - gapX - tw;
    if (rightX <= maxX + 4 && rightX >= minX) xs.push(Math.min(rightX, maxX));
    if (leftX >= minX - 4 && leftX <= maxX) xs.push(Math.max(leftX, minX));
    if (!xs.length) xs.push(Math.max(8, Math.min(pinX + gapX, innerWidth - tw - 8)));
    const navEl = document.getElementById('cfcNav');
    const navBottom = navEl ? navEl.getBoundingClientRect().bottom + 4 : 8;
    const yTop = Math.max(8, navBottom, r.top + 4); // 避开吸顶步骤导航（z-index 高于浮窗）
    const yBot = r.height >= th + 8 ? r.bottom - th - 4 : Math.max(yTop, Math.min(r.bottom - 4, innerHeight - th - 8));
    const ys = [];
    for (let k = 0; k < 5; k++) ys.push(yTop + (Math.max(yTop, yBot) - yTop) * k / 4);
    const segs = [];
    for (let i = 0; i < s.length; i++) for (let k = 0; k < HORIZON; k++)
      segs.push([X(k), Y(arrs[i][k]), X(k + 1), Y(arrs[i][k + 1])]);
    const refY = limitOn ? Y(state.budget) : null;
    const overlap = (a1, a2, b1, b2) => a1 <= b2 && a2 >= b1;
    const penalty = (lx, ly) => {
      const x1 = (lx - r.left) / sx, x2 = (lx + tw - r.left) / sx;
      const y1 = (ly - r.top) / sy, y2 = (ly + th - r.top) / sy;
      let sc = 0;
      if (overlap(x1, x2, X(m) - 1, X(m) + 1) && overlap(y1, y2, T, H - B)) sc += 100; // 标尺线
      if (overlap(x1, x2, X(m) - 24, X(m) + 24) && overlap(y1, y2, T - 18, T)) sc += 60; // 标尺月标签
      segs.forEach(([sx1, sy1, sx2, sy2]) => {
        for (let k = 0; k <= 4; k++) {
          const px = sx1 + (sx2 - sx1) * k / 4, py = sy1 + (sy2 - sy1) * k / 4;
          if (px >= x1 && px <= x2 && py >= y1 && py <= y2) sc++;
        }
      });
      if (refY !== null) for (let k = 0; k <= 40; k++) {
        const px = L + (W - L - R) * k / 40;
        if (px >= x1 && px <= x2 && refY >= y1 && refY <= y2) sc++;
      }
      return sc;
    };
    let best = [xs[0], ys[0]], bestScore = Infinity;
    xs.forEach(lx => ys.forEach(ly => {
      const sc = penalty(lx, ly);
      if (sc < bestScore) { bestScore = sc; best = [lx, ly]; }
    }));
    // 浮窗用文档坐标（相对 .cfc-page 绝对定位），页面上下滚动时与标尺线保持相对静止
    const pr = pageEl.getBoundingClientRect();
    tip.style.left = Math.round(best[0] - pr.left) + 'px';
    tip.style.top = Math.round(best[1] - pr.top) + 'px';
  };
  document.getElementById('hit').onmousemove = e => {
    if (state.pinMonth !== null) return; // 固定标尺后浮窗停在标尺线旁，不跟随鼠标
    const m = monthFromEvent(e);
    cross.setAttribute('x1', X(m)); cross.setAttribute('x2', X(m)); cross.setAttribute('visibility','visible');
    tip.innerHTML = tipHtml(m);
    tip.style.display = 'block';
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    const pr = pageEl.getBoundingClientRect();
    tip.style.left = (Math.max(8, Math.min(e.clientX + 14, innerWidth - tw - 8)) - pr.left) + 'px';
    tip.style.top = (Math.max(8, Math.min(e.clientY + 14, innerHeight - th - 8)) - pr.top) + 'px';
  };
  document.getElementById('hit').onmouseleave = () => {
    if (state.pinMonth !== null) return; // 固定标尺的浮窗离开图表后保持显示
    tip.style.display = 'none';
    cross.setAttribute('visibility', 'hidden');
  };
  document.getElementById('hit').onclick = e => {
    const m = monthFromEvent(e);
    state.pinMonth = state.pinMonth === m ? null : m;
    renderChart();
  };
  if (state.pinMonth !== null) placePinnedTip(state.pinMonth);
  else tip.style.display = 'none';
  saveViewState();
  renderTables();
}
function buildTable(elId, rows, defs, bestKeys) {
  // 未选车型时显示空状态提示，不渲染零列表格（否则表格会被压成首列宽度、分组标题溢出）
  if (!rows.length) {
    document.getElementById(elId).innerHTML = '<div class="muted tbl-empty">暂无可对比车型：请先在上方「车型选择」中勾选 1–10 款（暂无官方方案的车型需先填写手动方案）。</div>';
    return;
  }
  const bests = {};
  (bestKeys || []).forEach(k => bests[k] = Math.min(...rows.map(r => r[k]).filter(v => typeof v === 'number')));
  // 等宽列：第一列（参数项）固定宽，其余列用 colgroup 平分剩余宽度；表格最小宽度不足时由 .tblwrap 横向滚动（--cols 与 CSS 的 --cfc-colmin 共同决定）
  let html = `<table style="--cols:${rows.length}"><colgroup><col class="collabel">${rows.map(() => '<col>').join('')}</colgroup><thead><tr><th>参数项</th>` +
    rows.map((r, i) => {
      const nm = esc(`${r.model.brand} ${r.model.model}`);
      return `<th><span class="dot" style="background:${r.color}"></span>${nm}` +
        `<span class="thmove">` +
        `<button type="button" class="tblmove" data-id="${esc(r.model.id)}" data-move="-1" title="左移（卡片与两张表同步；图表按价格排序不受影响）" aria-label="左移 ${nm}"${i === 0 ? ' disabled' : ''}>←</button>` +
        `<button type="button" class="tblmove" data-id="${esc(r.model.id)}" data-move="1" title="右移（卡片与两张表同步；图表按价格排序不受影响）" aria-label="右移 ${nm}"${i === rows.length - 1 ? ' disabled' : ''}>→</button>` +
        `</span></th>`;
    }).join('') +
    '</tr></thead><tbody>';
  defs.forEach(([label, get, key, isLong]) => {
    if (label === '__group__') {
      html += `<tr class="grouprow"><td colspan="${rows.length + 1}"><span class="grouplabel">${get}</span></td></tr>`;
      return;
    }
    html += `<tr><td>${label}</td>` + rows.map(r => {
      const v = get(r);
      const isBest = key && rows.length > 1 && typeof r[key] === 'number' && r[key] === bests[key];
      const cls = isBest ? ' class="best"' : (isLong ? ' class="small"' : '');
      return `<td${cls}>${v}</td>`;
    }).join('') + '</tr>';
  });
  html += '</tbody></table>';
  const el = document.getElementById(elId);
  el.innerHTML = html;
  // 表头车型列左右移动：与卡片左右按钮共用 moveSelected()，表 1 / 表 2 与卡片同步
  el.querySelectorAll('.tblmove').forEach(btn => btn.onclick = e => {
    e.stopPropagation();
    moveSelected(btn.dataset.id, Number(btn.dataset.move));
  });
}
function renderTables() {
  const s = series(), c = cfg();
  const rows = s.map(x => {
    const energy = energyOf(x.model, c);
    const sc = x.scheme;
    const total = x.cum[BASE_MONTHS], net = total - x.res;
    const p = costParts(x.model, sc, c);
    const bsT = budgetState();
    const affT = affordOf(x.model, sc, c, bsT);
    return {
      model: x.model, scheme: sc, color: x.color,
      price: x.model.price, listPrice: x.model.list_price,
      cltc: x.model.cltc_kwh_100km != null ? x.model.cltc_kwh_100km : '未核实', cltcSource: x.model.cltc_source || '', rangeKm: x.model.range_km,
      battery: x.model.battery || '未核实', specUrl: x.model.spec_url || '',
      chargerBenefit: x.model.charger_benefit || (x.model.benefits && x.model.benefits.includes('充电桩') ? '见「限时权益内容」' : '未核实'),
      chargerSource: x.model.charger_source || '',
      down: sc.down, term: sc.term, monthly: monthlyLoan(sc, 1), interest: sc.interest, tail: sc.tail,
      upfront: x.cf[0], energy, total, res: x.res, resRate: x.resRate, net,
      peak: p.peak, fixed: p.fixed, variable: p.variable, required: p.required, insMonthly: p.insMonthly, baas: p.baas, energyNote: p.energyNote,
      affStatus: affT.status, affCls: affT.cls, affDiff: affT.diff, cap: bsT.cap,
      avgCash: total / BASE_MONTHS, avgNet: net / BASE_MONTHS,
      over: (x.cf[0] + x.cf[1] > state.monthlyBudget ? 1 : 0) + x.cf.slice(2, BASE_MONTHS + 1).filter(v => v > state.monthlyBudget).length,
      src: sc.source, collected: sc.collected_at, until: sc.valid_until,
      status: sc.verify_status === 'official' ? '官方' : sc.verify_status === 'manual' ? '手动填写' : '媒体转述', note: sc.note, isManual: sc.verify_status === 'manual',
      specStatus: x.model.spec_verify_status === 'official' ? '官方' : '媒体转述', specCollected: x.model.spec_collected_at
    };
  });
  const y = v => yuan(v);
  const m = r => r.model;
  const v = (obj, k) => obj[k] ? esc(obj[k]) : '未核实';
  buildTable('financeTable', rows, [
    ['__group__', '一、官方方案参数'],
    ['选中官方方案', r => esc(r.scheme.name), null],
    ['首付', r => y(r.down), 'down'],
    ['贷款期数', r => r.term + ' 期', null],
    ['月供（首期）', r => y(r.monthly), 'monthly'],
    ['总利息', r => r.interest == null ? '未公布' : y(r.interest), 'interest'],
    ['尾款', r => r.tail ? y(r.tail) : '无', null],
    ['__group__', '二、政策与权益（官网金融 / 权益页）'],
    ['金融活动有效期', r => v(m(r), 'policy_period'), null],
    ['下订 / 提车截止日', r => v(m(r), 'policy_deadline'), null],
    ['官方首付比例或门槛', r => v(m(r), 'down_rule'), null],
    ['可选贷款期限', r => v(m(r), 'terms'), null],
    ['限时权益内容', r => v(m(r), 'benefits'), null],
    ['权益互斥规则', r => v(m(r), 'exclusive'), null],
    ['合作金融机构', r => v(m(r), 'banks'), null, true],
    ['贴息政策适用说明', r => v(m(r), 'subsidy'), null, true],
    ['家充桩权益（官方）', r => esc(r.chargerBenefit) + (r.chargerSource ? `<br><span class="muted">${linkHtml(r.chargerSource)}</span>` : ''), null, true],
    ['__group__', '三、每月成本（三件事）'],
    ['① 车本身月供（月供峰值）', r => y(r.peak), 'peak'],
    ['② 固定开销（不随车型：停车+高速+轮胎+保养+修车预留+洗车）', r => y(r.fixed), null],
    ['③ 浮动开销（随车型：能源费+续保月均+电池租用）', r => {
      const evTxt = energyCounted(r.model, c) ? y(r.energy) + (c.energyActual > 0 ? '（实际填报）' : '') : '未计';
      const detail = `能源费 ${evTxt} + 续保月均 ${y(r.insMonthly)}${r.baas ? ' + 电池租用 ' + y(r.baas) : ''}`;
      return y(r.variable) + `<br><span class="muted">${detail}${r.energyNote ? '；' + esc(r.energyNote) : ''}</span>`;
    }, null],
    ['每月最低需要（①+②+③）', r => y(r.required), 'required'],
    ['预算承受（对比建议上限）', r => `<span class="pick-badge ${r.affCls}">${esc(r.affStatus)}</span><br><span class="muted">建议上限 ${y(r.cap)}/月（${esc(r.affDiff)}）</span>`, null],
    ['__group__', '四、5 年总账与残值'],
    ['提车一次性（首付+税+上牌+首险+家充桩）', r => y(r.upfront), 'upfront'],
    ['5 年总支出（实际花出的钱）', r => y(r.total), 'total'],
    ['残值率 / 5 年后残值估算', r => `${r.resRate}% · ${y(r.res)}`, null],
    ['5 年净成本（总支出 − 残值）', r => y(r.net), 'net'],
    ['5 年月均现金支出（5 年总支出 ÷ 60）', r => y(r.avgCash), 'avgCash'],
    ['5 年全成本月均（5 年净成本 ÷ 60）', r => y(r.avgNet), 'avgNet'],
    ['超出期望月供的月数', r => r.over + ' 个月', null],
    ['方案来源与核验', r => `${esc(r.note || '')}${r.src ? '｜' + linkify(r.src) : '｜无官方来源（本机填写）'} · ${esc(r.status)}${r.collected ? ' · ' + esc(r.collected) : ''}`, null, true]
  ], ['down', 'monthly', 'interest', 'peak', 'required', 'upfront', 'total', 'net', 'avgCash', 'avgNet']);
  buildTable('basicTable', rows, [
    ['销售渠道 / 价格 / 赠品', r => channelCellHtml(m(r)), null],
    ['级别', r => v(m(r), 'level'), null],
    ['车身结构 / 座位数', r => v(m(r), 'body'), null],
    ['长×宽×高 mm', r => fmtSizeMm(m(r).size_mm), null],
    ['轴距 mm', r => m(r).wheelbase_mm != null ? m(r).wheelbase_mm : '未核实', null],
    ['整备质量 kg', r => fmtCurbKg(m(r).curb_kg), null],
    ['后备厢容积 L', r => v(m(r), 'trunk'), null],
    ['官方指导价', r => r.listPrice ? y(r.listPrice) : '未核实', 'listPrice'],
    ['权益后裸车价', r => y(r.price), 'price'],
    ['上市时间', r => v(m(r), 'launch'), null],
    ['CLTC 纯电续航 km', r => r.rangeKm != null ? r.rangeKm : '未核实', null],
    ['CLTC 电耗 kWh/100km', r => r.cltc + (r.cltcSource ? `<br><span class="muted">来源：${linkify(r.cltcSource)}</span>` : ''), 'cltc'],
    ['电池能量 kWh', r => m(r).battery_kwh != null ? m(r).battery_kwh : '未核实', null],
    ['电池类型与电芯品牌', r => esc(r.battery), null],
    ['高压平台 V', r => v(m(r), 'platform'), null],
    ['补能 / 快充', r => v(m(r), 'charge'), null],
    ['驱动形式 / 电机功率', r => v(m(r), 'drive'), null],
    ['0–100km/h 加速', r => m(r).accel_s != null ? m(r).accel_s + 's' : '未核实', null],
    ['最高车速', r => m(r).top_speed_kmh != null ? m(r).top_speed_kmh + 'km/h' : '未核实', null],
    ['整车与三电质保', r => v(m(r), 'warranty'), null],
    ['碰撞安全（C-IASI 分指数）', r => {
      const m0 = m(r);
      const slots = [['乘员', m0.cias_occupant], ['行人', m0.cias_pedestrian], ['辅助', m0.cias_assist], ['耐撞与维修经济性', m0.repair_economy]]
        .map(([label, g]) => g
          ? `<span class="ciras" title="${esc(`C-IASI ${label === '耐撞与维修经济性' ? '耐撞性与维修经济性' : label}分指数：${CIRAS_LABEL[g] || g}（相对评级，非维修报价）`)}">${esc(label)}-${esc(g)}${CIRAS_LABEL[g] ? ` · ${esc(CIRAS_LABEL[g])}` : ''}</span>`
          : `<span class="muted">${esc(label)}-${safetyMissingTxt(m0, 'cias_checked')}</span>`)
        .join(' ');
      return slots;
    }, null],
    ['碰撞安全（C-NCAP 星级）', r => {
      const m0 = m(r);
      return m0.cncap
        ? `<span class="ciras ciras-cncap${m0.cncap === '五星PLUS' || m0.cncap === '五星' ? '' : ' ciras-low'}" title="${esc(`中汽中心 C-NCAP 碰撞测试星级：${m0.cncap}${m0.cncap_basis ? ' · ' + esc(m0.cncap_basis) : ''}${m0.cncap_source ? ' · 来源 ' + esc(m0.cncap_source) : ''}`)}">${esc('星级-' + m0.cncap)}</span>`
        : `<span class="muted">星级-${safetyMissingTxt(m0, 'cncap_checked')}</span>`;
    }, null],
    ['辅助驾驶系统与芯片算力', r => v(m(r), 'adas'), null],
    ['座舱芯片与中控屏', r => v(m(r), 'cockpit'), null],
    ['参数来源与核验', r => `${linkify(r.specUrl)} · ${esc(r.specStatus)} · ${esc(r.specCollected || '未核实')}`, null, true]
  ], ['price', 'cltc']);
}
// 只同步视图相关 DOM 与预算输入值，不触发重绘（首屏初始化与 setView 共用，避免首屏连续重绘两次）
function syncViewUi(v) {
  state.view = v;
  document.querySelectorAll('[data-view]').forEach(x => x.classList.toggle('on', x.dataset.view === v));
  const isCum = v !== 'monthly';
  document.getElementById('budgetLabel').textContent = isCum ? '全款预期支出 ¥' : '期望月供 ¥';
  state.budget = isCum ? state.totalBudget : state.monthlyBudget;
  document.getElementById('budget').value = state.budget;
}
function setView(v) {
  // 固定默认：期望月供 5000、全款预期支出 250000；月供视图独占月供预算，持有成本与回血成本共用全款预算
  if (state.view === 'monthly') state.monthlyBudget = state.budget;
  else state.totalBudget = state.budget;
  syncViewUi(v);
  renderChart();
  saveViewState();
}
function renderAll() { renderFilters(); renderPicks(); renderChart(); renderPolicyViews(); saveCfg(); saveSelectionState(); updateStaleNotice(); }

document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => { setView(b.dataset.view); saveViewState(); });
// 纵轴刻度：线性 / 纵轴分段（仅每月成本）/ 对数（全部视图）
document.querySelectorAll('[data-scale]').forEach(b => b.onclick = () => {
  state.scale = b.dataset.scale;
  document.querySelectorAll('[data-scale]').forEach(x => x.classList.toggle('on', x.dataset.scale === state.scale));
  renderChart();
  saveViewState();
});
// 保险缴费方式：按年实缴 / 平摊到每月（写入 cfc-insMode，可持久化）
document.querySelectorAll('[data-insmode]').forEach(b => {
  b.classList.toggle('on', b.dataset.insmode === state.insMode);
  b.onclick = () => {
    state.insMode = b.dataset.insmode;
    try { localStorage.setItem('cfc-insMode', state.insMode); } catch (e) {}
    document.querySelectorAll('[data-insmode]').forEach(x => x.classList.toggle('on', x.dataset.insmode === state.insMode));
    renderChart();
    saveViewState();
  };
});
document.getElementById('budget').oninput = e => { state.budget = Number(e.target.value) || 0; if (state.view === 'monthly') state.monthlyBudget = state.budget; else state.totalBudget = state.budget; renderChart(); saveViewState(); };
const toggleExpect = document.getElementById('toggleExpect');
if (toggleExpect) toggleExpect.onclick = () => { state.showExpect = !state.showExpect; renderChart(); saveViewState(); };
document.getElementById('clearSelected').onclick = () => { state.selected = []; state.pinMonth = null; state._beforeSeats = null; renderAll(); };
document.getElementById('defaultSelected').onclick = () => {
  state.selected = defaultIds();
  state.battery = {};
  DATA.models.forEach(m => { const ds = pickDefaultScheme(viewOf(m)); DEFAULT_SCHEME[m.id] = ds ? ds.id : null; });
  state.selected.forEach(id => state.scheme[id] = DEFAULT_SCHEME[id]);
  state.pinMonth = null;
  state._beforeSeats = null;
  state.brandFilters = [];
  state.priceFilters = [];
  state.seriesPick = null;
  // 「6 人以上」筛选下点「默认」：默认 5 款多为 5 座，候选会被筛空；重置为 1–2 人再选默认
  const seatsEl = document.getElementById('seats');
  if (seatsEl && seatsEl.value === '6') seatsEl.value = '1';
  renderAll();
};
document.getElementById('resRate').oninput = e => {
  state.resRate = Number(e.target.value) || 0;
  try { localStorage.setItem('cfc-resRate', e.target.value); } catch (err) {}
  renderChart();
};
// 选车型自检与固定开销自动联动：不再重复填两遍
// - 固定车位/家充 ↔ 家停车、电价（标准预设才自动切，用户自定义价格不被覆盖）
// - 常载 6 人以上 → 下方车型候选用 6/7 座筛选
{
  const cc = document.getElementById('chargeCond');
  const ph = document.getElementById('parkHome');
  const el = document.getElementById('elec');
  const stdElec = [0.35, 0.6, 1.3, 1.8];
  const isPreset = v => stdElec.includes(Number(v));
  if (cc && ph && el) {
    cc.addEventListener('change', () => {
      const home = [0.35, 0.6].includes(Number(el.value));
      if (cc.value === 'home') {
        if (isPreset(el.value) && !home) el.value = '0.6';
        if (Number(ph.value) === 0) ph.value = '400';
      } else if (cc.value === 'none') {
        if (home) el.value = '1.3';
        if (Number(ph.value) !== 0) ph.value = '0';
      } else {
        if (home) el.value = '1.3';
      }
      syncPreset('elec');
    });
    ph.addEventListener('input', () => {
      const v = Number(ph.value) || 0;
      if (v === 0 && cc.value !== 'none') {
        cc.value = 'none';
        if ([0.35, 0.6].includes(Number(el.value))) el.value = '1.3';
        syncPreset('elec');
      } else if (v > 0 && cc.value === 'none') {
        cc.value = 'nocharge';
      }
    });
    el.addEventListener('input', () => {
      const v = Number(el.value);
      if ([0.35, 0.6].includes(v) && cc.value !== 'home') {
        cc.value = 'home';
        if (Number(ph.value) === 0) ph.value = '400';
      } else if ([1.3, 1.8].includes(v) && cc.value === 'home') {
        cc.value = 'nocharge';
      }
    });
    // 首次加载且没有保存过 chargeCond 时，按已保存的家停车 / 电价推断，避免重复选择
    try {
      if (localStorage.getItem('cfc-chargeCond') === null) {
        const pv = Number(ph.value) || 0, ev = Number(el.value);
        cc.value = pv === 0 ? 'none' : ([0.35, 0.6].includes(ev) ? 'home' : 'nocharge');
      }
    } catch (e) {}
  }
  const se = document.getElementById('seats');
  if (se) se.addEventListener('change', () => {
    if (se.value === '6') {
      const compat = DATA.models.filter(seatOkModel).map(m => m.id);
      if (compat.length && !state.selected.some(id => compat.includes(id))) {
        state._beforeSeats = state.selected.slice();
        state.selected = compat.slice(0, 10);
        state.pinMonth = null;
        renderAll();
      }
    } else if (state._beforeSeats) {
      state.selected = state._beforeSeats.slice();
      state._beforeSeats = null;
      state.pinMonth = null;
      renderAll();
    }
  });
}
CFG_KEYS.forEach(k => {
  const el = document.getElementById(k);
  if (!el) return;
  el.oninput = el.onchange = () => {
    // 切换大区时先重填省份下拉（默认该大区第一个省份），再按实际省份重算
    if (k === 'area') fillProvinceOptions(el.value, null);
    // 固定开销 / 预算变化可能改变「默认推荐方案」（钱最少可承受才选它，否则月供压力最小）；
    // 用户手动改过的方案不跟随；方案变了要重绘卡片（下拉选中项与统计数字）
    const schemeChanged = recomputeDefaultSchemes();
    renderChart();
    if (schemeChanged) renderPicks();
    saveCfg(); syncPreset(k); if (k === 'seats') renderFilters();
  };
});
// 续航达成率由「省份 × 出行习惯」自动决定（见 RANGE_TIERS / PROVINCES）；area 只负责筛选省份，province 是实际生效的输入
// 放大图表：像图片一样在浮层中查看当前图表（静态克隆，不改变原图交互）
const zoomBtn = document.getElementById('zoomChart');
let zoomModal = null;
let zoomOpener = null;
const closeZoom = () => { if (zoomModal && !zoomModal.hidden) { zoomModal.hidden = true; unlockPageScroll(); if (zoomOpener && zoomOpener.focus) zoomOpener.focus(); } };
if (zoomBtn) zoomBtn.onclick = e => {
  e.stopPropagation();
  const pageEl = document.querySelector('.cfc-page');
  if (!pageEl) return;
  closePickModal(); // 与成本明细弹窗互斥：同一时间只开一个模态层
  if (!zoomModal) {
    zoomModal = document.createElement('div');
    zoomModal.className = 'zoommodal';
    zoomModal.hidden = true;
    zoomModal.innerHTML = '<div class="zoompanel" role="dialog" aria-modal="true" aria-label="放大图表"><div class="zoomhead"><div class="legend" id="zoomLegend"></div><button type="button" class="zoomclose" aria-label="关闭">×</button></div><div class="zoomchart" id="zoomChartBox"></div><div class="zoomnote muted" id="zoomNote"></div></div>';
    pageEl.appendChild(zoomModal);
    zoomModal.addEventListener('click', ev => {
      ev.stopPropagation();
      if (ev.target === zoomModal) closeZoom();
    });
    containModalScroll(zoomModal, '.zoompanel');
    zoomModal.querySelector('.zoomclose').onclick = closeZoom;
  }
  document.getElementById('zoomLegend').innerHTML = document.getElementById('legend').innerHTML;
  document.getElementById('zoomNote').textContent = document.getElementById('chartNote').textContent;
  const clone = document.getElementById('chart').cloneNode(true);
  clone.removeAttribute('id');
  clone.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
  // 克隆图是静态「图片」：去掉固定标尺线与「第N月」标签（浮窗读数不随克隆，留着标尺反而没有对应数字）
  clone.querySelectorAll('.pinline,.pinbg,.pintext,.cross').forEach(el => el.remove());
  clone.setAttribute('aria-hidden', 'true');
  const box = document.getElementById('zoomChartBox');
  box.innerHTML = '';
  box.appendChild(clone);
  zoomModal.hidden = false;
  lockPageScroll();
  zoomOpener = zoomBtn;
  const closeBtn = zoomModal.querySelector('.zoomclose');
  if (closeBtn) closeBtn.focus();
};
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { closeZoom(); closePickModal(); return; }
  // 成本明细弹窗打开时把 Tab 焦点圈定在弹窗内（与背景 .wrap 的 inert 双保险）
  if (e.key === 'Tab' && pickModal && !pickModal.hidden) {
    const focusable = [...pickModal.querySelectorAll('a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')]
      .filter(el => el.getClientRects().length > 0);
    if (!focusable.length) return;
    const first = focusable[0], last = focusable[focusable.length - 1], active = document.activeElement;
    if (!pickModal.contains(active)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && active === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
  }
});
// 点击图表外侧（鼠标与触屏通用）：关闭悬浮窗与已固定的标尺
document.addEventListener('click', e => {
  // 放大图表浮层内的点击（关闭按钮、滚动条、图例等）不当作「点击图表外侧」，不清固定标尺
  if (e.target instanceof Element && e.target.closest('.zoommodal, .pickmodal')) return;
  const svgEl = document.getElementById('chart');
  if (svgEl) {
    const r = svgEl.getBoundingClientRect();
    if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) return;
  }
  const tipEl = document.getElementById('tip'), crossEl = document.getElementById('cross');
  if (tipEl) tipEl.style.display = 'none';
  if (crossEl) crossEl.setAttribute('visibility', 'hidden');
  if (state.pinMonth !== null) { state.pinMonth = null; renderChart(); }
});
// 页面滚动：固定标尺时浮窗随文档滚动、与标尺线相对静止；未固定时隐藏悬停浮窗
window.addEventListener('scroll', () => {
  if (state.pinMonth !== null) return;
  const tipEl = document.getElementById('tip'), crossEl = document.getElementById('cross');
  if (tipEl) tipEl.style.display = 'none';
  if (crossEl) crossEl.setAttribute('visibility', 'hidden');
}, { passive: true });
// 窗口尺寸变化：固定标尺时重绘并重新计算浮窗位置；未固定时隐藏悬停浮窗
window.addEventListener('resize', () => {
  if (state.pinMonth !== null) renderChart();
  else {
    const t = document.getElementById('tip'), c = document.getElementById('cross');
    if (t) t.style.display = 'none';
    if (c) c.setAttribute('visibility', 'hidden');
  }
});
// 浮窗步骤导航：滚动时高亮当前所在区块（最后一段滚到底部时高亮「参数对比表」），点击平滑滚到对应区块
(function initNav() {
  const nav = document.getElementById('cfcNav');
  if (!nav) return;
  const links = [...nav.querySelectorAll('a[data-nav]')];
  const secs = links.map(a => document.getElementById(a.dataset.nav)).filter(Boolean);
  if (!secs.length) return;
  const setActive = id => links.forEach(a => {
    const on = a.dataset.nav === id;
    a.classList.toggle('on', on);
    if (on) a.setAttribute('aria-current', 'step'); else a.removeAttribute('aria-current');
  });
  let ticking = false;
  let lockId = null, lockTimer = 0; // 点击导航后锁定高亮到目标（滚动期间不被途经区块抢走），滚动结束后释放
  const update = () => {
    ticking = false;
    if (lockId) { setActive(lockId); return; }
    // 区块顶边进入吸顶导航下方约 36px 即视为当前区块；滚过最后一个导航区块（数据与口径说明 / 附录）后取消高亮
    const offset = nav.getBoundingClientRect().height + 36;
    let cur = null;
    for (const s of secs) if (s.getBoundingClientRect().top <= offset) cur = s;
    if (cur && cur.getBoundingClientRect().bottom <= offset) cur = null;
    if (!cur && window.scrollY < 80) cur = secs[0];
    setActive(cur ? cur.id : null);
  };
  const releaseLock = () => { if (!lockId) return; lockId = null; clearTimeout(lockTimer); lockTimer = 0; update(); };
  const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  window.addEventListener('scrollend', releaseLock, { passive: true });
  links.forEach(a => a.addEventListener('click', e => {
    const target = document.getElementById(a.dataset.nav);
    if (!target) return;
    e.preventDefault();
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setActive(a.dataset.nav); // 点击即高亮目标步骤
    lockId = a.dataset.nav;
    clearTimeout(lockTimer);
    lockTimer = setTimeout(releaseLock, 1000); // 兜底：无 scrollend 或无需滚动时释放
    target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    if (history.replaceState) history.replaceState(null, '', '#' + a.dataset.nav);
  }));
  update();
})();
// 固定开销各类别的图标（与类别语义对应的线性图标，24×24 视图框）
const FIX_ICONS = {
  park: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M9.5 17V7h3.4a3 3 0 0 1 0 6H9.5"/>',
  charge: '<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8Z"/>',
  trip: '<path d="M4 20 9 4"/><path d="M20 20 15 4"/><path d="M12 5v3M12 11v3M12 17v3"/>',
  maint: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
  budget: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 12h.01M18 12h.01"/>',
  buy: '<path d="M20.59 13.41 12 22 2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82Z"/><circle cx="7" cy="7" r="1.3"/>',
  summary: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>'
};
// 把每类卡片的当前花销汇总（.fixsum-main）同步到左侧导航按钮的小字金额
function syncFixNav() {
  document.querySelectorAll('.fixnav-btn').forEach(btn => {
    const row = document.getElementById(btn.getAttribute('aria-controls'));
    const amt = btn.querySelector('.fixnav-amt');
    const main = row && row.querySelector('.fixsum-main');
    if (amt) amt.textContent = main ? main.textContent : '';
  });
}
// 固定开销类别导航（窄屏）：用 5 行 .fixrow 生成左侧类别按钮（图标 → 分类名 → 当前金额小字），
// 点按钮在右侧展开对应的一类；桌面端由 CSS 隐藏左侧导航并显示全部 5 行，交互只在 ≤900px 生效
(function initFixNav() {
  const sec = document.getElementById('sec-fixed');
  const wrap = sec && sec.querySelector('.fixwrap');
  const rowsEl = sec && sec.querySelector('.fixrows');
  if (!wrap || !rowsEl) return;
  const rows = [...rowsEl.querySelectorAll('.fixrow')];
  if (!rows.length) return;
  const nav = document.createElement('div');
  nav.className = 'fixnav';
  nav.setAttribute('aria-label', '固定开销类别');
  const inner = document.createElement('div');
  inner.className = 'fixnav-inner';
  nav.appendChild(inner);
  wrap.insertBefore(nav, rowsEl);
  const svg = key => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${FIX_ICONS[key] || ''}</svg>`;
  const setActive = i => {
    rows.forEach((row, k) => row.classList.toggle('active', k === i));
    btns.forEach((btn, k) => {
      btn.classList.toggle('on', k === i);
      btn.setAttribute('aria-expanded', k === i ? 'true' : 'false');
    });
  };
  const btns = rows.map((row, i) => {
    if (!row.id) row.id = 'fixrow-' + i;
    const h3 = row.querySelector('h3');
    const label = row.dataset.fixLabel || (h3 ? h3.textContent : '');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'fixnav-btn';
    btn.setAttribute('aria-controls', row.id);
    btn.setAttribute('aria-expanded', i === 0 ? 'true' : 'false');
    if (h3) btn.title = h3.textContent;
    btn.innerHTML = svg(row.dataset.fixIcon) + '<span class="fixnav-txt"></span><span class="fixnav-amt"></span>';
    btn.querySelector('.fixnav-txt').textContent = label;
    btn.addEventListener('click', () => {
      setActive(i);
      // 若当前滚动位置已在卡片中部，切换后把新卡片顶端拉回吸顶导航下方，避免停在半截
      const navEl = document.getElementById('cfcNav');
      const top = (navEl ? navEl.getBoundingClientRect().bottom : 0) + 8;
      const r = row.getBoundingClientRect();
      if (r.top < top) {
        const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        window.scrollBy({ top: r.top - top, behavior: reduce ? 'auto' : 'smooth' });
      }
    });
    inner.appendChild(btn);
    return btn;
  });
  setActive(0);
  syncFixNav();
})();
const qView = new URLSearchParams(location.search).get('view');
// 上次保存了「6 人以上」时，候选只显示 6/7 座；无本机选择记忆时初始选中同步为 6/7 座车型，避免默认 5 款全被筛掉
(function initSeatsSelection() {
  const se = document.getElementById('seats');
  if (initialSource === 'default' && se && se.value === '6') {
    const compat = DATA.models.filter(seatOkModel).map(m => m.id);
    if (compat.length) state.selected = compat.slice(0, 10);
  }
})();
// ---------- 导出（核心结果 + 复合链接）与 AI 复核 ----------
const absHref = rel => { try { return new URL(rel, location.href).href; } catch (e) { return rel; } };
function buildReproduceUrl() {
  const u = new URL(location.href);
  u.search = '';
  u.hash = '';
  const s = encodeStateParam();
  if (s) u.searchParams.set('s', s);
  return u.href;
}
function viewLabelOf(v) { return v === 'monthly' ? '每月成本' : v === 'cumulative' ? '持有成本' : v === 'net' ? '回血成本' : v; }
function buildExportPayload() {
  const c = cfg(), bs = budgetState();
  const xs = series();
  const xMap = new Map(xs.map(x => [x.model.id, x]));
  const models = state.selected.map(id => {
    const raw = rawById(id), m = byId(id), sc = schemeOf(m, id);
    const links = {
      spec_page: m.spec_url || null,
      finance_page: m.finance_url || null,
      scheme_source: sc && sc.source ? sc.source : null
    };
    if (!sc) {
      return {
        id, brand: m.brand, series: m.series, model: m.model, price: m.price, list_price: m.list_price,
        available: false, finance_note: raw && raw.finance_note ? raw.finance_note : null, scheme: null, results: null, links
      };
    }
    const x = xMap.get(id);
    const peak = schemeStats(sc).peak;
    const kind = sc.verify_status === 'manual' ? 'manual' : sc.verify_status === 'official' ? 'official' : 'media';
    const total = x ? x.cum[BASE_MONTHS] : null;
    const net = x ? x.net[BASE_MONTHS] : null;
    const parts = costParts(m, sc, c);
    const aff = affordOf(m, sc, c, bs);
    return {
      id, brand: m.brand, series: m.series, model: m.model, price: m.price, list_price: m.list_price,
      available: true,
      scheme: {
        id: sc.id, name: sc.name, kind, verify_status: sc.verify_status, manual: !!sc.manual,
        down: sc.down, term: sc.term, phases: sc.phases, tail: sc.tail, interest: sc.interest,
        note: sc.note || '', source: sc.source || null, collected_at: sc.collected_at || null, valid_until: sc.valid_until || null
      },
      results: x ? {
        upfront: x.cf[0],
        five_year_total: total,
        five_year_net: net,
        five_year_avg_cash_monthly: total / BASE_MONTHS,
        five_year_full_cost_monthly: net / BASE_MONTHS,
        monthly_fixed_avg: monthlyFixedOf(m, c),
        monthly_loan: parts.peak,
        monthly_fixed: parts.fixed,
        monthly_variable: parts.variable,
        monthly_min_required: parts.required,
        affordability: aff.status,
        energy_monthly: parts.energy,
        residual_rate: x.resRate,
        residual_value: x.res,
        monthly_peak: peak
      } : null,
      links
    };
  });
  return {
    kind: 'car-finance-export', v: 1, generated_at: new Date().toISOString(),
    data: {
      schema_version: DATA.schema_version != null ? DATA.schema_version : 2,
      snapshot_date: DATA.snapshot_date || null,
      valid_until: DATA.valid_until || null,
      api_url: absHref(API_URL),
      llms_txt_url: absHref('llms.txt'),
      reproduce_url: buildReproduceUrl()
    },
    settings: {
      view: state.view, view_label: viewLabelOf(state.view), scale: state.scale, ins_mode: state.insMode,
      show_expect: state.showExpect, expected_budget: state.budget,
      monthly_budget: state.monthlyBudget, total_budget: state.totalBudget,
      surplus: bs.surplus, margin_pct: bs.marginPct, res_rate: state.resRate,
      inputs: snapshotCfgDom(),
      computed: { range_rate_pct: c.rangeRate, tire_monthly: c.tire, maint_total_monthly: c.maintTotal }
    },
    models,
    notes: [
      '价格为官方权益后裸车价与官方指导价的公开数据；实际价格、权益与金融方案以品牌官网为准。',
      '提车一次性 / 5 年总支出 / 5 年净成本 / 月均等为用户设定下的估算结果（购置税按 2026–2027 年新能源汽车减半口径、保险与能源费等为页面公式估算），不构成购车或贷款建议。',
      'kind 为 manual 的方案是用户在本机浏览器手动填写的方案，非官方公布数据。',
      '复核方式：打开 data.reproduce_url 会按同一组选择、方案与输入重新计算；数据 API 见 data.api_url；AI 使用说明见 data.llms_txt_url。'
    ]
  };
}
function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function exportFilename(ext) {
  const d = new Date();
  return `car-finance-${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}-${pad2(d.getHours())}${pad2(d.getMinutes())}.${ext}`;
}
// 导出数据：图表工具栏（#exportData）与附录「本机记忆与数据导出」两处按钮共用同一导出逻辑
document.querySelectorAll('[data-export]').forEach(btn => {
  btn.onclick = () => { const p = buildExportPayload(); downloadFile(exportFilename('json'), JSON.stringify(p, null, 2), 'application/json;charset=utf-8'); };
});
const resetMemoryBtn = document.getElementById('resetMemory');
if (resetMemoryBtn) resetMemoryBtn.onclick = () => {
  if (!window.confirm('确定清空本机保存的选择、金融方案（含手动方案）、固定开销与视图设定，并恢复页面默认？')) return;
  try { Object.keys(localStorage).filter(k => k.startsWith('cfc-')).forEach(k => localStorage.removeItem(k)); } catch (e) {}
  location.href = location.pathname;
};
// 静态数据区：数据更新日期 / 截止日（国标政策表与已选车型国标符合卡片由 renderPolicyViews() 随选车状态重渲染）
function renderDataText() {
  const sd = DATA.snapshot_date || '—', vu = DATA.valid_until || '—';
  const setText = (id, t) => { const el = document.getElementById(id); if (el) el.textContent = t; };
  setText('metaDate', sd); setText('snapDate', sd); setText('footSnapDate', sd); setText('footValidUntil', vu);
  const snap = document.getElementById('cfcSnap');
  if (snap) snap.title = `车型价格与金融方案的数据更新日期：${sd}`;
}
renderDataText();
const initView = (qView === 'cumulative' || qView === 'monthly' || qView === 'net') && initialSource !== 'url' ? qView : state.view;
syncViewUi(initView);
renderAll();
// 页面顶部明暗切换（复刻 PaperMod 的 pref-theme 逻辑，与站点顶栏主题偏好共用）
(function initThemeToggle() {
  const btn = document.getElementById('cfcThemeToggle');
  if (!btn) return;
  const sync = () => {
    const dark = document.documentElement.dataset.theme === 'dark';
    btn.setAttribute('aria-pressed', dark ? 'true' : 'false');
    btn.title = dark ? '切换到亮色主题' : '切换到暗色主题';
  };
  btn.addEventListener('click', () => {
    const html = document.documentElement;
    if (html.dataset.theme === 'dark') { html.dataset.theme = 'light'; try { localStorage.setItem('pref-theme', 'light'); } catch (e) {} }
    else { html.dataset.theme = 'dark'; try { localStorage.setItem('pref-theme', 'dark'); } catch (e) {} }
    sync();
  });
  sync();
})();
} // run(DATA)
loadAndRun();
})();
