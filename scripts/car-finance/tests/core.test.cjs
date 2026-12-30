// car-finance-core 单元测试（node --test scripts/car-finance/tests/）
// 覆盖：确定性格式化、profile / costInputs、预算承受边界、方案统计与双口径推荐、三件事恒等式、
// 现金流时序、序列与残值、换电方案解析（不可变）、手动方案校验、目录与默认 5 款、国标聚合、深链/导出协议 v1。
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const Core = require(path.resolve(__dirname, '..', '..', '..', 'assets', 'js', 'car-finance-core.js'));

function deepFreeze(o) {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) {
    Object.freeze(o);
    Object.keys(o).forEach((k) => deepFreeze(o[k]));
  }
  return o;
}
function scheme(over = {}) {
  return Object.assign({
    id: 's1', name: '方案A', verify_status: 'official', down: 0, term: 60,
    phases: [{ from: 1, to: 60, m: 2000 }], tail: 0, interest: 10000, note: '',
    source: 'https://example.com/s', collected_at: '2026-12-30', valid_until: '2027-03-31'
  }, over);
}
function model(over = {}) {
  return Object.assign({
    id: 'm1', brand: '测试牌', brand_id: 'test', series: 'T1', series_id: 't1', model: 'T1 标准版', trim: '标准版',
    price: 100000, list_price: 100000, powertrain: '纯电', cltc_kwh_100km: 12, range_km: 500, seats: 5, body: 'SUV',
    sales: 1000, spec_url: 'https://example.com/spec', finance_url: 'https://example.com/fin',
    schemes: [scheme()]
  }, over);
}
const defaultProfile = Core.profile.defaults();
const defaultInsMode = 'annual';
const defaultC = Core.profile.costInputs(defaultProfile, defaultInsMode);
const defaultBS = Core.budget.budgetState(defaultProfile);

test('format：确定性千分位与金额格式', () => {
  assert.equal(Core.format.fmt(0), '0');
  assert.equal(Core.format.fmt(999), '999');
  assert.equal(Core.format.fmt(1000), '1,000');
  assert.equal(Core.format.fmt(1234567.6), '1,234,568');
  assert.equal(Core.format.fmt(-1234), '-1,234');
  assert.equal(Core.format.yuan(2236), '¥2,236');
  assert.equal(Core.format.yuan(0), '¥0');
  assert.equal(Core.format.sumRange([]), '—');
  assert.equal(Core.format.sumRange([100, 100.3]), '¥100');
  assert.equal(Core.format.sumRange([100, 200]), '¥100–¥200');
  assert.equal(Core.format.fmtSizeMm({ length: 4900, width: 1950, height: 1600 }), '4900×1950×1600');
  assert.equal(Core.format.fmtSizeMm(null), '未核实');
  assert.equal(Core.format.fmtCurbKg({ min: 1900, max: 2000 }), '1900–2000');
  assert.equal(Core.format.phaseTxtOf({ phases: [{ from: 1, to: 36, m: 3397 }, { from: 37, to: 60, m: 3820 }] }), '第 1–36 期 ¥3,397；第 37–60 期 ¥3,820');
});

test('profile 默认值与 costInputs 派生值', () => {
  assert.equal(defaultProfile.km, '1250');
  assert.equal(defaultProfile.incTax, true);
  assert.equal(defaultProfile.province, 'shanghai');
  assert.equal(Core.profile.snapshot(defaultProfile).energyActual, '');
  assert.equal(defaultC.km, 1250);
  assert.equal(defaultC.maintTotal, 150);
  assert.ok(Math.abs(defaultC.tire - 100) < 1e-9);
  assert.equal(defaultC.rangeRate, 75);
  assert.equal(Core.profile.costInputs(Object.assign({}, defaultProfile, { habit: 'highway' }), 'annual').rangeRate, 60);
  assert.equal(Core.profile.costInputs(Object.assign({}, defaultProfile, { province: 'guangdong' }), 'annual').rangeRate, 80);
  assert.equal(Core.profile.costInputs(Object.assign({}, defaultProfile, { province: 'heilongjiang', habit: 'highway' }), 'annual').rangeRate, 50);
  assert.equal(Core.profile.normalize({ km: '3' }).km, '3');
  assert.equal(Core.profile.normalize({ incTax: 0 }).incTax, false);
});

test('budget 与 afford 边界（cap 可承受 / surplus 偏紧 / 超出超预算）', () => {
  assert.deepEqual(defaultBS, { surplus: 6000, marginPct: 15, cap: 5100 });
  assert.equal(Core.budget.budgetState({ surplus: '-5', margin: '99' }).cap, 0);
  const at = (req) => Core.budget.afford(req, defaultBS);
  assert.equal(at(5100).status, 'ok');
  assert.equal(at(5100).gap, 0);
  assert.equal(at(5100.01).status, 'tight');
  assert.ok(Math.abs(at(5100.01).gap - 0.01) < 1e-9);
  assert.equal(at(6000).status, 'tight');
  assert.equal(at(6000.01).status, 'over');
  assert.ok(Math.abs(at(6000.01).gap - 900.01) < 1e-6);
  assert.equal(at(8000).status, 'over');
  assert.equal(Core.constants.AFFORD_LABELS.ok.label, '可承受');
  assert.equal(Core.constants.AFFORD_LABELS.over.cls, 'gate-over');
});

test('schemeStats / monthlyLoan / remainingLoan / resaleValue / taxOf', () => {
  assert.deepEqual(Core.finance.schemeStats(scheme()), { peak: 2000, total: 120000 });
  const phased = scheme({ phases: [{ from: 1, to: 24, m: 1500 }, { from: 25, to: 60, m: 2200 }], tail: 30000 });
  assert.deepEqual(Core.finance.schemeStats(phased), { peak: 2200, total: 0 + 1500 * 24 + 2200 * 36 + 30000 });
  assert.equal(Core.finance.monthlyLoan(phased, 1), 1500);
  assert.equal(Core.finance.monthlyLoan(phased, 24), 1500);
  assert.equal(Core.finance.monthlyLoan(phased, 25), 2200);
  assert.equal(Core.finance.monthlyLoan(phased, 0), 0);
  assert.equal(Core.finance.remainingLoan(phased, 60), 0);
  assert.equal(Core.finance.remainingLoan(phased, 36), 2200 * 24 + 30000);
  assert.equal(Core.finance.resaleValue(100000, 35, 0), 100000);
  assert.ok(Math.abs(Core.finance.resaleValue(100000, 35, 60) - 35000) < 1e-9);
  assert.ok(Math.abs(Core.finance.resaleValue(100000, 35, 120) - 0) < 1e-9);
  const taxFull = 100000 / 1.13 * 0.10;
  assert.ok(Math.abs(Core.finance.taxOf(100000, defaultC) - (taxFull - Math.min(taxFull / 2, 15000) + 300)) < 1e-9);
  assert.equal(Core.finance.taxOf(100000, Object.assign({}, defaultC, { incTax: false })), 0);
});

test('schemeRecs 双口径与 pickDefaultScheme 随预算切换', () => {
  const cheap = scheme({ id: 'cheap', name: '钱最少', phases: [{ from: 1, to: 60, m: 2000 }] }); // total 120000, peak 2000
  const lowPeak = scheme({ id: 'low', name: '月供低', down: 30000, phases: [{ from: 1, to: 60, m: 1500 }], tail: 20000 }); // total 140000, peak 1500
  const m = model({ schemes: [lowPeak, cheap] });
  const r = Core.schemes.schemeRecs(m);
  assert.equal(r.cheapest.id, 'cheap');
  assert.equal(r.lowPeak.id, 'low');
  // 并列时：钱最少并列取月供峰值低者；月供压力并列取总支出低者
  const same = model({ schemes: [scheme({ id: 'a', phases: [{ from: 1, to: 60, m: 2000 }] }), scheme({ id: 'b', phases: [{ from: 1, to: 60, m: 1500 }], tail: 30000 })] });
  assert.equal(Core.schemes.schemeRecs(same).cheapest.id, 'b');
  // 只在 official 里选；没有 official 回退到非手动；只有手动则用手动
  const withManual = model({ schemes: [chemeFix('mm', 'manual'), scheme({ id: 'med', verify_status: 'media', phases: [{ from: 1, to: 60, m: 1000 }] })] });
  function chemeFix(id, vs) { return scheme({ id, verify_status: vs, phases: [{ from: 1, to: 60, m: 2500 }] }); }
  assert.equal(Core.schemes.schemeRecs(withManual).cheapest.id, 'med');
  const onlyManual = model({ schemes: [chemeFix('mm', 'manual')] });
  assert.equal(Core.schemes.schemeRecs(onlyManual).cheapest.id, 'mm');
  assert.equal(Core.schemes.schemeRecs(model({ schemes: [] })), null);
  // 默认方案：钱最少可承受（月供峰值 + 月均养车 <= cap）选它，否则月供压力最小
  const c = Object.assign({}, defaultC, { parkHome: 0, parkWork: 0, parkTemp: 0, highway: 0, maintFee: 0, repairFee: 0, washFee: 0, maintTotal: 0, elec: 0 });
  const mf = Core.finance.monthlyFixedOf(m, c); // 固定开销余轮胎 100 + 能源 0 + 续保 100000*0.0231*4/60=154
  assert.ok(Math.abs(mf - 254) < 1e-9);
  const richBS = { surplus: 100000, marginPct: 0, cap: 100000 };
  assert.equal(Core.schemes.pickDefaultScheme(m, c, richBS).id, 'cheap');
  const poorBS = { surplus: 1600, marginPct: 0, cap: 1600 }; // cheap peak+mf 2154 > 1600；low peak+mf 1654 > 1600 → 仍选 lowPeak
  assert.equal(Core.schemes.pickDefaultScheme(m, c, poorBS).id, 'low');
  assert.equal(Core.schemes.pickDefaultScheme(model({ schemes: [] }), c, richBS), null);
});

test('costParts 三件事恒等式与能源/保险/电池租用口径', () => {
  const m = model();
  const p = Core.finance.costParts(m, scheme(), defaultC);
  assert.equal(p.fixed, 1300);
  assert.ok(Math.abs(p.energy - 286) < 1e-9);
  assert.ok(Math.abs(p.insMonthly - 154) < 1e-9);
  assert.equal(p.baas, 0);
  assert.ok(Math.abs(p.variable - 440) < 1e-9);
  assert.ok(Math.abs(p.required - 3740) < 1e-9);
  assert.ok(Math.abs(p.required - (p.peak + p.fixed + p.variable)) < 1e-9);
  assert.ok(Math.abs(p.upfront - (p.down + p.tax + p.ins1 + p.charger)) < 1e-9);
  assert.ok(Math.abs(p.ins1 - 2890) < 1e-9);
  assert.equal(p.energyNote, '');
  // 增程不计能源费并给出提示
  const erev = model({ powertrain: '增程', cltc_kwh_100km: null });
  const pe = Core.finance.costParts(erev, scheme(), defaultC);
  assert.equal(pe.energy, 0);
  assert.equal(pe.energyNote, '增程车未计能源费（含油费，实际更高）');
  // 电耗未公布
  const noCltc = model({ cltc_kwh_100km: null });
  assert.equal(Core.finance.costParts(noCltc, scheme(), defaultC).energyNote, '电耗未公布，能源费未计（实际更高）');
  // 实际月电费覆盖
  const cActual = Object.assign({}, defaultC, { energyActual: 300 });
  assert.equal(Core.finance.costParts(m, scheme(), cActual).energy, 300);
  // 电池租用计入浮动开销
  const baas = model({ battery_monthly: 1128 });
  const pb = Core.finance.costParts(baas, scheme(), defaultC);
  assert.equal(pb.baas, 1128);
  assert.ok(Math.abs(pb.variable - (440 + 1128)) < 1e-9);
  // 保险关闭
  const noIns = Core.finance.costParts(m, scheme(), Object.assign({}, defaultC, { incIns: false }));
  assert.equal(noIns.insMonthly, 0);
  assert.equal(noIns.ins1, 0);
});

test('cashflow 时序：首月一次性、年缴续保月、平摊月、尾款', () => {
  const m = model();
  const s = scheme({ tail: 30000, term: 60 });
  const cf = Core.finance.cashflow(m, s, defaultC, 72);
  assert.equal(cf.length, 73);
  const tax = Core.finance.taxOf(m.price, defaultC);
  assert.ok(Math.abs(cf[0] - (0 + tax + 2890 + 0)) < 1e-9);
  const insRenew = m.price * 0.0231;
  const monthlyBase = 2000 + 1300 + 286; // monthlyLoan + 固定 + 能源（无电池）
  assert.ok(Math.abs(cf[1] - monthlyBase) < 1e-9);
  assert.ok(Math.abs(cf[12] - monthlyBase) < 1e-9);
  assert.ok(Math.abs(cf[13] - (monthlyBase + insRenew)) < 1e-9);
  assert.ok(Math.abs(cf[25] - (monthlyBase + insRenew)) < 1e-9);
  assert.ok(Math.abs(cf[60] - (monthlyBase + 30000)) < 1e-9);
  assert.ok(Math.abs(cf[61] - (1300 + 286 + insRenew)) < 1e-9); // 第 61 月贷款已还完，只余固定开销 + 能源 + 续保
  const monthly = Core.finance.cashflow(m, s, Object.assign({}, defaultC, { insMode: 'monthly' }), 72);
  assert.ok(Math.abs(monthly[1] - (monthlyBase + insRenew * 4 / 60)) < 1e-9);
  assert.ok(Math.abs(monthly[13] - (monthlyBase + insRenew * 4 / 60)) < 1e-9);
  assert.ok(Math.abs(monthly[61] - (1300 + 286 + insRenew * 4 / 60)) < 1e-9);
  assert.equal(Core.finance.computeHorizon([{ scheme: s }]), 72);
  assert.equal(Core.finance.computeHorizon([{ scheme: { term: 84 } }]), 96);
});

test('computeSeries：累计、净成本、残值与颜色', () => {
  const m1 = model({ id: 'm1', price: 100000 });
  const m2 = model({ id: 'm2', price: 200000, schemes: [scheme({ id: 's2', phases: [{ from: 1, to: 60, m: 3000 }] })] });
  const entries = [
    { model: m1, scheme: scheme(), color: '#111' },
    { model: m2, scheme: m2.schemes[0], color: '#222' }
  ];
  const out = Core.finance.computeSeries(deepFreeze(entries), deepFreeze(defaultC), 35, Core.constants.COLORS);
  assert.equal(out.horizon, 72);
  assert.equal(out.rows.length, 2);
  const r1 = out.rows[0];
  assert.equal(r1.res, 35000);
  assert.equal(r1.resRate, 35);
  assert.equal(r1.cf.length, 73);
  assert.equal(r1.cum.length, 73);
  assert.equal(r1.net.length, 73);
  assert.ok(Math.abs(r1.cum[60] - r1.cf.slice(0, 61).reduce((a, b) => a + b, 0)) < 1e-6);
  assert.ok(Math.abs(r1.net[60] - (r1.cum[60] - r1.res)) < 1e-6);
  assert.ok(Math.abs(r1.net[30] - (r1.cum[30] + Core.finance.remainingLoan(scheme(), 30) - Core.finance.resaleValue(100000, 35, 30))) < 1e-6);
  // res_default 单独覆盖
  const withRes = Core.finance.computeSeries([{ model: model({ res_default: 40 }), scheme: scheme(), color: '#333' }], defaultC, 35, Core.constants.COLORS);
  assert.equal(withRes.rows[0].resRate, 40);
  assert.equal(withRes.rows[0].res, 40000);
  assert.equal(withRes.rows[0].color, '#333');
});

test('resolveModel：换电模式与手动方案合并，不修改原对象', () => {
  const raw = deepFreeze(model({
    battery_modes: [
      { id: 'buyout', price: 100000, list_price: 100000, monthly_fee: 0, schemes: [scheme({ id: 'b1' })] },
      { id: 'baas', price: 70000, list_price: 100000, monthly_fee: 1128, schemes: [scheme({ id: 'b2', phases: [{ from: 1, to: 60, m: 1000 }] })] }
    ]
  }));
  const manual = scheme({ id: 'manual:x-1', verify_status: 'manual', manual: true, phases: [{ from: 1, to: 60, m: 500 }] });
  const v1 = Core.schemes.resolveModel(raw, 'baas', [manual]);
  assert.equal(v1.price, 70000);
  assert.equal(v1.battery_monthly, 1128);
  assert.equal(v1.schemes.length, 2);
  assert.equal(v1.schemes[0].id, 'b2');
  assert.equal(v1.schemes[1].id, 'manual:x-1');
  assert.equal(raw.price, 100000);
  assert.equal(raw._batteryMonthly, undefined);
  const v0 = Core.schemes.resolveModel(raw, null, []);
  assert.equal(v0.price, 100000);
  assert.equal(v0.schemes[0].id, 'b1');
  assert.equal(Core.schemes.resolveModel(model(), null, []).schemes[0].id, 's1');
});

test('手动方案校验与构造', () => {
  assert.equal(Core.schemes.checkPhases([{ from: 1, to: 60, m: 2000 }], 60).ok, true);
  assert.equal(Core.schemes.checkPhases([{ from: 1, to: 30, m: 2000 }], 60).ok, false);
  assert.equal(Core.schemes.checkPhases([{ from: 1, to: 30, m: 2000 }, { from: 30, to: 60, m: 2000 }], 60).ok, false);
  assert.equal(Core.schemes.checkPhases([{ from: 0, to: 60, m: 2000 }], 60).ok, false);
  assert.equal(Core.schemes.checkPhases([], 60).ok, false);
  const opts = { today: '2026-12-30', newId: () => 'manual:abc-1' };
  const r = Core.schemes.buildManualScheme({ name: ' 我的方案 ', down: '0', term: '60', phases: [{ from: '1', to: '60', m: '2000' }], tail: '', interest: '' }, opts);
  assert.equal(r.ok, true);
  assert.equal(r.scheme.id, 'manual:abc-1');
  assert.equal(r.scheme.name, '我的方案');
  assert.equal(r.scheme.verify_status, 'manual');
  assert.equal(r.scheme.manual, true);
  assert.equal(r.scheme.tail, 0);
  assert.equal(r.scheme.interest, null);
  assert.equal(r.scheme.collected_at, '2026-12-30');
  assert.equal(Core.schemes.normalizeManualScheme(r.scheme, opts).id, 'manual:abc-1');
  assert.equal(Core.schemes.normalizeManualScheme({ id: 'bad', term: 60, down: 0, phases: [{ from: 1, to: 60, m: 1 }] }, opts), null);
  assert.equal(Core.schemes.buildManualScheme({ down: -1 }, opts).ok, false);
});

test('catalog：冻结、索引、默认 5 款（销量 → 最低价 → 键名）', () => {
  const mk = (id, series, price, sales, extra = {}) => model(Object.assign({ id, brand: '牌A', series, model: series + ' 基础', price, sales, schemes: [scheme()] }, extra));
  const models = [
    mk('a1', 'S1', 120000, 500), mk('a2', 'S2', 130000, 500), mk('b1', 'S3', 180000, 300),
    mk('c1', 'S4', 220000, 100), mk('d1', 'S5', 260000, 100), mk('e1', 'S6', 360000, 100),
    mk('f1', 'S7', 370000, 0)
  ];
  const cat = Core.catalog.createCatalog({ schema_version: 2, snapshot_date: '2026-12-30', valid_until: '2027-04-01', policies: [], models });
  assert.ok(Object.isFrozen(cat.models));
  assert.ok(Object.isFrozen(cat.models[0]));
  assert.equal(cat.rawById('a1').id, 'a1');
  assert.equal(cat.rawById('nope'), undefined);
  const ids = Core.catalog.defaultIds(cat, (a, b) => String(a).localeCompare(String(b), 'zh-CN'));
  assert.equal(ids.length, 5);
  // 第一档（10–15 万）：S1 与 S2 销量并列 500 → 取档内最低价 a1 (120000)
  assert.equal(ids[0], 'a1');
  assert.ok(!ids.includes('f1'));
});

test('compliance 聚合与兼容未录入车型', () => {
  const policies = [{ id: 'p1', compliance: true }, { id: 'p2', compliance: true }, { id: 'p3', compliance: false }];
  const m = model({ policy_compliance: { p1: { status: 'met', basis: 'b1', source: 's1', verified_at: '2026-12-27' }, p2: { status: 'bogus', verified_at: '2026-12-30' } } });
  const cat = Core.catalog.createCatalog({ schema_version: 2, snapshot_date: '2026-12-30', policies, models: [m, model({ id: 'm2' })] });
  const co = Core.compliance.modelPolicyCompliance(cat, m);
  assert.deepEqual({ total: co.total, met: co.met, notMet: co.notMet, unverified: co.unverified, recorded: co.recorded }, { total: 2, met: 1, notMet: 0, unverified: 1, recorded: 2 });
  assert.equal(co.rows[1].status, 'unverified');
  const empty = Core.compliance.modelPolicyCompliance(cat, cat.models[1]);
  assert.equal(empty.recorded, 0);
  assert.equal(empty.unverified, 2);
  assert.deepEqual(Core.compliance.meta(cat), { models: 1, verifiedAt: '2026-12-30' });
});

test('深链快照与导出协议 v1 结构', () => {
  const prefs = { view: 'monthly', scale: 'seg', insMode: 'annual', monthlyBudget: 5000, totalBudget: 250000, showExpect: true, resRate: 35 };
  const st = Core.deeplink.buildFullState({ selected: ['m1'], schemes: { m1: 's1' }, battery: {} }, { m1: [scheme({ id: 'manual:a-1', verify_status: 'manual' })] }, Core.profile.snapshot(defaultProfile), prefs);
  assert.equal(st.v, 1);
  assert.deepEqual(st.selected, ['m1']);
  assert.equal(st.manualByModel.m1.length, 1);
  assert.deepEqual(st.view, { view: 'monthly', scale: 'seg', insMode: 'annual', monthlyBudget: 5000, totalBudget: 250000, showExpect: true, resRate: 35 });
  assert.equal(Core.deeplink.isValid(st), true);
  assert.equal(Core.deeplink.isValid({ v: 2 }), false);
  assert.equal(Core.deeplink.isValid(null), false);

  const raw = model();
  const cat = Core.catalog.createCatalog({ schema_version: 2, snapshot_date: '2026-12-30', valid_until: '2027-04-01', policies: [], models: [raw] });
  const c = defaultC, bs = defaultBS;
  const series = Core.finance.computeSeries([{ model: raw, scheme: raw.schemes[0], color: '#111' }], c, 35, Core.constants.COLORS);
  const settings = Core.export.buildExportSettings(Core.profile.snapshot(defaultProfile), prefs, 5000, c, bs);
  assert.equal(settings.view_label, '每月成本');
  assert.deepEqual(settings.computed, { range_rate_pct: 75, tire_monthly: 100, maint_total_monthly: 150 });
  const payload = Core.export.buildExportPayload({
    catalog: cat, header: { api_url: 'https://x/index.json', llms_txt_url: 'https://x/llms.txt', reproduce_url: 'https://x/?s=abc' },
    generatedAt: '2026-12-30T00:00:00.000Z', settings, c, bs,
    entries: [{ rawModel: raw, model: raw, scheme: raw.schemes[0], seriesItem: series.rows[0] }]
  });
  assert.equal(payload.kind, 'car-finance-export');
  assert.equal(payload.v, 1);
  assert.equal(payload.data.schema_version, 2);
  assert.equal(payload.data.snapshot_date, '2026-12-30');
  assert.equal(payload.models.length, 1);
  const out = payload.models[0];
  assert.equal(out.available, true);
  assert.equal(out.scheme.kind, 'official');
  assert.equal(out.results.affordability, '可承受');
  assert.ok(Math.abs(out.results.monthly_min_required - (out.results.monthly_loan + out.results.monthly_fixed + out.results.monthly_variable)) < 1e-9);
  assert.equal(out.results.upfront, series.rows[0].cf[0]);
  assert.equal(out.results.five_year_total, series.rows[0].cum[60]);
  // 无方案车型分支
  const noS = model({ id: 'nos', schemes: [], finance_note: '暂无方案' });
  const cat2 = Core.catalog.createCatalog({ schema_version: 2, snapshot_date: '2026-12-30', valid_until: '2027-04-01', policies: [], models: [noS] });
  const p2 = Core.export.buildExportPayload({
    catalog: cat2, header: { api_url: 'a', llms_txt_url: 'b', reproduce_url: 'c' }, generatedAt: 't', settings, c, bs,
    entries: [{ rawModel: noS, model: noS, scheme: null, seriesItem: null }]
  });
  assert.equal(p2.models[0].available, false);
  assert.equal(p2.models[0].finance_note, '暂无方案');
  assert.equal(p2.models[0].scheme, null);
});

test('核心函数不修改传入参数（深冻结输入）', () => {
  const frozenProfile = deepFreeze(Object.assign({}, defaultProfile));
  const c = deepFreeze(Core.profile.costInputs(frozenProfile, 'annual'));
  const m = deepFreeze(model());
  const s = deepFreeze(scheme());
  const bs = deepFreeze(Core.budget.budgetState(frozenProfile));
  assert.doesNotThrow(() => {
    Core.finance.costParts(m, s, c);
    Core.finance.cashflow(m, s, c, 72);
    Core.schemes.schemeRecs(m);
    Core.schemes.pickDefaultScheme(m, c, bs);
    Core.finance.computeSeries([{ model: m, scheme: s, color: '#1' }], c, 35, Core.constants.COLORS);
    Core.compliance.modelPolicyCompliance(Core.catalog.createCatalog({ policies: [], models: [] }), m);
  });
});
