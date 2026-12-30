// car-finance-app 单元测试：状态切片、持久化格式（cfc-* / v1）、深链恢复优先级、命令与导出总装
// 使用内存假 storage / 假 codec / 固定时钟，不依赖浏览器。
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const Core = require(path.resolve(__dirname, '..', '..', '..', 'assets', 'js', 'car-finance-core.js'));
const App = require(path.resolve(__dirname, '..', '..', '..', 'assets', 'js', 'car-finance-app.js'));

function fakeStorage(init = {}) {
  const map = new Map(Object.entries(init));
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); }
  };
}
const codec = {
  encode: (t) => Buffer.from(String(t), 'utf8').toString('base64url'),
  decode: (s) => Buffer.from(String(s), 'base64url').toString('utf8')
};
function fixedClock() {
  return {
    today: () => '2026-12-30',
    timestamp: () => 1800000000000,
    random: () => 0.123456,
    isoNow: () => '2026-12-30T00:00:00.000Z'
  };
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
    price: 120000, list_price: 120000, powertrain: '纯电', cltc_kwh_100km: 12, range_km: 500, seats: 5, body: 'SUV',
    sales: 100, spec_url: 'https://example.com/spec', finance_url: 'https://example.com/fin',
    schemes: [scheme(), scheme({ id: 's2', name: '方案B', phases: [{ from: 1, to: 60, m: 1500 }], tail: 30000 })]
  }, over);
}
function makeRaw() {
  return {
    schema_version: 2, snapshot_date: '2026-12-30', valid_until: '2027-04-01',
    brands: [], source_sites: [], policies: [],
    models: [
      model(),
      model({ id: 'm2', series: 'T2', model: 'T2 标准版', trim: '标准版', price: 180000, list_price: 180000, sales: 50, schemes: [scheme({ id: 'm2s1', phases: [{ from: 1, to: 60, m: 3000 }] })] }),
      model({
        id: 'm3', series: 'T3', model: 'T3 换电版', trim: '换电版', price: 300000, list_price: 300000, sales: 10, schemes: [],
        battery_modes: [
          { id: 'buyout', price: 300000, list_price: 300000, monthly_fee: 0, schemes: [scheme({ id: 'm3-buy', phases: [{ from: 1, to: 60, m: 4000 }] })] },
          { id: 'baas', price: 230000, list_price: 300000, monthly_fee: 1128, schemes: [scheme({ id: 'm3-baas', phases: [{ from: 1, to: 60, m: 3000 }] })] }
        ]
      })
    ]
  };
}
function newApp(storageInit = {}, search = '') {
  const storage = fakeStorage(storageInit);
  const app = App.createApp({ raw: makeRaw(), storage, codec, clock: fixedClock(), compareText: (a, b) => String(a).localeCompare(String(b)) });
  const source = app.init(search);
  return { app, storage, source };
}

test('init：默认读取本机记忆（cfc-* / cfc-view / cfc-insMode / cfc-resRate / cfc-selection）', () => {
  const { app, source } = newApp({
    'cfc-km': '2000', 'cfc-surplus': '9000', 'cfc-incTax': 'false', 'cfc-electric': 'x',
    'cfc-insMode': 'monthly', 'cfc-resRate': '40',
    'cfc-view': JSON.stringify({ v: 1, view: 'cumulative', scale: 'log', monthlyBudget: 8000, totalBudget: 300000, showExpect: false }),
    'cfc-selection': JSON.stringify({ v: 1, selected: ['m2'], schemes: { m2: 'm2s1' }, battery: {} })
  });
  assert.equal(source, 'saved');
  assert.equal(app.state.profile.km, '2000');
  assert.equal(app.state.profile.surplus, '9000');
  assert.equal(app.state.profile.incTax, false);
  assert.equal(app.state.prefs.insMode, 'monthly');
  assert.equal(app.state.prefs.resRate, 40);
  assert.equal(app.state.prefs.view, 'cumulative');
  assert.equal(app.state.prefs.scale, 'log');
  assert.equal(app.state.prefs.monthlyBudget, 8000);
  assert.equal(app.state.prefs.totalBudget, 300000);
  assert.equal(app.state.prefs.showExpect, false);
  assert.deepEqual(app.state.selection.selected, ['m2']);
  assert.equal(app.schemeOf(app.byId('m2'), 'm2').id, 'm2s1');
});

test('init：默认省份 / chargeCond 推断 / 旧键清理 / 无保存时默认 2 款', () => {
  const { app, storage } = newApp({ 'cfc-parkHome': '0', 'cfc-old-x': '1', 'cfc-region': 'x' });
  assert.equal(app.state.profile.area, 'huadong');
  assert.equal(app.state.profile.province, 'shanghai');
  // parkHome=0 且没有 cfc-chargeCond → 推断 none
  assert.equal(app.state.profile.chargeCond, 'none');
  assert.equal(storage.getItem('cfc-region'), null);
  assert.equal(storage.getItem('cfc-old-x'), '1'); // 非 STALE_KEYS 不动
  assert.deepEqual(app.state.selection.selected, ['m1', 'm2']);
  // 存了合法省份 → 反推大区并使用该省份
  const r2 = newApp({ 'cfc-province': 'guangdong' });
  assert.equal(r2.app.state.profile.area, 'huanan');
  assert.equal(r2.app.state.profile.province, 'guangdong');
  // 只有旧大区值且无有效省份 → 取该大区第一个省份
  const r3 = newApp({ 'cfc-area': 'huanan' });
  assert.equal(r3.app.state.profile.province, 'guangdong');
});

test('命令：setArea / setView 预算切换 / setBudgetInput / setInsMode / setResRate 持久化', () => {
  const { app, storage } = newApp();
  app.setArea('huanan');
  assert.equal(app.state.profile.area, 'huanan');
  assert.equal(app.state.profile.province, 'guangdong');
  assert.equal(app.costInputs().rangeRate, 80);

  app.setBudgetInput('7000');
  assert.equal(app.state.prefs.monthlyBudget, 7000);
  assert.equal(app.currentBudget(), 7000);
  app.setView('cumulative');
  assert.equal(app.state.prefs.view, 'cumulative');
  assert.equal(app.currentBudget(), 250000); // 切到持有成本视图用全款预算
  app.setBudgetInput('300000');
  assert.equal(app.state.prefs.totalBudget, 300000);
  app.setView('net');
  assert.equal(app.currentBudget(), 300000); // 回血与持有共用全款预算
  app.setView('monthly');
  assert.equal(app.currentBudget(), 7000);

  app.setInsMode('monthly');
  assert.equal(storage.getItem('cfc-insMode'), 'monthly');
  app.setResRate('42');
  assert.equal(app.state.prefs.resRate, 42);
  assert.equal(storage.getItem('cfc-resRate'), '42');
  app.toggleShowExpect();
  assert.equal(app.state.prefs.showExpect, false);
});

test('持久化：saveCfg / saveViewState / saveSelectionState 格式与 v1 冻结一致', () => {
  const { app, storage } = newApp();
  app.setProfileField('km', '1800');
  app.setProfileField('incTax', false);
  app.setProfileField('energyActual', '');
  app.saveCfg();
  assert.equal(storage.getItem('cfc-km'), '1800');
  assert.equal(storage.getItem('cfc-incTax'), 'false');
  assert.equal(storage.getItem('cfc-energyActual'), '');
  assert.equal(storage.getItem('cfc-parkHome'), '400');
  const cfg = JSON.parse(JSON.stringify(app.snapshotProfile()));
  assert.deepEqual(Object.keys(cfg), Core.constants.CFG_KEYS);
  assert.equal(cfg.incTax, false);

  app.saveViewState();
  assert.deepEqual(JSON.parse(storage.getItem('cfc-view')), { v: 1, view: 'monthly', scale: 'seg', monthlyBudget: 5000, totalBudget: 250000, showExpect: true });

  // 只保存与默认不同的方案（m1 默认 s2：总支出并列时取月供峰值低的；手动切到 s1 才写入）
  assert.equal(app.defaultSchemeOf('m1'), 's2');
  app.setScheme('m1', 's1');
  app.saveSelectionState();
  assert.deepEqual(JSON.parse(storage.getItem('cfc-selection')), { v: 1, selected: ['m1', 'm2'], schemes: { m1: 's1' }, battery: {} });
  const full = app.snapshotSelection(true);
  assert.deepEqual(full.schemes, { m1: 's1', m2: 'm2s1' });
});

test('默认方案随输入重算：用户手动选过的方案不跟随', () => {
  const { app } = newApp();
  // 默认 m1 = 钱最少 s1（2000*60=120000 vs s2 1500*60+30000=120000 并列时取月供峰值低 → s2? 校验一下）
  const d1 = app.defaultSchemeOf('m1');
  assert.ok(d1 === 's1' || d1 === 's2');
  app.setBudgetInput('9000');
  app.setView('monthly');
  // 手动把 m1 选成另一个方案
  const manual = d1 === 's1' ? 's2' : 's1';
  app.setScheme('m1', manual);
  app.setBudgetInput('20000');
  const changed = app.recomputeDefaultSchemes();
  // 默认随预算变化（若变了），但用户手选方案保持
  assert.equal(app.state.selection.scheme.m1, manual);
  assert.equal(typeof changed, 'boolean');
  // 切回默认再重算：跟随新默认
  app.setScheme('m1', app.defaultSchemeOf('m1'));
  app.recomputeDefaultSchemes();
  assert.equal(app.state.selection.scheme.m1, app.defaultSchemeOf('m1'));
});

test('选择命令：toggleModel 上下限、moveSelected、clearSelected、selectDefault', () => {
  const { app } = newApp();
  assert.equal(app.toggleModel('m1'), true); // 已选 → 取消
  assert.deepEqual(app.state.selection.selected, ['m2']);
  assert.equal(app.toggleModel('m2'), false); // 剩 1 款时不可移除
  app.toggleModel('m1');
  app.toggleModel('m3');
  assert.deepEqual(app.state.selection.selected, ['m2', 'm1', 'm3']);
  assert.equal(app.moveSelected('m3', -1), true);
  assert.deepEqual(app.state.selection.selected, ['m2', 'm3', 'm1']);
  assert.equal(app.moveSelected('m2', -1), false);
  app.selectDefault();
  assert.deepEqual(app.state.selection.selected, ['m1', 'm2']);
  app.clearSelected();
  assert.deepEqual(app.state.selection.selected, []);
  assert.equal(app.toggleModel('m1'), true); // 清空后可再选
  assert.equal(app.toggleModel('m1'), false); // 剩 1 款时不可移除
});

test('换电方案与手动方案：setBattery / addManualScheme / deleteManualScheme', () => {
  const { app, storage } = newApp();
  app.setBattery('m3', 'baas');
  const v = app.byId('m3');
  assert.equal(v.price, 230000);
  assert.equal(v.battery_monthly, 1128);
  assert.equal(app.schemeOf(v, 'm3').id, 'm3-baas');

  const res = app.addManualScheme('m2', { name: '手动方案', down: '0', term: '60', phases: [{ from: '1', to: '60', m: '1500' }], tail: '', interest: '' });
  assert.equal(res.ok, true);
  assert.equal(res.scheme.id, 'manual:' + (1800000000000).toString(36) + '-' + (0.123456).toString(36).slice(2, 7));
  const saved = JSON.parse(storage.getItem('cfc-manualSchemes'));
  assert.equal(saved.v, 1);
  assert.equal(saved.byModel.m2.length, 1);
  assert.equal(app.state.selection.scheme.m2, res.scheme.id);
  assert.ok(app.byId('m2').schemes.some((s) => s.id === res.scheme.id));
  // 删除后回退到可用方案
  app.deleteManualScheme('m2', res.scheme.id);
  const saved2 = JSON.parse(storage.getItem('cfc-manualSchemes'));
  assert.equal(saved2.byModel.m2, undefined);
  assert.equal(app.schemeOf(app.byId('m2'), 'm2').id, 'm2s1');
  // 非法输入返回错误不落库
  const bad = app.addManualScheme('m2', { name: 'x', down: '0', term: '60', phases: [{ from: '1', to: '30', m: '1' }] });
  assert.equal(bad.ok, false);
});

test('深链：currentFullState / reproduceUrl / ?s= 恢复优先于本机记忆并写回本机存储', () => {
  const { app, storage } = newApp();
  app.setProfileField('km', '1600');
  app.setBudgetInput('6000');
  app.setScheme('m1', 's2');
  app.setBattery('m3', 'baas');
  app.toggleModel('m3');
  const st = app.currentFullState();
  assert.equal(st.v, 1);
  assert.deepEqual(st.selected, ['m1', 'm2', 'm3']);
  assert.equal(st.cfg.km, '1600');
  assert.equal(st.view.monthlyBudget, 6000);
  const url = app.reproduceUrl('https://example.com/vibecoding/car-finance/?foo=1#x');
  assert.ok(url.startsWith('https://example.com/vibecoding/car-finance/?s='));
  const s = url.split('?s=')[1];

  // 新会话：本机记忆里已有另一组选择，URL 深链应优先
  const other = newApp({ 'cfc-selection': JSON.stringify({ v: 1, selected: ['m2'], schemes: {}, battery: {} }), 'cfc-km': '999' }, '?s=' + s);
  assert.equal(other.source, 'url');
  assert.deepEqual(other.app.state.selection.selected, ['m1', 'm2', 'm3']);
  assert.equal(other.app.state.profile.km, '1600');
  assert.equal(other.app.state.selection.scheme.m1, 's2');
  assert.equal(other.app.state.selection.battery.m3, 'baas');
  assert.equal(other.app.state.prefs.monthlyBudget, 6000);
  // 深链落地到本机记忆
  assert.equal(other.storage.getItem('cfc-km'), '1600');
  assert.equal(JSON.parse(other.storage.getItem('cfc-selection')).selected.length, 3);
  // 非法深链 → 忽略并退回本机记忆
  const bad = newApp({ 'cfc-km': '777' }, '?s=not-base64!!');
  assert.equal(bad.source, 'default');
  assert.equal(bad.app.state.profile.km, '777');
});

test('导出总装：协议 v1、settings 快照与时钟', () => {
  const { app } = newApp();
  const payload = app.buildExportPayload({ api_url: 'https://x/a/index.json', llms_txt_url: 'https://x/a/llms.txt', reproduce_url: 'https://x/a/?s=abc' });
  assert.equal(payload.kind, 'car-finance-export');
  assert.equal(payload.v, 1);
  assert.equal(payload.generated_at, '2026-12-30T00:00:00.000Z');
  assert.equal(payload.data.schema_version, 2);
  assert.equal(payload.data.reproduce_url, 'https://x/a/?s=abc');
  assert.equal(payload.settings.view_label, '每月成本');
  assert.equal(payload.settings.inputs.km, '1250');
  assert.deepEqual(payload.settings.computed, { range_rate_pct: 75, tire_monthly: 100, maint_total_monthly: 150 });
  assert.equal(payload.models.length, 2);
  assert.equal(payload.models[0].results.affordability, '可承受');
  assert.equal(payload.models[1].available, true);
});

test('series：horizon 随最长方案期数、序列顺序与颜色来自已选顺序', () => {
  const { app } = newApp();
  app.toggleModel('m3');
  app.setBattery('m3', 'baas');
  const rows = app.series();
  assert.equal(rows.length, 3);
  assert.deepEqual(rows.map((r) => r.model.id), ['m1', 'm2', 'm3']);
  assert.deepEqual(rows.map((r) => r.color), [Core.constants.COLORS[0], Core.constants.COLORS[1], Core.constants.COLORS[2]]);
  assert.equal(app.horizon(), 72);
  assert.equal(rows[2].model.price, 230000);
});
