(() => {
'use strict';
const DATA = JSON.parse(document.getElementById('scheme-data').textContent);
const COLORS = ['#2563eb','#f59e0b','#10b981','#8b5cf6','#ec4899','#06b6d4','#f97316','#6366f1','#14b8a6','#e11d48'];
const BASE_MONTHS = 60;
let HORIZON = 72;
const CFG_KEYS = ['parkHome','parkWork','parkTemp','km','area','habit','elec','highway','maintFee','repairFee','washFee','plateFee','chargerFee','incTax','incIns','surplus','margin','chargeCond','seats','trip','cityLimit','energyActual','insFirst','insRenew'];
// 清理已废弃的旧本地键（口径已改：地区改为 area、达成率由地区×出行习惯自动算、保养/修车/洗车拆分），避免旧值残留被误用
const STALE_KEYS = ['region','rangeRate','maintTotal','parkFixed','tireLife','batterySwap','wash','maintenance','repair','repairOn','misc','maint','tire','wide'];
try { STALE_KEYS.forEach(k => localStorage.removeItem('cfc-' + k)); } catch (e) {}
// 续航达成率（CLTC 实际占比）：用车地区 × 出行习惯交叉取值。
// 按标准大区划分 7 档：华南（冬季温暖）最高；华东/华中/西南（南方冬季湿冷）中间档；
// 华北/西北（冬季更冷）再低一档；东北（严寒）最低。默认华东 + 城区为主 = 75%（与改版前默认一致）。
const RANGE_RATES = {
  huanan: { city: 80, highway: 65 },
  huadong: { city: 75, highway: 60 },
  huazhong: { city: 75, highway: 60 },
  xinan: { city: 75, highway: 60 },
  huabei: { city: 70, highway: 55 },
  xibei: { city: 70, highway: 55 },
  dongbei: { city: 65, highway: 50 }
};
const DEFAULT_AREA = 'huadong';
const rangeRateOf = () => {
  const areaEl = document.getElementById('area'), habitEl = document.getElementById('habit');
  const a = RANGE_RATES[areaEl ? areaEl.value : DEFAULT_AREA] || RANGE_RATES[DEFAULT_AREA];
  return habitEl && habitEl.value === 'highway' ? a.highway : a.city;
};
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
    const tier = DATA.models.filter(m => m.price >= lo * 10000 && m.price < hi * 10000);
    const groups = new Map();
    tier.forEach(m => {
      const key = m.brand + '|' + m.series;
      const g = groups.get(key) || { key, sales: 0, items: [] };
      g.sales = Math.max(g.sales, m.sales || 0);
      g.items.push(m);
      groups.set(key, g);
    });
    const ranked = [...groups.values()].filter(g => g.sales > 0 && !used.has(g.key))
      .sort((a, b) => b.sales - a.sales || Math.min(...a.items.map(x => x.price)) - Math.min(...b.items.map(x => x.price)));
    if (!ranked.length) return;
    const pick = ranked[0];
    used.add(pick.key);
    out.push(pick.items.sort((a, b) => a.price - b.price)[0].id);
  });
  return out;
}
const DEFAULT_MONTHLY_BUDGET = 5000, DEFAULT_TOTAL_BUDGET = 250000, DEFAULT_RES_RATE = 35;
const state = { selected: defaultIds(), scheme: {}, battery: {}, resRate: DEFAULT_RES_RATE, view: 'monthly', scale: 'seg', insMode: 'annual', budget: DEFAULT_MONTHLY_BUDGET, monthlyBudget: DEFAULT_MONTHLY_BUDGET, totalBudget: DEFAULT_TOTAL_BUDGET, pinMonth: null, brandFilter: '全部', priceFilter: '全部' };
// 保险缴费方式：annual = 按年实缴（默认，提车交首年、之后每年续保一次）；monthly = 续保费用平摊到每月（估算月均）
try {
  const savedInsMode = localStorage.getItem('cfc-insMode');
  if (savedInsMode === 'annual' || savedInsMode === 'monthly') state.insMode = savedInsMode;
} catch (e) {}
// 默认方案：在官方方案中选贷款期内最高月供最低者（月供压力最小），并列取总支出更低者；
// 多方案车型在方案下拉中标注「推荐方案」，排序保持数据原顺序
function pickDefaultScheme(m) {
  const official = m.schemes.filter(s => s.verify_status === 'official');
  const pool = official.length ? official : m.schemes;
  const peak = s => Math.max(...s.phases.map(p => p.m));
  const total = s => s.down + s.phases.reduce((sum, p) => sum + p.m * (p.to - p.from + 1), 0) + (s.tail || 0);
  return pool.slice().sort((a, b) => peak(a) - peak(b) || total(a) - total(b))[0];
}
const DEFAULT_SCHEME = {};
// 换电车型（YAML 可选 battery_modes：如租电 BaaS / 买断电池）按当前选择生成车型视图；
// 无 battery_modes 的车型原样返回。每项可带 price / list_price / monthly_fee / schemes / note。
function viewOf(m) {
  const modes = m.battery_modes;
  if (!modes || !modes.length) return m;
  const sel = (state.battery && state.battery[m.id]) || modes[0].id;
  const b = modes.find(x => x.id === sel) || modes[0];
  return Object.assign({}, m, {
    price: b.price != null ? b.price : m.price,
    list_price: b.list_price != null ? b.list_price : m.list_price,
    schemes: b.schemes || m.schemes,
    battery_selected: b,
    _batteryMonthly: b.monthly_fee || 0
  });
}
DATA.models.forEach(m => {
  const v = viewOf(m);
  DEFAULT_SCHEME[m.id] = pickDefaultScheme(v).id;
  state.scheme[m.id] = DEFAULT_SCHEME[m.id];
});
const rawById = id => DATA.models.find(m => m.id === id);
const byId = id => { const m = rawById(id); return m ? viewOf(m) : undefined; };
const schemeOf = (m, id) => m.schemes.find(s => s.id === state.scheme[id]) || m.schemes.find(s => s.id === DEFAULT_SCHEME[id]) || m.schemes[0];
const nonEV = m => !!m.powertrain && m.powertrain !== '纯电';
const seatOkModel = m => /[67]座|六座|七座/.test(String(m.body || ''));
// 月均能源费：非纯电不计；填了「实际月电费」后所有纯电车型改按实际值（不再受 CLTC 电耗是否公布限制）
const energyOf = (m, c) => nonEV(m) ? 0 : (c.energyActual > 0 ? c.energyActual : (m.cltc ? c.km * (m.cltc / 100) / (c.rangeRate / 100) * 1.1 * c.elec : 0));
const energyCounted = (m, c) => !nonEV(m) && (c.energyActual > 0 || !!m.cltc);
const fmt = n => Math.round(n).toLocaleString('zh-CN');
const yuan = n => '¥' + fmt(n);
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
function linkTitle(url) {
  if (url.includes('tesla.cn')) return '特斯拉官网';
  if (url.includes('xiaomiev.com') || url.includes('airstarfinance.net')) return '小米汽车官网';
  if (url.includes('lixiang.com')) return '理想汽车官网';
  if (url.includes('xiaopeng.com')) return '小鹏汽车官网';
  if (url.includes('leapmotor.com') || url.includes('leapmotor.cn')) return '零跑汽车官网';
  if (url.includes('zeekrlife.com') || url.includes('zeekr.com')) return '极氪官网';
  if (url.includes('hima.auto')) return '鸿蒙智行官网';
  if (url.includes('aito.auto')) return '问界官网';
  if (url.includes('nio.cn') || url.includes('nio.com')) return '蔚来官网';
  if (url.includes('onvo.cn')) return '乐道官网';
  if (url.includes('jisuepc.com')) return '工信部公告查询';
  if (url.includes('yoojia.com')) return '有驾';
  if (url.includes('12365auto.com')) return '媒体报道';
  if (url.includes('dongchedi.com')) return '懂车帝二手车';
  if (url.includes('che168.com')) return '汽车之家二手车';
  if (url.includes('guazi.com')) return '瓜子二手车';
  if (url.includes('renrenche.com')) return '人人车';
  if (url.includes('cada.cn')) return '中国汽车流通协会';
  if (url.includes('jingzhengu.com')) return '精真估';
  if (url.includes('che300.com')) return '车300';
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch (e) { return url; }
}
function linkHtml(url) {
  const s = String(url);
  if (!/^https?:\/\//i.test(s)) return s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  return `<a href="${s}" target="_blank" rel="noopener">${linkTitle(s)}</a>`;
}
function linkify(text) {
  return String(text).replace(/(https?:\/\/[^\s|｜]+)/g, (m, u) => linkHtml(u));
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
// 旧版用车地区键值（south / north）已废弃：本地存值不在当前选项内时回落到默认华东
const areaEl0 = document.getElementById('area');
if (areaEl0 && !RANGE_RATES[areaEl0.value]) areaEl0.value = DEFAULT_AREA;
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
function cashflow(model, scheme, c) {
  const arr = new Array(HORIZON + 1).fill(0);
  // 购置税按 2026–2027 年新能源汽车减半征收口径：全额税额 T = 车价 ÷ 1.13 × 10%，
  // 减税额 = min(T/2, 15000)，应纳税额 = T − min(T/2, 15000)；另加上牌费
  const taxFull = model.price / 1.13 * 0.10;
  const tax = c.incTax ? taxFull - Math.min(taxFull / 2, 15000) + c.plateFee : 0;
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
  const maxTerm = Math.max(...state.selected.map(id => {
    const m = byId(id);
    return schemeOf(m, id).term;
  }));
  HORIZON = Math.max(BASE_MONTHS, maxTerm + 12);
  // 横轴缩短后固定标尺月份可能越界（会显示 ¥NaN），越界时取消固定
  if (state.pinMonth !== null && state.pinMonth > HORIZON) state.pinMonth = null;
  return state.selected.map((id, i) => {
    const m = byId(id), sc = schemeOf(m, id);
    const cf = cashflow(m, sc, c);
    const cum = []; let sum = 0;
    cf.forEach(v => { sum += v; cum.push(sum); });
    // 残值率优先用车型自带残值数据（res_default，后续可替换为官方/网络核实值）；某车型无数据时才用第 1 区兜底残值率
    const rate = m.res_default ?? state.resRate;
    const res = m.price * rate / 100;
    const net = cum.map((v, k) => v + remainingLoan(sc, k) - resaleValue(m.price, rate, k));
    return { model:m, scheme:sc, color:COLORS[i], cf, cum, net, res, resRate: rate };
  });
}

// 排序：按品牌官方顺序 → 系列（官方系列顺序优先，其余按最低价升序）→ 配置价格升序
const BRAND_ORDER = ['特斯拉','小米','理想','小鹏','零跑','极氪','鸿蒙智行'];
const SERIES_PIN = {
  '小米': ['SU7','SU7 Ultra','YU7'],
  '理想': ['i6','理想i8','理想i9','理想MEGA','理想L6','理想L8','理想L9'],
  '小鹏': ['G9L','MONA L03','MONA M03','G6','P7+','G7'],
  '特斯拉': ['Model 3','Model Y']
};
(function sortModels() {
  const brandRank = b => { const i = BRAND_ORDER.indexOf(b); return i < 0 ? 999 : i; };
  const minPrice = (brand, series) => Math.min(...DATA.models.filter(m => m.brand === brand && m.series === series).map(m => m.price));
  const seriesRank = (brand, series) => {
    const pin = SERIES_PIN[brand] || [], i = pin.indexOf(series);
    return i >= 0 ? i : pin.length + minPrice(brand, series);
  };
  DATA.models.sort((a, b) =>
    brandRank(a.brand) - brandRank(b.brand) ||
    seriesRank(a.brand, a.series) - seriesRank(b.brand, b.series) ||
    a.price - b.price
  );
})();

// 数据过期提示：多数方案活动截止日早于本地当天时，显示顶部提示条，并把浮窗导航的数据快照胶囊标红
(function initStaleNotice() {
  if (!DATA.valid_until) return;
  const d = new Date(), pad = n => String(n).padStart(2, '0');
  const today = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  if (today <= DATA.valid_until) return;
  const el = document.getElementById('staleNotice');
  if (el) {
    el.textContent = `数据快照于 ${DATA.snapshot_date}，多数方案活动截止日 ${DATA.valid_until} 已过，实际方案与价格以品牌官网为准。`;
    el.hidden = false;
  }
  const snap = document.getElementById('cfcSnap');
  if (snap) {
    snap.classList.add('expired');
    snap.title = `已过期：数据快照 ${DATA.snapshot_date}，多数方案活动截止日 ${DATA.valid_until} 已过，实际方案与价格以品牌官网为准`;
  }
})();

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
function renderFilters() {
  const models = DATA.models;
  const brands = ['全部', ...new Set(models.map(m => m.brand))];
  document.getElementById('priceRow').innerHTML = PRICE_RANGES.map(r =>
    `<button type="button" class="chip ${state.priceFilter === r.key ? 'on' : ''}" data-range="${r.key}">${r.key}</button>`).join('');
  document.querySelectorAll('#priceRow .chip').forEach(b => b.onclick = () => {
    state.priceFilter = b.dataset.range; renderFilters();
  });
  document.getElementById('brandRow').innerHTML = brands.map(b =>
    `<button type="button" class="chip ${state.brandFilter === b ? 'on' : ''}" data-brand="${b}">${b}</button>`).join('');
  document.querySelectorAll('#brandRow .chip').forEach(b => b.onclick = () => {
    state.brandFilter = b.dataset.brand; renderFilters();
  });
  const range = PRICE_RANGES.find(r => r.key === state.priceFilter) || PRICE_RANGES[0];
  const priceOf = m => byId(m.id).price;
  // 价位与厂商是「同时满足」的关系；价位按当前显示的裸车价判断（换电车型随所选电池方案联动）
  const brandPool = models.filter(m => state.brandFilter === '全部' || m.brand === state.brandFilter);
  // 自检「6 人以上」自动筛选 6/7 座车型（不隐藏已选，只在已选提示里标出）
  const seatsEl = document.getElementById('seats');
  const only6 = seatsEl && seatsEl.value === '6';
  const visible = brandPool.filter(m => range.ok(priceOf(m)) && (!only6 || seatOkModel(m)));
  const chipHtml = m => `<button type="button" class="chip ${state.selected.includes(m.id) ? 'selected' : ''}" data-id="${m.id}">${m.model} · ${(priceOf(m)/10000).toFixed(2)}万</button>`;
  if (!visible.length) {
    const ps = brandPool.map(priceOf);
    const lo = Math.min(...ps), hi = Math.max(...ps);
    const who = state.brandFilter === '全部' ? '全部' : state.brandFilter;
    document.getElementById('seriesRows').innerHTML = `<div class="muted">没有符合条件的车型，换个价位或厂商试试（${who}收录车型价格 ${(lo / 10000).toFixed(2)}–${(hi / 10000).toFixed(2)} 万元）${only6 ? '；已按「6 人以上」只显示 6/7 座车型' : ''}。</div>`;
  } else if (state.brandFilter === '全部') {
    document.getElementById('seriesRows').innerHTML = `<div class="chips">${visible.map(chipHtml).join('')}</div>`;
  } else {
    const groups = new Map();
    visible.forEach(m => {
      const key = m.series || m.model;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(m);
    });
    document.getElementById('seriesRows').innerHTML = [...groups.values()].map(items =>
      `<div class="chips" style="margin-bottom:7px">${items.map(chipHtml).join('')}</div>`
    ).join('');
  }
  document.querySelectorAll('#seriesRows .chip').forEach(b => b.onclick = () => toggleModel(b.dataset.id));
  document.getElementById('selectedRow').innerHTML = state.selected.length
    ? state.selected.map(id => {
        const m = byId(id);
        return `<button type="button" class="chip on" data-remove="${id}">${m.brand} ${m.model}<span class="x">×</span></button>`;
      }).join('')
    : '<span class="muted">未选择车型</span>';
  document.querySelectorAll('#selectedRow .chip').forEach(b => b.onclick = () => toggleModel(b.dataset.remove));
  document.getElementById('selectedCount').textContent = `已选 ${state.selected.length} / 10 款`;
}
function renderPicks() {
  document.getElementById('picks').innerHTML = state.selected.map((id, i) => {
    const m = byId(id), sc = schemeOf(m, id);
    const options = m.schemes.map(s => `<option value="${s.id}" ${s.id===sc.id?'selected':''}>${s.name}${m.schemes.length > 1 && s.id === DEFAULT_SCHEME[m.id] ? '（推荐方案）' : ''}</option>`).join('');
    const src = linkHtml(sc.source);
    const fin = m.finance_url ? `官方金融页：${linkHtml(m.finance_url)} · ` : '';
    const bm = m.battery_selected;
    const batteryHtml = m.battery_modes && m.battery_modes.length > 1
      ? `<div class="field"><label>电池方案</label><select data-battery="${id}">${m.battery_modes.map(b => `<option value="${b.id}" ${b.id === bm.id ? 'selected' : ''}>${b.name}${b.recommended ? '（推荐）' : ''}</option>`).join('')}</select>${bm.note ? `<div class="muted">${bm.note}</div>` : ''}</div>`
      : '';
    return `<div class="pick">
      <div class="head"><strong><span class="dot" style="background:${COLORS[i]}"></span>${m.brand} ${m.model}</strong><span class="muted">${yuan(m.price)}</span></div>
      ${batteryHtml}
      <select data-id="${id}">${options}</select>
      <div class="kv"><span>首付 <b>${yuan(sc.down)}</b></span><span>期数 <b>${sc.term}期</b></span>
        <span>月供 <b>${yuan(monthlyLoan(sc,1))}</b></span><span>利息 <b>${sc.interest==null?'未公布':yuan(sc.interest)}</b></span>
        ${sc.tail?`<span>尾款 <b>${yuan(sc.tail)}</b></span>`:''}
        ${m._batteryMonthly?`<span>电池租用 <b>${yuan(m._batteryMonthly)}/月</b></span>`:''}</div>
      <div class="muted" style="margin-top:4px">${sc.note}</div>
      <div class="src">${fin}来源：${src} · 采集 ${sc.collected_at} · 截止 ${sc.valid_until} · ${sc.verify_status==='official'?'官方':'媒体转述'}</div>
    </div>`;
  }).join('');
  document.querySelectorAll('#picks select[data-id]').forEach(sel => sel.onchange = () => {
    state.scheme[sel.dataset.id] = sel.value; renderAll();
  });
  document.querySelectorAll('#picks select[data-battery]').forEach(sel => sel.onchange = () => {
    const id = sel.dataset.battery;
    state.battery[id] = sel.value;
    const v = byId(id);
    DEFAULT_SCHEME[id] = pickDefaultScheme(v).id;
    state.scheme[id] = DEFAULT_SCHEME[id];
    renderAll();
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
// 月均养车成本（不含月供、不含首年保险提车一次性；与表 1「月均固定开销」同口径）
function monthlyFixedOf(m, c) {
  const energy = energyOf(m, c);
  const insMonthly = c.incIns ? (c.insRenew > 0 ? c.insRenew * 4 / 60 : m.price * 0.0231 * 4 / 60) : 0;
  return c.parkHome + c.parkWork + c.parkTemp + c.highway + c.maintTotal + c.tire + energy + insMonthly + (m._batteryMonthly || 0);
}
const sumRange = vals => {
  if (!vals.length) return '—';
  const lo = Math.min(...vals), hi = Math.max(...vals);
  return Math.abs(hi - lo) < 0.5 ? yuan(lo) : `${yuan(lo)}–${yuan(hi)}`;
};
function renderFixedSums(c) {
  const set = (id, txt) => { const el = document.getElementById(id); if (el) el.textContent = txt; };
  const models = state.selected.map(id => byId(id)).filter(Boolean);
  // 停车
  set('sumPark', `约 ${yuan(c.parkHome + c.parkWork + c.parkTemp)}/月`);
  set('sumParkSub', `家 ${yuan(c.parkHome)} + 公司 ${yuan(c.parkWork)} + 临时 ${yuan(c.parkTemp)}`);
  // 充电（能源费随所选车型电耗变化；填了「实际月电费」则直接按实际值，不再估算；增程 / 插混不计纯电能源费）
  const hasEV = models.some(m => energyCounted(m, c));
  if (!models.length) {
    set('sumEnergy', '选择车型后显示');
    set('sumEnergySub', '能源费按已选车型的 CLTC 电耗与电价估算');
  } else if (c.energyActual > 0 && hasEV) {
    set('sumEnergy', `约 ${yuan(c.energyActual)}/月`);
    set('sumEnergySub', '按你填写的实际月电费替代公式估算（所有已选纯电车型都按这个数）');
  } else {
    const en = models.filter(m => energyCounted(m, c)).map(m => energyOf(m, c));
    if (!en.length) {
      set('sumEnergy', '未计入能源费');
      set('sumEnergySub', '所选车型为增程 / 插混或电耗未公布（纯电车型可填「实际月电费」直接计入）');
    } else {
      set('sumEnergy', `约 ${sumRange(en)}/月`);
      set('sumEnergySub', '按已选车型电耗与电价估算，具体数值看选择的车型');
    }
  }
  // 里程
  set('sumTrip', `约 ${yuan(c.highway + c.tire)}/月`);
  set('sumTripSub', `高速 ${yuan(c.highway)} + 轮胎均摊 ${yuan(c.tire)}`);
  // 保养与维护（保养 + 修车预留 + 洗车；保险按已选车型售价）
  set('sumMaint', `约 ${yuan(c.maintTotal)}/月`);
  set('sumMaintSub', `保养 ${yuan(c.maintFee)} + 修车预留 ${yuan(c.repairFee)} + 洗车 ${yuan(c.washFee)}`);
  if (!c.incIns) {
    set('sumIns', '保险未计入');
    set('sumInsSub', '勾选右侧「计入保险费预估」后显示');
  } else if (!models.length) {
    set('sumIns', '保险：选择车型后显示');
    set('sumInsSub', '按已选车型售价估算');
  } else {
    const prices = models.map(m => m.price);
    const firstTxt = c.insFirst > 0 ? `${yuan(c.insFirst)}（实际填报）` : `约 ${sumRange(prices.map(p => p * 0.0289))}（按车价估算）`;
    const renewArr = prices.map(p => p * 0.0231);
    const annualTxt = c.insRenew > 0 ? `${yuan(c.insRenew)}/年（实际填报）` : `约 ${sumRange(renewArr)}/年（按车价估算）`;
    const monthlyTxt = c.insRenew > 0 ? `约 ${yuan(c.insRenew * 4 / 60)}/月（实际续保均摊）` : `约 ${sumRange(renewArr.map(v => v * 4 / 60))}/月`;
    if (c.insMode === 'monthly') set('sumIns', `保险：首年 ${firstTxt}（提车时交），续保平摊 ${monthlyTxt}`);
    else set('sumIns', `保险：首年 ${firstTxt}（提车时交），之后每年续保 ${annualTxt}`);
    const hasActual = c.insFirst > 0 || c.insRenew > 0;
    set('sumInsSub', hasActual
      ? '已用你填写的实际保费替代估算（未填的那一项仍按车价估算）'
      : `按已选车型售价估算，具体数值看选择的车型和售价（${c.insMode === 'monthly' ? '续保费用均摊到每月' : '第 13、25、37、49…月各交一次'}）`);
  }
  // 一次性费用与残值
  if (!models.length) {
    set('sumUpfront', '选择车型后显示');
    set('sumUpfrontSub', '购置税按已选车型车价计算');
    set('sumResale', '选择车型后显示');
    set('sumResaleSub', '残值按已选车型车价 × 残值率估算');
  } else {
    set('sumResale', `约 ${sumRange(models.map(m => m.price * (m.res_default ?? state.resRate) / 100))}`);
    set('sumResaleSub', '按已选车型售价 × 残值率估算，具体数值看选择的车型和售价');
    const charger = c.chargerFee || 0;
    if (c.incTax || charger > 0) {
      const upfront = models.map(m => {
        const T = m.price / 1.13 * 0.10;
        const tax = c.incTax ? T - Math.min(T / 2, 15000) + c.plateFee : 0;
        return tax + charger;
      });
      set('sumUpfront', `约 ${sumRange(upfront)}`);
      const parts = [];
      if (c.incTax) parts.push(`购置税+上牌（含上牌 ${yuan(c.plateFee)}）`);
      else parts.push('购置税与上牌未计入');
      if (charger > 0) parts.push(`家充桩安装 ${yuan(charger)}`);
      set('sumUpfrontSub', `${parts.join(' + ')}；按已选车型售价估算，具体数值看选择的车型和售价`);
    } else {
      set('sumUpfront', '未计入购置税、上牌与家充桩');
      set('sumUpfrontSub', '勾选右侧「计入购置税与上牌」或填写家充桩安装费后显示');
    }
  }
}
function renderGate(s, c) {
  const el = document.getElementById('gateOut');
  if (!el) return;
  const surplus = Number(document.getElementById('surplus').value) || 0;
  const marginPct = Math.min(50, Math.max(0, Number(document.getElementById('margin').value) || 0));
  const margin = marginPct / 100;
  // 建议上限 = 月稳定结余 × (1 − 余量)：可承受的每月总支出（月供 + 养车）上限
  const cap = surplus * (1 - margin);
  const capEl = document.getElementById('gateCap');
  if (capEl) capEl.textContent = `${yuan(cap)}/月`;
  if (!s.length) {
    el.innerHTML = `<span class="muted">先在「2. 选车型」勾选车型，这里会按建议上限 ${yuan(cap)}/月（月稳定结余 ${yuan(surplus)} × (1 − ${Math.round(marginPct)}% 余量)）显示各车型月供 + 养车能否承受。</span>`;
    return;
  }
  const items = s.map(x => {
    const sc = x.scheme, mf = monthlyFixedOf(x.model, c);
    const peak = Math.max(...sc.phases.map(p => p.m));
    const required = mf + peak;
    let status = '超出', cls = 'gate-over';
    if (required <= cap) { status = '可承受'; cls = 'gate-ok'; }
    else if (required <= surplus) { status = '偏紧'; cls = 'gate-tight'; }
    const diff = required <= cap ? `余 ${yuan(cap - required)}` : `超 ${yuan(required - cap)}`;
    const tail = sc.tail ? `；第 ${sc.term} 月另有尾款 ${yuan(sc.tail)}，需提前预留` : '';
    return `<li><span class="${cls}">${status}</span> ${x.model.brand} ${x.model.model}（${sc.name}）：月供峰值 ${yuan(peak)} + 月均养车 ${yuan(mf)} = 每月最低需要 ${yuan(required)}；对比建议上限 ${yuan(cap)}/月（${diff}）${tail}</li>`;
  }).join('');
  const budgetPart = state.view === 'monthly' ? ` → 月供上限<b>${yuan(state.budget)}</b>` : '';
  el.innerHTML = `<div>月稳定结余 <b>${yuan(surplus)}</b> → 余量 <b>${Math.round(marginPct)}%</b> → 建议上限 <b>${yuan(cap)}/月</b>（每月总支出＝月供＋养车，不超过它算「可承受」）${budgetPart}：</div><ul>${items}</ul>`;
}
function renderSelfCheck() {
  const el = document.getElementById('selfCheckMsg');
  if (!el) return;
  const v = id => (document.getElementById(id) || {}).value || '';
  const charge = v('chargeCond'), seats = v('seats'), trip = v('trip'), city = v('cityLimit');
  const elec = Number(document.getElementById('elec').value) || 0;
  const lines = [];
  if (charge === 'none') lines.push('<b>无固定车位</b>：纯电补能便利性取决于家/公司附近的公共充电条件，建议把电价按公共桩 1.3 元/度估算，不要按家充电价算；无便利充电条件时，纯电要谨慎。');
  else if (charge === 'nocharge') lines.push('<b>有固定车位但不能装家充</b>：纯电需依赖公共充电，建议把电价按公共桩 1.3 元/度估算，并留意周边充电是否方便。');
  else if (charge === 'home') lines.push('<b>有固定车位且能装家充</b>：可在「充电」卡片选择家充电价预设（谷电 0.35 元/度、平峰 0.6 元/度），电费会更低。');
  if (charge !== 'home' && elec > 0 && elec < 0.8) lines.push('当前电价低于 0.8 元/度，更像家充电价；若没有家充，建议改为公共桩预设 1.3 元/度。');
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
  if (!lines.length) lines.push('当前条件未触发明显硬约束提示；继续按预算与成本对比选择，限牌/限行以当地最新政策为准。');
  el.innerHTML = lines.join('<br>');
}
function renderChart() {
  const s = series(), isMonthly = state.view === 'monthly', isNet = state.view === 'net';
  const arrs = s.map(x => isMonthly ? x.cf.slice() : isNet ? x.net.slice() : x.cum.slice());
  const c = cfg();
  renderFixedSums(c);
  renderGate(s, c);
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

  const showBudgetOn = document.getElementById('showBudget').checked && state.budget > 0;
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
  const budgetShown = showBudgetOn;
  const logMaxVal = Math.max(...arrs.flat(), budgetShown ? state.budget : 0, LOG_MIN);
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
    a.forEach((v, m) => {
      const hollow = m > term;
      g += `<circle cx="${X(m).toFixed(1)}" cy="${Y(v).toFixed(1)}" r="2" style="fill:${hollow ? 'var(--cfc-card)' : color};stroke:${hollow ? color : 'var(--cfc-card)'}" stroke-width="${hollow ? 1.2 : 1.1}"/>`;
    });
  });
  // 参考线与标签胶囊画在曲线之后（避免被曲线/渐变填充压住）；左右避让用实测文字宽
  if (document.getElementById('showBudget').checked && state.budget > 0) {
    const y = Y(state.budget), label = `${isMonthly ? '月供上限' : '全款预期支出'} ${yuan(state.budget)}`;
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
    arrs.forEach((a, i) => {
      g += `<circle cx="${px.toFixed(1)}" cy="${Y(a[pm]).toFixed(1)}" r="3.8" style="fill:${s[i].color};stroke:var(--cfc-card)" stroke-width="1.6"/>`;
    });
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
      ${x.model.brand} ${x.model.model}（${x.scheme.name}）· ${isNet ? '5 年回血成本（净支出）' : '5 年'} ${yuan(total)}
      ${document.getElementById('showBudget').checked ? ` · ${isMonthly ? '超上限' : '超全款预算'} ${over} 月` : ''}</span>`;
  }).join('');
  const styleNote = isNet
    ? '回血成本 = 假设在本月卖车，卖车回血后自己最终承担的养车成本（净支出，不是卖车能拿回的钱）= 截至该月已花出的钱 + 剩余未还月供与尾款 − 该月卖车残值估算（假设卖车时结清剩余月供，不考虑提前还款减免利息；数值越高表示到这个月为止为这台车净掏的钱越多）；残值按 0 月裸车价 → 60 月「裸车价 × 残值率」匀速折旧，60 月后按同斜率继续（最低 0）；残值率优先取车型残值数据（res_default），缺失时才用上方「兜底残值率 %」。'
    : (state.view === 'cumulative' ? '持有成本 = 一直用车的实际累计支出，不扣残值（第 60 月与表 1「5 年总支出」一致）。' : '') +
      '实线＝贷款期内（含月供）｜虚线＋空心点＝已还完车贷（不含月供，衔接处同样平滑）。';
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
  const limitOn = document.getElementById('showBudget').checked && state.budget > 0;
  const limitLabel = isMonthly ? '月供上限' : '全款预期支出';
  const tipHtml = m => {
    const rows = s.map((x, i) => ({ v: arrs[i][m], html: `<span style="color:${x.color}">●</span> ${x.model.brand} ${x.model.model}：${yuan(arrs[i][m])}` }));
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
      arrs.forEach(a => { // 标尺线上的圆点
        const cy = Y(a[m]);
        if (overlap(x1, x2, X(m) - 4, X(m) + 4) && overlap(y1, y2, cy - 4, cy + 4)) sc += 12;
      });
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
  renderTables();
}
function buildTable(elId, rows, defs, bestKeys) {
  // 未选车型时显示空状态提示，不渲染零列表格（否则表格会被压成首列宽度、分组标题溢出）
  if (!rows.length) {
    document.getElementById(elId).innerHTML = '<div class="muted tbl-empty">未选择车型，请先在上方「选车型」中勾选 1–10 款。</div>';
    return;
  }
  const bests = {};
  (bestKeys || []).forEach(k => bests[k] = Math.min(...rows.map(r => r[k]).filter(v => typeof v === 'number')));
  // 等宽列：第一列（参数项）固定宽，其余列用 colgroup 平分剩余宽度；表格最小宽度不足时由 .tblwrap 横向滚动（--cols 与 CSS 的 --cfc-colmin 共同决定）
  let html = `<table style="--cols:${rows.length}"><colgroup><col class="collabel">${rows.map(() => '<col>').join('')}</colgroup><thead><tr><th>参数项</th>` +
    rows.map(r => `<th><span class="dot" style="background:${r.color}"></span>${r.model.brand} ${r.model.model}</th>`).join('') +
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
  document.getElementById(elId).innerHTML = html;
}
function renderTables() {
  const s = series(), c = cfg();
  const rows = s.map(x => {
    const energy = energyOf(x.model, c);
    const monthlyFixed = monthlyFixedOf(x.model, c);
    const sc = x.scheme;
    const total = x.cum[BASE_MONTHS], net = total - x.res;
    return {
      model: x.model, scheme: sc, color: x.color,
      price: x.model.price, listPrice: x.model.list_price, cltc: x.model.cltc ? x.model.cltc : '未核实', cltcSource: x.model.cltc_source || '', rangeKm: x.model.range_km,
      battery: x.model.battery || '未核实', specUrl: x.model.spec_url || '',
      chargerBenefit: x.model.charger_benefit || (x.model.benefits && x.model.benefits.includes('充电桩') ? '见「限时权益内容」' : '未核实'),
      chargerSource: x.model.charger_source || '',
      down: sc.down, term: sc.term, monthly: monthlyLoan(sc, 1), interest: sc.interest, tail: sc.tail,
      upfront: x.cf[0], energy, monthlyFixed, total, res: x.res, resRate: x.resRate, net,
      avgCash: total / BASE_MONTHS, avgNet: net / BASE_MONTHS,
      over: (x.cf[0] + x.cf[1] > state.monthlyBudget ? 1 : 0) + x.cf.slice(2, BASE_MONTHS + 1).filter(v => v > state.monthlyBudget).length,
      src: sc.source, collected: sc.collected_at, until: sc.valid_until,
      status: sc.verify_status === 'official' ? '官方' : '媒体转述', note: sc.note
    };
  });
  const y = v => yuan(v);
  const m = r => r.model;
  const v = (obj, k) => obj[k] ? obj[k] : '未核实';
  buildTable('financeTable', rows, [
    ['__group__', '一、官方方案参数'],
    ['选中官方方案', r => r.scheme.name, null],
    ['首付', r => y(r.down), 'down'],
    ['贷款期数', r => r.term + ' 期', null],
    ['月供（首期）', r => y(r.monthly), 'monthly'],
    ['总利息', r => r.interest == null ? '未公布' : y(r.interest), 'interest'],
    ['尾款', r => r.tail ? y(r.tail) : '—', null],
    ['__group__', '二、政策与权益（官网金融 / 权益页）'],
    ['金融活动有效期', r => v(m(r), 'policy_period'), null],
    ['下订 / 提车截止日', r => v(m(r), 'policy_deadline'), null],
    ['官方首付比例或门槛', r => v(m(r), 'down_rule'), null],
    ['可选贷款期限', r => v(m(r), 'terms'), null],
    ['限时权益内容', r => v(m(r), 'benefits'), null],
    ['权益互斥规则', r => v(m(r), 'exclusive'), null],
    ['合作金融机构', r => v(m(r), 'banks'), null, true],
    ['贴息政策适用说明', r => v(m(r), 'subsidy'), null, true],
    ['家充桩权益（官方）', r => r.chargerBenefit + (r.chargerSource ? `<br><span class="muted">${linkHtml(r.chargerSource)}</span>` : ''), null, true],
    ['__group__', '三、用车成本与限额对照'],
    ['提车一次性（首付+税+上牌+首险+家充桩）', r => y(r.upfront), 'upfront'],
    ['月均能源费', r => nonEV(r.model) ? `未核实（${r.model.powertrain}含油费，未计入）` : (!energyCounted(r.model, c) ? '未核实（电耗未公布，未计入）' : y(r.energy) + (c.energyActual > 0 ? '（实际填报）' : '')), 'energy'],
    ['月均固定开销（停车+能源+保养/修车/洗车+高速+轮胎+续保；按均摊到月）', r => energyCounted(r.model, c) ? y(r.monthlyFixed) : y(r.monthlyFixed) + '（不含能源费）', 'monthlyFixed'],
    ['5 年总支出（实际花出的钱）', r => y(r.total), 'total'],
    ['残值率 / 5 年后残值估算', r => `${r.resRate}% · ${y(r.res)}`, null],
    ['5 年净成本（总支出 − 残值）', r => y(r.net), 'net'],
    ['5 年月均现金支出（5 年总支出 ÷ 60）', r => y(r.avgCash), 'avgCash'],
    ['5 年全成本月均（5 年净成本 ÷ 60）', r => y(r.avgNet), 'avgNet'],
    ['超出月供上限的月数', r => r.over + ' 个月', null],
    ['方案来源与核验', r => `${r.note}｜${linkify(r.src)} · ${r.status} · ${r.collected}`, null, true]
  ], ['down', 'monthly', 'interest', 'upfront', 'total', 'net', 'avgCash', 'avgNet']);
  buildTable('basicTable', rows, [
    ['销售渠道', r => '直销', null],
    ['级别', r => v(m(r), 'level'), null],
    ['车身结构 / 座位数', r => v(m(r), 'body'), null],
    ['长×宽×高 mm', r => v(m(r), 'size'), null],
    ['轴距 mm', r => m(r).wheelbase || '未核实', null],
    ['整备质量 kg', r => m(r).curb || '未核实', null],
    ['后备厢容积 L', r => v(m(r), 'trunk'), null],
    ['官方指导价', r => r.listPrice ? y(r.listPrice) : '—', 'listPrice'],
    ['权益后裸车价', r => y(r.price), 'price'],
    ['上市时间', r => v(m(r), 'launch'), null],
    ['CLTC 纯电续航 km', r => r.rangeKm || '—', null],
    ['CLTC 电耗 kWh/100km', r => r.cltc + (r.cltcSource ? `<br><span class="muted">来源：${linkify(r.cltcSource)}</span>` : ''), 'cltc'],
    ['电池能量 kWh', r => m(r).battery_kwh || '未核实', null],
    ['电池类型与电芯品牌', r => r.battery, null],
    ['高压平台 V', r => v(m(r), 'platform'), null],
    ['补能 / 快充', r => v(m(r), 'charge'), null],
    ['驱动形式 / 电机功率', r => v(m(r), 'drive'), null],
    ['0–100km/h 加速', r => v(m(r), 'accel'), null],
    ['最高车速', r => v(m(r), 'top_speed'), null],
    ['整车与三电质保', r => v(m(r), 'warranty'), null],
    ['辅助驾驶系统与芯片算力', r => v(m(r), 'adas'), null],
    ['座舱芯片与中控屏', r => v(m(r), 'cockpit'), null],
    ['参数来源与核验', r => `${linkify(r.specUrl)} · ${r.status} · ${r.collected}`, null, true]
  ], ['price', 'cltc']);
}
function setView(v) {
  // 固定默认：月供上限5000、全款预期支出 250000；月供视图独占月供预算，持有成本与回血成本共用全款预算
  if (state.view === 'monthly') state.monthlyBudget = state.budget;
  else state.totalBudget = state.budget;
  state.view = v;
  document.querySelectorAll('[data-view]').forEach(x => x.classList.toggle('on', x.dataset.view === v));
  const isCum = v !== 'monthly';
  document.getElementById('budgetLabel').textContent = isCum ? '全款预期支出 ¥' : '月供上限¥';
  state.budget = isCum ? state.totalBudget : state.monthlyBudget;
  document.getElementById('budget').value = state.budget;
  renderChart();
}
function renderAll() { renderFilters(); renderPicks(); renderChart(); saveCfg(); }

document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => setView(b.dataset.view));
// 纵轴刻度：线性 / 纵轴分段（仅每月成本）/ 对数（全部视图）
document.querySelectorAll('[data-scale]').forEach(b => b.onclick = () => {
  state.scale = b.dataset.scale;
  document.querySelectorAll('[data-scale]').forEach(x => x.classList.toggle('on', x.dataset.scale === state.scale));
  renderChart();
});
// 保险缴费方式：按年实缴 / 平摊到每月（写入 cfc-insMode，可持久化）
document.querySelectorAll('[data-insmode]').forEach(b => {
  b.classList.toggle('on', b.dataset.insmode === state.insMode);
  b.onclick = () => {
    state.insMode = b.dataset.insmode;
    try { localStorage.setItem('cfc-insMode', state.insMode); } catch (e) {}
    document.querySelectorAll('[data-insmode]').forEach(x => x.classList.toggle('on', x.dataset.insmode === state.insMode));
    renderChart();
  };
});
document.getElementById('budget').oninput = e => { state.budget = Number(e.target.value) || 0; if (state.view === 'monthly') state.monthlyBudget = state.budget; else state.totalBudget = state.budget; renderChart(); };
document.getElementById('showBudget').onchange = renderChart;
document.getElementById('clearSelected').onclick = () => { state.selected = []; state.pinMonth = null; state._beforeSeats = null; renderAll(); };
document.getElementById('defaultSelected').onclick = () => {
  state.selected = defaultIds();
  state.battery = {};
  DATA.models.forEach(m => { DEFAULT_SCHEME[m.id] = pickDefaultScheme(viewOf(m)).id; });
  state.selected.forEach(id => state.scheme[id] = DEFAULT_SCHEME[id]);
  state.pinMonth = null;
  state._beforeSeats = null;
  state.brandFilter = '全部';
  state.priceFilter = '全部';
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
  el.oninput = el.onchange = () => { renderChart(); saveCfg(); syncPreset(k); if (k === 'seats') renderFilters(); };
});
// 续航达成率由「用车地区 × 出行习惯」自动决定（见 RANGE_RATES），area / habit 通过 CFG_KEYS 的 input/change 触发重算
// 放大图表：像图片一样在浮层中查看当前图表（静态克隆，不改变原图交互）
const zoomBtn = document.getElementById('zoomChart');
let zoomModal = null;
const closeZoom = () => { if (zoomModal) zoomModal.hidden = true; };
if (zoomBtn) zoomBtn.onclick = e => {
  e.stopPropagation();
  if (!zoomModal) {
    zoomModal = document.createElement('div');
    zoomModal.className = 'zoommodal';
    zoomModal.hidden = true;
    zoomModal.innerHTML = '<div class="zoompanel" role="dialog" aria-modal="true" aria-label="放大图表"><div class="zoomhead"><div class="legend" id="zoomLegend"></div><button type="button" class="zoomclose" aria-label="关闭">×</button></div><div class="zoomchart" id="zoomChartBox"></div><div class="zoomnote muted" id="zoomNote"></div></div>';
    document.querySelector('.cfc-page').appendChild(zoomModal);
    zoomModal.addEventListener('click', ev => {
      ev.stopPropagation();
      if (ev.target === zoomModal) closeZoom();
    });
    zoomModal.querySelector('.zoomclose').onclick = closeZoom;
  }
  document.getElementById('zoomLegend').innerHTML = document.getElementById('legend').innerHTML;
  document.getElementById('zoomNote').textContent = document.getElementById('chartNote').textContent;
  const clone = document.getElementById('chart').cloneNode(true);
  clone.removeAttribute('id');
  clone.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
  // 克隆图是静态「图片」：去掉固定标尺线与「第N月」标签（浮窗读数不随克隆，留着标尺反而没有对应数字）
  clone.querySelectorAll('.pinline,.pinbg,.pintext,.cross').forEach(el => el.remove());
  clone.querySelectorAll('circle').forEach(c => { if (c.getAttribute('r') === '3.8') c.remove(); });
  clone.setAttribute('aria-hidden', 'true');
  const box = document.getElementById('zoomChartBox');
  box.innerHTML = '';
  box.appendChild(clone);
  zoomModal.hidden = false;
};
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeZoom(); });
// 点击图表外侧（鼠标与触屏通用）：关闭悬浮窗与已固定的标尺
document.addEventListener('click', e => {
  // 放大图表浮层内的点击（关闭按钮、滚动条、图例等）不当作「点击图表外侧」，不清固定标尺
  if (e.target instanceof Element && e.target.closest('.zoommodal')) return;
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
  const update = () => {
    ticking = false;
    // 区块顶边进入吸顶导航下方约 36px 即视为当前区块；滚过最后一个导航区块（数据与口径说明 / 附录）后取消高亮
    const offset = nav.getBoundingClientRect().height + 36;
    let cur = null;
    for (const s of secs) if (s.getBoundingClientRect().top <= offset) cur = s;
    if (cur && cur.getBoundingClientRect().bottom <= offset) cur = null;
    if (!cur && window.scrollY < 80) cur = secs[0];
    setActive(cur ? cur.id : null);
  };
  const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  links.forEach(a => a.addEventListener('click', e => {
    const target = document.getElementById(a.dataset.nav);
    if (!target) return;
    e.preventDefault();
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    if (history.replaceState) history.replaceState(null, '', '#' + a.dataset.nav);
    setActive(a.dataset.nav);
  }));
  update();
})();
const qView = new URLSearchParams(location.search).get('view');
// 上次保存了「6 人以上」时，候选只显示 6/7 座；初始选中同步为 6/7 座车型，避免默认 5 款全被筛掉
(function initSeatsSelection() {
  const se = document.getElementById('seats');
  if (se && se.value === '6') {
    const compat = DATA.models.filter(seatOkModel).map(m => m.id);
    if (compat.length) state.selected = compat.slice(0, 10);
  }
})();
renderAll();
if (qView === 'cumulative' || qView === 'monthly' || qView === 'net') setView(qView);
})();
