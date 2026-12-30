/* car-finance 纯计算核心（页面、小红书小工具、Node 单测共用；将来迁移其它平台时直接复用）
 *
 * 迁移契约：
 *   - 只做「数据目录 + 显式输入（profile / selection / prefs）→ 结构化结果（数字 + 枚举 + 纯数据）」；
 *   - 不读写页面 DOM、不读写存储、不发请求、不读时钟、不用随机数、不用 locale / Intl、不产出 HTML；
 *   - 时钟、随机 id、base64 编解码、URL、存储、下载等环境能力由 app / 平台适配层注入；
 *   - UMD：浏览器挂 window.CarFinanceCore，Node require() 拿到同一对象，小程序可 require。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CarFinanceCore = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var Core = {};

  // ============================== 常量 ==============================
  var COLORS = ['#2563eb', '#f59e0b', '#10b981', '#8b5cf6', '#ec4899', '#06b6d4', '#f97316', '#6366f1', '#14b8a6', '#e11d48'];
  var BASE_MONTHS = 60;
  var DEFAULT_HORIZON = 72;
  var CFG_KEYS = ['parkHome', 'parkWork', 'parkTemp', 'km', 'area', 'province', 'habit', 'elec', 'highway', 'maintFee', 'repairFee', 'washFee', 'plateFee', 'chargerFee', 'incTax', 'incIns', 'surplus', 'margin', 'chargeCond', 'seats', 'trip', 'cityLimit', 'energyActual', 'insFirst', 'insRenew'];
  var STALE_KEYS = ['region', 'rangeRate', 'maintTotal', 'parkFixed', 'tireLife', 'batterySwap', 'wash', 'maintenance', 'repair', 'repairOn', 'misc', 'maint', 'tire', 'wide'];
  var RANGE_TIERS = {
    warm: { city: 80, highway: 65 },
    mild: { city: 75, highway: 60 },
    cold: { city: 70, highway: 55 },
    severe: { city: 65, highway: 50 }
  };
  var PROVINCES = [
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
  var DEFAULT_AREA = 'huadong';
  var DEFAULT_PROVINCE = 'shanghai';
  var TIRE_SET_YUAN = 4 * 800, TIRE_LIFE_KM = 40000, TIRE_LIFE_MONTHS = 60;
  var PRICE_TIERS = [[10, 15], [15, 20], [20, 25], [25, 35], [35, 999]];
  var PRICE_RANGES = [
    { key: '全部', ok: function () { return true; } },
    { key: '10 万以内', ok: function (p) { return p <= 100000; } },
    { key: '10–20 万', ok: function (p) { return p > 100000 && p <= 200000; } },
    { key: '20–30 万', ok: function (p) { return p > 200000 && p < 300000; } },
    { key: '30 万及以上', ok: function (p) { return p >= 300000; } }
  ];
  var DEFAULT_MONTHLY_BUDGET = 5000, DEFAULT_TOTAL_BUDGET = 250000, DEFAULT_RES_RATE = 35;
  var LS_SELECTION = 'cfc-selection', LS_MANUAL = 'cfc-manualSchemes', LS_VIEW = 'cfc-view';
  var MANUAL_PREFIX = 'manual:';

  // profile 默认值：与页面模板 <input>/<select> 的初始值一致（数值/下拉存字符串，与原 DOM 快照格式一致；开关存布尔）
  var PROFILE_DEFAULTS = {
    parkHome: '400', parkWork: '450', parkTemp: '50', km: '1250', area: 'huadong', province: 'shanghai', habit: 'city',
    elec: '1.3', highway: '150', maintFee: '50', repairFee: '0', washFee: '100', plateFee: '300', chargerFee: '0',
    incTax: true, incIns: true, surplus: '6000', margin: '15', chargeCond: 'nocharge', seats: '1', trip: 'city',
    cityLimit: 'none', energyActual: '', insFirst: '', insRenew: ''
  };

  var EXPORT_NOTES = [
    '价格为官方权益后裸车价与官方指导价的公开数据；实际价格、权益与金融方案以品牌官网为准。',
    '提车一次性 / 5 年总支出 / 5 年净成本 / 月均等为用户设定下的估算结果（购置税按 2026–2027 年新能源汽车减半口径、保险与能源费等为页面公式估算），不构成购车或贷款建议。',
    'kind 为 manual 的方案是用户在本机浏览器手动填写的方案，非官方公布数据。',
    '复核方式：打开 data.reproduce_url 会按同一组选择、方案与输入重新计算；数据 API 见 data.api_url；AI 使用说明见 data.llms_txt_url。'
  ];

  // 语义枚举 → 文案 / 样式类（导出协议与页面共用同一套标签，避免两处漂移）
  var AFFORD_LABELS = {
    ok: { label: '可承受', cls: 'gate-ok' },
    tight: { label: '偏紧', cls: 'gate-tight' },
    over: { label: '超预算', cls: 'gate-over' }
  };
  var VIEW_LABELS = { monthly: '每月成本', cumulative: '持有成本', net: '回血成本' };
  var COMPLIANCE_STATUS = {
    met: { label: '符合', mark: '✓' },
    not_met: { label: '不符合', mark: '✕' },
    unverified: { label: '未核实', mark: '?' }
  };

  // ============================== 基础工具 ==============================
  function isPlainObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function num(v) { return Number(v) || 0; }
  function get(obj, key, fallback) { return obj && obj[key] != null ? obj[key] : fallback; }
  function provinceOf(id) {
    for (var i = 0; i < PROVINCES.length; i++) if (PROVINCES[i].id === id) return PROVINCES[i];
    return undefined;
  }
  // 续航达成率由「省份 × 出行习惯」决定（RANGE_TIERS：城区 / 高速两档）
  function rangeRateFor(provinceId, habit) {
    var p = provinceOf(provinceId) || provinceOf(DEFAULT_PROVINCE);
    var t = RANGE_TIERS[p.tier] || RANGE_TIERS.mild;
    return habit === 'highway' ? t.highway : t.city;
  }
  // 轮胎成本随月里程自动估算：4 条 × 800 元，换胎周期按 4 万公里与 5 年（60 个月）先到者
  function tireMonthly(km) {
    var k = Math.max(0, km);
    var months = k > 0 ? Math.min(TIRE_LIFE_MONTHS, TIRE_LIFE_KM / k) : TIRE_LIFE_MONTHS;
    return TIRE_SET_YUAN / months;
  }
  function parseIntStrict(v, min, max) {
    if (v === '' || v == null) return null;
    var n = Number(v);
    if (!Number.isInteger(n) || n < min || n > max) return null;
    return n;
  }
  function nonEV(m) { return !!m.powertrain && m.powertrain !== '纯电'; }
  function seatOkModel(m) { return m.seats != null ? m.seats >= 6 : /[67]座|六座|七座/.test(String(m.body || '')); }
  // 月均能源费：非纯电不计；填了「实际月电费」后所有纯电车型改按实际值
  function energyOf(m, c) {
    return nonEV(m) ? 0 : (c.energyActual > 0 ? c.energyActual : (m.cltc_kwh_100km ? c.km * (m.cltc_kwh_100km / 100) / (c.rangeRate / 100) * 1.1 * c.elec : 0));
  }
  function energyCounted(m, c) { return !nonEV(m) && (c.energyActual > 0 || !!m.cltc_kwh_100km); }
  function pickSeriesOf(m) {
    var s = String(m.series || '').trim(), b = String(m.brand || '').trim();
    if (!s) return b;
    return s.startsWith(b) ? s : b + ' ' + s;
  }
  function pickTrimOf(m) {
    if (typeof m.trim === 'string' && m.trim) return m.trim;
    var s = String(m.series || '').trim(), mdl = String(m.model || '').trim();
    if (!s || !mdl) return mdl;
    var t = '';
    if (mdl.startsWith(s)) t = mdl.slice(s.length);
    else { var i = mdl.indexOf(s); if (i >= 0) t = mdl.slice(i + s.length); }
    t = t.replace(/^\s*(?:\+|＋|·|-|—)\s*/, '').trim();
    return t || mdl;
  }
  function fullModelName(m) { return (pickSeriesOf(m) + ' ' + pickTrimOf(m)).replace(/\s+/g, ' ').trim(); }
  function compactModelName(m) { return ((m.series || m.brand || '') + ' ' + pickTrimOf(m)).replace(/\s+/g, ' ').trim(); }

  // ============================== 确定性格式化（不依赖 Intl / toLocaleString） ==============================
  // 与原 Math.round(n).toLocaleString('zh-CN') 输出一致：整数、四舍五入、千分位逗号
  function fmt(n) {
    var x = Math.round(Number(n));
    if (x !== x) return 'NaN';
    if (!isFinite(x)) return x > 0 ? '∞' : '-∞';
    var neg = x < 0;
    if (neg) x = -x;
    var s = String(x).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '-' : '') + s;
  }
  function yuan(n) { return '¥' + fmt(n); }
  // 存储层结构化字段 → 展示文本；缺失（null）统一显示「未核实」
  function fmtSizeMm(s) { return (s && s.length != null && s.width != null && s.height != null) ? (s.length + '×' + s.width + '×' + s.height) : '未核实'; }
  function fmtCurbKg(v) { return v == null ? '未核实' : (typeof v === 'object' ? (v.min + '–' + v.max) : v); }
  function sumRange(vals) {
    if (!vals.length) return '—';
    var lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    return Math.abs(hi - lo) < 0.5 ? yuan(lo) : (yuan(lo) + '–' + yuan(hi));
  }
  // 分段月供文本：如「第 1–36 期 ¥3,397；第 37–60 期 ¥3,820」
  function phaseTxtOf(sc) {
    return ((sc && sc.phases) || []).map(function (ph) {
      return ph.from === ph.to ? ('第 ' + ph.from + ' 期 ' + yuan(ph.m)) : ('第 ' + ph.from + '–' + ph.to + ' 期 ' + yuan(ph.m));
    }).join('；');
  }

  // ============================== profile（用户输入，单一事实源） ==============================
  function normalizeProfile(raw) {
    var out = {};
    CFG_KEYS.forEach(function (k) { out[k] = PROFILE_DEFAULTS[k]; });
    if (!isPlainObj(raw)) return out;
    CFG_KEYS.forEach(function (k) {
      if (!(k in raw)) return;
      var def = PROFILE_DEFAULTS[k];
      if (typeof def === 'boolean') out[k] = !!raw[k];
      else out[k] = String(raw[k] == null ? '' : raw[k]).slice(0, 32);
    });
    return out;
  }
  // profile → 精算用 costInputs（等价原页面 cfg()：只做类型换算与派生值计算，不读页面）
  function costInputs(profile, insMode) {
    var p = normalizeProfile(profile);
    var km = num(p.km);
    return {
      parkHome: num(p.parkHome), parkWork: num(p.parkWork), parkTemp: num(p.parkTemp),
      km: km, elec: num(p.elec), highway: num(p.highway),
      maintFee: num(p.maintFee), repairFee: num(p.repairFee), washFee: num(p.washFee),
      maintTotal: num(p.maintFee) + num(p.repairFee) + num(p.washFee),
      tire: tireMonthly(km), rangeRate: rangeRateFor(p.province, p.habit),
      plateFee: num(p.plateFee), chargerFee: num(p.chargerFee),
      insMode: insMode,
      energyActual: num(p.energyActual), insFirst: num(p.insFirst), insRenew: num(p.insRenew),
      incTax: !!p.incTax, incIns: !!p.incIns
    };
  }
  // profile → 本机存储 / 深链 / 导出用的原始快照（键顺序与 CFG_KEYS 一致；数值为字符串，开关为布尔）
  function snapshotProfile(profile) {
    var p = normalizeProfile(profile);
    var out = {};
    CFG_KEYS.forEach(function (k) { out[k] = p[k]; });
    return out;
  }

  // ============================== 预算 / 承受力 ==============================
  function budgetState(profile) {
    var p = normalizeProfile(profile);
    var surplus = Math.max(0, num(p.surplus));
    var marginPct = Math.min(50, Math.max(0, num(p.margin)));
    var cap = surplus * (1 - marginPct / 100);
    return { surplus: surplus, marginPct: marginPct, cap: cap };
  }
  // 每月最低需要对比建议上限 / 月稳定结余：返回语义状态枚举与差额（文案由 labels / UI 生成）
  function afford(required, bs) {
    var status = 'over';
    if (required <= bs.cap) status = 'ok';
    else if (required <= bs.surplus) status = 'tight';
    return { status: status, required: required, cap: bs.cap, surplus: bs.surplus, gap: required <= bs.cap ? (bs.cap - required) : (required - bs.cap) };
  }

  // ============================== 方案与金融精算 ==============================
  function schemeStats(s) {
    var phases = (s && Array.isArray(s.phases)) ? s.phases : [];
    var peak = phases.length ? Math.max.apply(null, phases.map(function (p) { return p.m; })) : 0;
    var total = (s.down || 0) + phases.reduce(function (sum, p) { return sum + p.m * (p.to - p.from + 1); }, 0) + (s.tail || 0);
    return { peak: peak, total: total };
  }
  // 双口径推荐：cheapest = 总支出最低（并列取月供峰值低）；lowPeak = 月供峰值最低（并列取总支出低）
  // 只在官方方案里选；无官方方案时依次回退非手动方案 / 全部方案；全无则 null。
  function schemeRecs(m) {
    var list = (m && m.schemes) || [];
    if (!list.length) return null;
    var official = list.filter(function (s) { return s.verify_status === 'official'; });
    var nonManual = list.filter(function (s) { return s.verify_status !== 'manual'; });
    var pool = official.length ? official : (nonManual.length ? nonManual : list);
    var cheapest = pool.slice().sort(function (a, b) { return schemeStats(a).total - schemeStats(b).total || schemeStats(a).peak - schemeStats(b).peak; })[0] || null;
    var lowPeak = pool.slice().sort(function (a, b) { return schemeStats(a).peak - schemeStats(b).peak || schemeStats(a).total - schemeStats(b).total; })[0] || null;
    return { cheapest: cheapest, lowPeak: lowPeak, pool: pool };
  }
  function monthlyLoan(scheme, m) {
    var v = 0;
    for (var i = 0; i < scheme.phases.length; i++) {
      var p = scheme.phases[i];
      if (m >= p.from && m <= p.to) v = p.m;
    }
    return v;
  }
  // 若在第 m 月卖车，需要结清的剩余月供与尾款（按剩余各期月供合计，不考虑提前还款减免利息）
  function remainingLoan(scheme, m) {
    var v = (m < scheme.term && scheme.tail) ? scheme.tail : 0;
    for (var k = m + 1; k <= scheme.term; k++) v += monthlyLoan(scheme, k);
    return v;
  }
  // 第 m 月卖车残值估算：0 月裸车价 → 60 月「裸车价 × 残值率」匀速折旧，60 月后沿用同斜率，最低为 0
  function resaleValue(price, ratePct, m) {
    var r = Math.max(0, Math.min(100, Number(ratePct) || 0)) / 100;
    return Math.max(0, price * (1 - (1 - r) * m / BASE_MONTHS));
  }
  // 购置税（2026–2027 年新能源汽车减半）：全额 T = 车价 ÷ 1.13 × 10%，应纳税额 = T − min(T/2, 15000) + 上牌费；未计入返回 0
  function taxOf(price, c) {
    var taxFull = price / 1.13 * 0.10;
    return c.incTax ? taxFull - Math.min(taxFull / 2, 15000) + c.plateFee : 0;
  }
  function batteryMonthlyOf(m) { return m.battery_monthly || 0; }
  function fixedMonthlyOf(c) {
    return c.parkHome + c.parkWork + c.parkTemp + c.highway + c.maintTotal + c.tire;
  }
  // 月均养车成本 = ② 固定开销 + ③ 浮动开销（不含月供；不含首年保险与提车一次性）
  function monthlyFixedOf(m, c) {
    var energy = energyOf(m, c);
    var insMonthly = c.incIns ? (c.insRenew > 0 ? c.insRenew * 4 / 60 : m.price * 0.0231 * 4 / 60) : 0;
    return fixedMonthlyOf(c) + energy + insMonthly + batteryMonthlyOf(m);
  }
  // 每月成本「三件事」单一口径：① 车本身月供 peak；② 固定开销 fixed；③ 浮动开销 variable = 能源费 + 续保月均 + 电池租用
  function costParts(m, sc, c) {
    var peak = sc && sc.phases && sc.phases.length ? Math.max.apply(null, sc.phases.map(function (p) { return p.m; })) : 0;
    var fixed = fixedMonthlyOf(c);
    var energy = energyOf(m, c);
    var insMonthly = c.incIns ? (c.insRenew > 0 ? c.insRenew * 4 / 60 : m.price * 0.0231 * 4 / 60) : 0;
    var baas = batteryMonthlyOf(m);
    var variable = energy + insMonthly + baas;
    var required = peak + fixed + variable;
    var tax = taxOf(m.price, c);
    var ins1 = c.incIns ? (c.insFirst > 0 ? c.insFirst : m.price * 0.0289) : 0;
    var down = sc ? (sc.down || 0) : 0;
    var charger = c.chargerFee || 0;
    var upfront = down + tax + ins1 + charger;
    var tail = sc ? (sc.tail || 0) : 0;
    var term = sc ? sc.term : 0;
    // 能源费未计的原因（提示用）：增程/插混不计；纯电电耗未公布不计；填了实际月电费则计入
    var energyNote = nonEV(m)
      ? ((m.powertrain || '非纯电') + '车未计能源费（含油费，实际更高）')
      : (!energyCounted(m, c) ? '电耗未公布，能源费未计（实际更高）' : '');
    return { peak: peak, fixed: fixed, energy: energy, insMonthly: insMonthly, baas: baas, variable: variable, required: required, down: down, tax: tax, ins1: ins1, charger: charger, upfront: upfront, tail: tail, term: term, energyNote: energyNote };
  }
  function cashflow(model, scheme, c, horizon) {
    var H = horizon || DEFAULT_HORIZON;
    var arr = new Array(H + 1).fill(0);
    var tax = taxOf(model.price, c);
    // 保险（统一估价口径）：首年车价×2.89% 提车时（第 0 月）计入；实际值>0 时改用实际值。
    // 续保：annual 模式第 13、25、37、49…月各计入一次（price×2.31%）；monthly 模式续保按 5 年 4 次均摊到 60 个月。
    var ins1 = c.incIns ? (c.insFirst > 0 ? c.insFirst : model.price * 0.0289) : 0;
    var insRenew = c.incIns ? (c.insRenew > 0 ? c.insRenew : model.price * 0.0231) : 0;
    var insMonth = c.incIns && c.insMode === 'monthly' ? insRenew * 4 / 60 : 0;
    var energy = energyOf(model, c);
    // 家充桩安装费：一次性，在提车月（第 0 月）计入
    arr[0] += scheme.down + tax + ins1 + (c.chargerFee || 0);
    for (var m = 1; m <= H; m++) {
      arr[m] += monthlyLoan(scheme, m) + c.parkHome + c.parkWork + c.parkTemp + c.highway + c.maintTotal + c.tire + energy + insMonth + batteryMonthlyOf(model);
      if (c.incIns && c.insMode === 'annual' && m >= 13 && (m - 13) % 12 === 0) arr[m] += insRenew;
    }
    if (scheme.tail) arr[scheme.term] += scheme.tail;
    return arr;
  }
  // 横轴期限：至少 60 个月；有更长方案时取「最长方案期数 + 12」
  function computeHorizon(entries) {
    var maxTerm = entries.length ? Math.max.apply(null, entries.map(function (x) { return x.scheme.term; })) : 0;
    return Math.max(BASE_MONTHS, maxTerm + 12);
  }
  // 已选车型序列（图表 / 表格 / 导出共用）：entries = [{ model: 已解析视图, scheme, color }]
  // 返回 { horizon, rows: [{ model, scheme, color, cf, cum, net, res, resRate }] }
  function computeSeries(entries, c, resRate, colors) {
    var horizon = computeHorizon(entries);
    var rows = entries.map(function (e, i) {
      var m = e.model, sc = e.scheme;
      var cf = cashflow(m, sc, c, horizon);
      var cum = [];
      var sum = 0;
      cf.forEach(function (v) { sum += v; cum.push(sum); });
      // 残值率统一用「残值率 %」；数据里有可核实来源的 res_default 才单独覆盖
      var rate = m.res_default != null ? m.res_default : resRate;
      var res = m.price * rate / 100;
      var net = cum.map(function (v, k) { return v + remainingLoan(sc, k) - resaleValue(m.price, rate, k); });
      var color = e.color || (colors ? colors[i] : undefined);
      return { model: m, scheme: sc, color: color, cf: cf, cum: cum, net: net, res: res, resRate: rate };
    });
    return { horizon: horizon, rows: rows };
  }
  // 双口径下的默认方案：「钱最少」可承受（月供峰值 + 月均养车 ≤ 建议上限）→ 选它，否则选「月供压力最小」
  function pickDefaultScheme(m, c, bs) {
    var r = schemeRecs(m);
    if (!r) return null;
    var mf = monthlyFixedOf(m, c);
    var cheapOK = r.cheapest && (schemeStats(r.cheapest).peak + mf <= bs.cap);
    return cheapOK ? r.cheapest : r.lowPeak;
  }

  // 换电车型（battery_modes）按选择生成车型视图，并追加本机手动方案（不修改原对象；battery_monthly 为公开字段）
  function resolveModel(m, batteryId, manualSchemes) {
    var base = m;
    var modes = m.battery_modes;
    if (modes && modes.length) {
      var sel = batteryId || modes[0].id;
      var b = modes.find(function (x) { return x.id === sel; }) || modes[0];
      base = Object.assign({}, m, {
        price: b.price != null ? b.price : m.price,
        list_price: b.list_price != null ? b.list_price : m.list_price,
        schemes: (b.schemes && b.schemes.length) ? b.schemes : (m.schemes || []),
        battery_selected: b,
        battery_monthly: b.monthly_fee || 0
      });
    }
    if (manualSchemes && manualSchemes.length) {
      base = Object.assign({}, base, { schemes: (base.schemes || []).concat(manualSchemes) });
    }
    return base;
  }

  // ============================== 手动方案校验 ==============================
  // 月供分段校验：整数、1..term、无空洞无重叠、从 1 连续覆盖到期数
  function checkPhases(raw, term) {
    var t = parseIntStrict(term, 1, 360);
    if (t == null) return { ok: false, error: '期数必须是 1–360 的整数' };
    if (!Array.isArray(raw) || !raw.length) return { ok: false, error: '至少需要一段月供' };
    var phases = [];
    for (var i = 0; i < raw.length; i++) {
      var p = raw[i];
      if (!p || typeof p !== 'object') return { ok: false, error: '月供分段格式不正确' };
      var from = parseIntStrict(p.from, 1, 360), to = parseIntStrict(p.to, 1, 360), m = parseIntStrict(p.m, 0, 99999999);
      if (from == null || to == null || m == null) return { ok: false, error: '分段必须是整数：起始月 / 结束月 ≥ 1，月供 ≥ 0' };
      if (from > to) return { ok: false, error: '分段 ' + from + '–' + to + '：起始月不能大于结束月' };
      if (to > t) return { ok: false, error: '分段 ' + from + '–' + to + ' 超出期数 ' + t };
      phases.push({ from: from, to: to, m: m });
    }
    phases.sort(function (a, b) { return a.from - b.from || a.to - b.to; });
    var next = 1;
    for (var j = 0; j < phases.length; j++) {
      var q = phases[j];
      if (q.from < next) return { ok: false, error: '月供分段有重叠（第 ' + q.from + ' 月）' };
      if (q.from > next) return { ok: false, error: '月供分段有空洞（第 ' + next + '–' + (q.from - 1) + ' 月未覆盖）' };
      next = q.to + 1;
    }
    if (next !== t + 1) return { ok: false, error: '月供分段未覆盖到期数（止于第 ' + (next - 1) + ' 月，期数 ' + t + '）' };
    return { ok: true, phases: phases, term: t };
  }
  // 手动方案输入 → 标准 scheme 形状（verify_status: 'manual'）；opts = { today: 'YYYY-MM-DD', newId: () => 'manual:...' }
  function buildManualScheme(raw, opts) {
    opts = opts || {};
    if (!isPlainObj(raw)) return { ok: false, error: '手动方案数据格式不正确' };
    var name = (typeof raw.name === 'string' ? raw.name.trim() : '').slice(0, 40) || '手动方案';
    var down = parseIntStrict(raw.down, 0, 999999999);
    if (down == null) return { ok: false, error: '首付必须是不小于 0 的整数（元）' };
    var term = parseIntStrict(raw.term, 1, 360);
    if (term == null) return { ok: false, error: '期数必须是 1–360 的整数' };
    var chk = checkPhases(raw.phases, term);
    if (!chk.ok) return chk;
    var tail = raw.tail === '' || raw.tail == null ? 0 : parseIntStrict(raw.tail, 0, 999999999);
    if (tail == null) return { ok: false, error: '尾款必须是不小于 0 的整数（元）' };
    var interest = null;
    if (raw.interest !== '' && raw.interest != null) {
      interest = parseIntStrict(raw.interest, 0, 999999999);
      if (interest == null) return { ok: false, error: '总利息必须是不小于 0 的整数（元）或留空' };
    }
    var id = typeof raw.id === 'string' && /^manual:[a-z0-9-]+$/.test(raw.id) ? raw.id : (opts.newId ? opts.newId() : null);
    if (!id) return { ok: false, error: '手动方案缺少标识' };
    var collected = typeof raw.collected_at === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.collected_at) ? raw.collected_at : (opts.today || '');
    return {
      ok: true,
      scheme: { id: id, name: name, down: down, term: chk.term, phases: chk.phases, tail: tail, interest: interest, note: '本机手动填写，非官方数据', source: '', collected_at: collected, valid_until: null, verify_status: 'manual', manual: true }
    };
  }
  function normalizeManualScheme(raw, opts) {
    if (!isPlainObj(raw) || typeof raw.id !== 'string' || !/^manual:[a-z0-9-]+$/.test(raw.id)) return null;
    var r = buildManualScheme(raw, opts);
    return r.ok && r.scheme.id === raw.id ? r.scheme : null;
  }

  // ============================== 数据目录（索引 + 冻结） ==============================
  // data = car-finance-data.js 的 load() 结果（含 models / policies / brands / linkTitle 等）
  function createCatalog(data) {
    var models = (data.models || []).slice();
    var index = new Map();
    models.forEach(function (m) { index.set(m.id, Object.freeze(m)); });
    var frozenModels = Object.freeze(models.map(function (m) { return index.get(m.id); }));
    var catalog = {
      schemaVersion: data.schema_version,
      snapshotDate: data.snapshot_date,
      validUntil: data.valid_until,
      salesMonth: data.sales_month,
      salesSource: data.sales_source,
      brands: data.brands || [],
      sourceSites: data.source_sites || [],
      policies: data.policies || [],
      models: frozenModels,
      linkTitle: data.linkTitle,
      rawById: function (id) { return index.get(id); }
    };
    return catalog;
  }
  // 五档销冠默认车型：按 sales 在 PRICE_TIERS 各档选销量最高车系（同车系不重复；档内最低价配置）；compare 由调用方注入
  function defaultIds(catalog, compare) {
    var cmp = compare || function (a, b) { return String(a) < String(b) ? -1 : (String(a) > String(b) ? 1 : 0); };
    var used = {};
    var out = [];
    PRICE_TIERS.forEach(function (tier) {
      var lo = tier[0] * 10000, hi = tier[1] * 10000;
      var models = catalog.models.filter(function (m) { return m.price >= lo && m.price < hi && (m.schemes || []).length; });
      var groups = new Map();
      models.forEach(function (m) {
        var key = m.brand + '|' + m.series;
        var g = groups.get(key) || { key: key, sales: 0, items: [] };
        g.sales = Math.max(g.sales, m.sales || 0);
        g.items.push(m);
        groups.set(key, g);
      });
      // 排序与 scripts/car-finance/verify.py 的 defaultIds 镜像保持一致（销量 → 档内最低价 → 键名比较兜底）
      var ranked = Array.from(groups.values()).filter(function (g) { return g.sales > 0 && !used[g.key]; })
        .sort(function (a, b) {
          return b.sales - a.sales
            || Math.min.apply(null, a.items.map(function (x) { return x.price; })) - Math.min.apply(null, b.items.map(function (x) { return x.price; }))
            || cmp(a.key, b.key);
        });
      if (!ranked.length) return;
      var pick = ranked[0];
      used[pick.key] = true;
      out.push(pick.items.sort(function (a, b) { return a.price - b.price; })[0].id);
    });
    return out;
  }

  // ============================== 国标符合聚合 ==============================
  function compliancePolicies(catalog) { return (catalog.policies || []).filter(function (p) { return p && p.compliance === true; }); }
  function complianceStatusOf(rec) {
    return rec && COMPLIANCE_STATUS[rec.status] ? rec.status : 'unverified';
  }
  function modelPolicyCompliance(catalog, m) {
    var list = compliancePolicies(catalog);
    var map = m && isPlainObj(m.policy_compliance) ? m.policy_compliance : {};
    var met = 0, notMet = 0, recorded = 0;
    var rows = list.map(function (p) {
      var rec = isPlainObj(map[p.id]) ? map[p.id] : null;
      var status = complianceStatusOf(rec);
      if (rec) recorded++;
      if (status === 'met') met++;
      else if (status === 'not_met') notMet++;
      return { policy: p, status: status, basis: rec && typeof rec.basis === 'string' ? rec.basis : '', source: rec && typeof rec.source === 'string' ? rec.source : null };
    });
    return { total: list.length, met: met, notMet: notMet, unverified: list.length - met - notMet, recorded: recorded, rows: rows };
  }
  var complianceMetaCache = new WeakMap();
  function complianceMeta(catalog) {
    if (complianceMetaCache.has(catalog)) return complianceMetaCache.get(catalog);
    var models = 0, verifiedAt = '';
    (catalog.models || []).forEach(function (m) {
      var map = m && isPlainObj(m.policy_compliance) ? m.policy_compliance : null;
      if (!map || !Object.keys(map).length) return;
      models++;
      Object.keys(map).forEach(function (k) {
        var d = map[k] && map[k].verified_at;
        if (typeof d === 'string' && d > verifiedAt) verifiedAt = d;
      });
    });
    var meta = { models: models, verifiedAt: verifiedAt };
    complianceMetaCache.set(catalog, meta);
    return meta;
  }

  // ============================== 导出（协议 v1，字段冻结） ==============================
  // opts = { catalog, header:{api_url,llms_txt_url,reproduce_url}, generatedAt, settings, entries:[{rawModel, model, scheme, seriesItem}], c, bs }
  function buildExportPayload(opts) {
    var catalog = opts.catalog, c = opts.c, bs = opts.bs, entries = opts.entries || [];
    var models = entries.map(function (e) {
      var raw = e.rawModel, m = e.model, sc = e.scheme, x = e.seriesItem || null;
      var id = m.id;
      var links = {
        spec_page: m.spec_url || null,
        finance_page: m.finance_url || null,
        scheme_source: sc && sc.source ? sc.source : null
      };
      if (!sc) {
        return {
          id: id, brand: m.brand, series: m.series, model: m.model, price: m.price, list_price: m.list_price,
          available: false, finance_note: raw && raw.finance_note ? raw.finance_note : null, scheme: null, results: null, links: links
        };
      }
      var peak = schemeStats(sc).peak;
      var kind = sc.verify_status === 'manual' ? 'manual' : sc.verify_status === 'official' ? 'official' : 'media';
      var total = x ? x.cum[BASE_MONTHS] : null;
      var net = x ? x.net[BASE_MONTHS] : null;
      var parts = costParts(m, sc, c);
      var aff = afford(parts.required, bs);
      return {
        id: id, brand: m.brand, series: m.series, model: m.model, price: m.price, list_price: m.list_price,
        available: true,
        scheme: {
          id: sc.id, name: sc.name, kind: kind, verify_status: sc.verify_status, manual: !!sc.manual,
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
          affordability: AFFORD_LABELS[aff.status].label,
          energy_monthly: parts.energy,
          residual_rate: x.resRate,
          residual_value: x.res,
          monthly_peak: peak
        } : null,
        links: links
      };
    });
    return {
      kind: 'car-finance-export', v: 1, generated_at: opts.generatedAt,
      data: {
        schema_version: catalog.schemaVersion != null ? catalog.schemaVersion : 2,
        snapshot_date: catalog.snapshotDate || null,
        valid_until: catalog.validUntil || null,
        api_url: opts.header.api_url,
        llms_txt_url: opts.header.llms_txt_url,
        reproduce_url: opts.header.reproduce_url
      },
      settings: opts.settings,
      models: models,
      notes: EXPORT_NOTES.slice()
    };
  }
  function buildExportSettings(profileSnapshot, prefs, currentBudget, c, bs) {
    return {
      view: prefs.view, view_label: VIEW_LABELS[prefs.view] || prefs.view, scale: prefs.scale, ins_mode: prefs.insMode,
      show_expect: prefs.showExpect, expected_budget: currentBudget,
      monthly_budget: prefs.monthlyBudget, total_budget: prefs.totalBudget,
      surplus: bs.surplus, margin_pct: bs.marginPct, res_rate: prefs.resRate,
      inputs: profileSnapshot,
      computed: { range_rate_pct: c.rangeRate, tire_monthly: c.tire, maint_total_monthly: c.maintTotal }
    };
  }

  // ============================== 深链 / 本机记忆数据结构（v1，字段冻结） ==============================
  function buildFullState(selectionSnapshot, manualByModel, profileSnapshot, prefs) {
    var manual = {};
    (selectionSnapshot.selected || []).forEach(function (id) {
      if (manualByModel && manualByModel[id] && manualByModel[id].length) manual[id] = manualByModel[id];
    });
    return {
      v: 1, selected: selectionSnapshot.selected, schemes: selectionSnapshot.schemes, battery: selectionSnapshot.battery,
      manualByModel: manual,
      cfg: profileSnapshot,
      view: { view: prefs.view, scale: prefs.scale, insMode: prefs.insMode, monthlyBudget: prefs.monthlyBudget, totalBudget: prefs.totalBudget, showExpect: prefs.showExpect, resRate: prefs.resRate }
    };
  }
  function isValidDeepLink(obj) { return isPlainObj(obj) && obj.v === 1; }

  // ============================== 导出总装 ==============================
  Core.constants = {
    COLORS: COLORS, BASE_MONTHS: BASE_MONTHS, DEFAULT_HORIZON: DEFAULT_HORIZON, CFG_KEYS: CFG_KEYS, STALE_KEYS: STALE_KEYS,
    RANGE_TIERS: RANGE_TIERS, PROVINCES: PROVINCES, DEFAULT_AREA: DEFAULT_AREA, DEFAULT_PROVINCE: DEFAULT_PROVINCE,
    TIRE_SET_YUAN: TIRE_SET_YUAN, TIRE_LIFE_KM: TIRE_LIFE_KM, TIRE_LIFE_MONTHS: TIRE_LIFE_MONTHS,
    PRICE_TIERS: PRICE_TIERS, PRICE_RANGES: PRICE_RANGES,
    DEFAULT_MONTHLY_BUDGET: DEFAULT_MONTHLY_BUDGET, DEFAULT_TOTAL_BUDGET: DEFAULT_TOTAL_BUDGET, DEFAULT_RES_RATE: DEFAULT_RES_RATE,
    LS_SELECTION: LS_SELECTION, LS_MANUAL: LS_MANUAL, LS_VIEW: LS_VIEW, MANUAL_PREFIX: MANUAL_PREFIX,
    PROFILE_DEFAULTS: PROFILE_DEFAULTS, EXPORT_NOTES: EXPORT_NOTES,
    AFFORD_LABELS: AFFORD_LABELS, VIEW_LABELS: VIEW_LABELS, COMPLIANCE_STATUS: COMPLIANCE_STATUS
  };
  Core.util = {
    isPlainObj: isPlainObj, pad2: pad2, num: num, parseIntStrict: parseIntStrict,
    provinceOf: provinceOf, rangeRateFor: rangeRateFor, tireMonthly: tireMonthly,
    nonEV: nonEV, seatOkModel: seatOkModel, energyOf: energyOf, energyCounted: energyCounted,
    pickSeriesOf: pickSeriesOf, pickTrimOf: pickTrimOf, fullModelName: fullModelName, compactModelName: compactModelName
  };
  Core.format = {
    fmt: fmt, yuan: yuan, fmtSizeMm: fmtSizeMm, fmtCurbKg: fmtCurbKg, sumRange: sumRange, phaseTxtOf: phaseTxtOf
  };
  Core.profile = {
    defaults: function () { return normalizeProfile(null); },
    normalize: normalizeProfile, costInputs: costInputs, snapshot: snapshotProfile
  };
  Core.budget = { budgetState: budgetState, afford: afford };
  Core.finance = {
    schemeStats: schemeStats, monthlyLoan: monthlyLoan, remainingLoan: remainingLoan,
    resaleValue: resaleValue, taxOf: taxOf, batteryMonthlyOf: batteryMonthlyOf,
    fixedMonthlyOf: fixedMonthlyOf, monthlyFixedOf: monthlyFixedOf, costParts: costParts,
    cashflow: cashflow, computeHorizon: computeHorizon, computeSeries: computeSeries
  };
  Core.schemes = {
    schemeRecs: schemeRecs, pickDefaultScheme: pickDefaultScheme, resolveModel: resolveModel,
    checkPhases: checkPhases, buildManualScheme: buildManualScheme, normalizeManualScheme: normalizeManualScheme
  };
  Core.catalog = { createCatalog: createCatalog, defaultIds: defaultIds };
  Core.compliance = {
    policies: compliancePolicies, statusOf: complianceStatusOf,
    modelPolicyCompliance: modelPolicyCompliance, meta: complianceMeta
  };
  Core.export = { buildExportPayload: buildExportPayload, buildExportSettings: buildExportSettings };
  Core.deeplink = { buildFullState: buildFullState, isValid: isValidDeepLink };

  return Core;
});
