/* car-finance 应用层（状态 + 命令 + 持久化 + 深链），不依赖 DOM；页面与将来的其它界面共用
 *
 * 职责：
 *   - 持有 store：profile（用户输入）/ selection（已选车型、方案、电池方案、手动方案）/ prefs（视图与偏好）
 *   - 通过注入的 adapter 做持久化（storage）、深链编解码（codec）、时钟与随机 id（clock）
 *   - 组装纯核心（CarFinanceCore）的计算结果，提供 series / 默认方案等派生方法
 *   - 不读写 DOM、不生成 HTML；页面只调用这里的方法并渲染结果
 * UMD：浏览器挂 window.CarFinanceApp；Node require() 可直接 createApp({ raw, storage, codec, clock }) 测试。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./car-finance-core.js'));
  else root.CarFinanceApp = factory(root.CarFinanceCore);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Core) {
  'use strict';

  function defaultClock() {
    function d() { return new Date(); }
    return {
      today: function () { var x = d(); return x.getFullYear() + '-' + Core.util.pad2(x.getMonth() + 1) + '-' + Core.util.pad2(x.getDate()); },
      timestamp: function () { return d().getTime(); },
      random: function () { return Math.random(); },
      isoNow: function () { return d().toISOString(); }
    };
  }

  function queryParam(search, name) {
    var s = String(search || '').replace(/^\?/, '');
    if (!s) return null;
    var parts = s.split('&');
    for (var i = 0; i < parts.length; i++) {
      var eq = parts[i].indexOf('=');
      var k = decodeURIComponent(eq < 0 ? parts[i] : parts[i].slice(0, eq));
      if (k !== name) continue;
      var v = eq < 0 ? '' : parts[i].slice(eq + 1);
      return decodeURIComponent(v.replace(/\+/g, ' '));
    }
    return null;
  }

  function createApp(options) {
    options = options || {};
    var raw = options.raw;
    var storage = options.storage;
    var codec = options.codec;
    var clock = options.clock || defaultClock();
    var compareText = options.compareText || function (a, b) { return String(a).localeCompare(String(b)); };
    var C = Core.constants;
    var catalog = Core.catalog.createCatalog(raw);

    var state = {
      profile: Core.profile.defaults(),
      selection: { selected: [], scheme: {}, battery: {}, manualByModel: {} },
      prefs: { view: 'monthly', scale: 'seg', insMode: 'annual', monthlyBudget: C.DEFAULT_MONTHLY_BUDGET, totalBudget: C.DEFAULT_TOTAL_BUDGET, showExpect: true, resRate: C.DEFAULT_RES_RATE }
    };
    var defaultScheme = {};
    var horizon = C.DEFAULT_HORIZON;
    var initialSource = 'default';

    // ---------- 存储适配（注入 storage：localStorage 兼容对象） ----------
    function rawGet(k) { try { return storage.getItem(k); } catch (e) { return null; } }
    function rawSet(k, v) { try { storage.setItem(k, String(v)); return true; } catch (e) { return false; } }
    function rawRemove(k) { try { storage.removeItem(k); } catch (e) {} }
    function lsGet(k) { var s = rawGet(k); if (s == null) return null; try { return JSON.parse(s); } catch (e) { return null; } }
    function lsSet(k, v) { return rawSet(k, JSON.stringify(v)); }

    function manualOpts() {
      return {
        today: clock.today(),
        newId: function () { return C.MANUAL_PREFIX + clock.timestamp().toString(36) + '-' + clock.random().toString(36).slice(2, 7); }
      };
    }

    // ---------- 领域辅助（组合纯核心 + 当前选择） ----------
    function rawById(id) { return catalog.rawById(id); }
    function getManualSchemes(id) { return state.selection.manualByModel[id] || []; }
    function viewOf(m) { return Core.schemes.resolveModel(m, state.selection.battery[m.id], getManualSchemes(m.id)); }
    function byId(id) { var m = rawById(id); return m ? viewOf(m) : undefined; }
    function schemeOf(m, id) {
      var list = (m && m.schemes) || [];
      if (!list.length) return null;
      return list.find(function (s) { return s.id === state.selection.scheme[id]; })
        || list.find(function (s) { return s.id === defaultScheme[id]; })
        || list[0] || null;
    }
    function defaultIds() { return Core.catalog.defaultIds(catalog, compareText); }
    function costInputs() { return Core.profile.costInputs(state.profile, state.prefs.insMode); }
    function budget() { return Core.budget.budgetState(state.profile); }
    function currentBudget() { return state.prefs.view === 'monthly' ? state.prefs.monthlyBudget : state.prefs.totalBudget; }
    function pickDefaultSchemeFor(m) { return Core.schemes.pickDefaultScheme(m, costInputs(), budget()); }

    function initDefaultSchemes() {
      catalog.models.forEach(function (m) {
        var ds = pickDefaultSchemeFor(viewOf(m));
        defaultScheme[m.id] = ds ? ds.id : null;
        state.selection.scheme[m.id] = defaultScheme[m.id];
      });
    }
    function refreshDefaultScheme(id) {
      var rawM = rawById(id);
      var ds = rawM ? pickDefaultSchemeFor(viewOf(rawM)) : null;
      defaultScheme[id] = ds ? ds.id : null;
      return defaultScheme[id];
    }
    // 预算 / 固定开销等输入变化后重算默认方案：当前方案等于旧默认（用户没手动改过）的车型跟随新默认
    function recomputeDefaultSchemes() {
      var selectedChanged = false;
      catalog.models.forEach(function (m) {
        var v = viewOf(m);
        var ds = v.schemes && v.schemes.length ? pickDefaultSchemeFor(v) : null;
        var next = ds ? ds.id : null;
        var prev = defaultScheme[m.id];
        if (next !== prev) {
          var cur = state.selection.scheme[m.id];
          if (cur == null || cur === prev) {
            state.selection.scheme[m.id] = next;
            if (state.selection.selected.indexOf(m.id) >= 0) selectedChanged = true;
          }
          defaultScheme[m.id] = next;
        }
      });
      return selectedChanged;
    }

    // ---------- 持久化（格式与旧版页面脚本逐字段一致：cfc-* 键、cfc-view v1、cfc-selection v1、cfc-manualSchemes v1） ----------
    function saveCfg() {
      C.CFG_KEYS.forEach(function (k) {
        var v = state.profile[k];
        rawSet('cfc-' + k, typeof v === 'boolean' ? v : String(v));
      });
    }
    function snapshotProfile() { return Core.profile.snapshot(state.profile); }
    function loadProfileIntoState() {
      C.CFG_KEYS.forEach(function (k) {
        var v = rawGet('cfc-' + k);
        if (v === null) return;
        state.profile[k] = typeof C.PROFILE_DEFAULTS[k] === 'boolean' ? (v === 'true') : v;
      });
      // 大区 ↔ 省份联动：本地存了合法省份就以省份为准反推大区；否则取已存大区（不合法则默认大区）的第一个省份
      var savedProv = rawGet('cfc-province');
      var p = Core.util.provinceOf(savedProv);
      var hasArea = C.PROVINCES.some(function (x) { return x.area === state.profile.area; });
      var areaKey = p ? p.area : (hasArea ? state.profile.area : C.DEFAULT_AREA);
      state.profile.area = areaKey;
      var list = C.PROVINCES.filter(function (x) { return x.area === areaKey; });
      state.profile.province = p ? p.id : (list[0] ? list[0].id : '');
      // 首次打开且没有保存过 chargeCond 时，按已保存的家停车 / 电价推断
      if (rawGet('cfc-chargeCond') === null) {
        var pv = Number(state.profile.parkHome) || 0, ev = Number(state.profile.elec);
        state.profile.chargeCond = pv === 0 ? 'none' : ([0.35, 0.6].indexOf(ev) >= 0 ? 'home' : 'nocharge');
      }
    }
    function restoreViewState() {
      var savedInsMode = rawGet('cfc-insMode');
      if (savedInsMode === 'annual' || savedInsMode === 'monthly') state.prefs.insMode = savedInsMode;
      var saved = lsGet(C.LS_VIEW);
      if (!Core.util.isPlainObj(saved) || saved.v !== 1) return;
      if (['monthly', 'cumulative', 'net'].indexOf(saved.view) >= 0) state.prefs.view = saved.view;
      if (['linear', 'seg', 'log'].indexOf(saved.scale) >= 0) state.prefs.scale = saved.scale;
      ['monthlyBudget', 'totalBudget'].forEach(function (k) { var x = Number(saved[k]); if (Number.isFinite(x) && x >= 0) state.prefs[k] = Math.round(x); });
      if (typeof saved.showExpect === 'boolean') state.prefs.showExpect = saved.showExpect;
    }
    function saveViewState() {
      lsSet(C.LS_VIEW, { v: 1, view: state.prefs.view, scale: state.prefs.scale, monthlyBudget: state.prefs.monthlyBudget, totalBudget: state.prefs.totalBudget, showExpect: state.prefs.showExpect });
    }
    function restoreResRate() {
      var v = rawGet('cfc-resRate');
      if (v === null || v === '') return;
      var r = Number(v);
      if (Number.isNaN(r) || r < 0 || r > 100) return;
      state.prefs.resRate = r;
    }
    function loadManualStore() {
      var saved = lsGet(C.LS_MANUAL);
      var out = {};
      if (Core.util.isPlainObj(saved) && saved.v === 1 && Core.util.isPlainObj(saved.byModel)) {
        Object.keys(saved.byModel).forEach(function (mid) {
          var arr = saved.byModel[mid];
          if (!Array.isArray(arr)) return;
          var list = arr.map(function (x) { return Core.schemes.normalizeManualScheme(x, manualOpts()); }).filter(Boolean).slice(0, 20);
          if (list.length) out[mid] = list;
        });
      }
      return out;
    }
    function saveManualStore() { lsSet(C.LS_MANUAL, { v: 1, byModel: state.selection.manualByModel }); }

    // includeDefaults=false：本机记忆只保存用户明确选过的方案（与当前默认不同）；true：?s= 复核链接保存全部当前方案
    function snapshotSelection(includeDefaults) {
      var schemes = {}, battery = {};
      var sel = state.selection;
      sel.selected.forEach(function (id) {
        var sid = sel.scheme[id];
        if (sid != null && (includeDefaults || sid !== defaultScheme[id])) schemes[id] = sid;
        if (sel.battery[id] != null) battery[id] = sel.battery[id];
      });
      return { v: 1, selected: sel.selected.slice(), schemes: schemes, battery: battery };
    }
    function saveSelectionState() { lsSet(C.LS_SELECTION, snapshotSelection(false)); }
    function restoreSelection(saved) {
      if (!Core.util.isPlainObj(saved) || saved.v !== 1 || !Array.isArray(saved.selected)) return false;
      var ids = [];
      saved.selected.forEach(function (id) { if (typeof id === 'string' && rawById(id) && ids.indexOf(id) < 0 && ids.length < 10) ids.push(id); });
      if (saved.selected.length && !ids.length) return false; // 旧车型全部失效 → 回退默认
      state.selection.battery = {};
      if (Core.util.isPlainObj(saved.battery)) ids.forEach(function (id) {
        var rawM = rawById(id);
        var modes = (rawM && rawM.battery_modes) || [];
        var b = saved.battery[id];
        if (modes.length && modes.some(function (x) { return x.id === b; })) state.selection.battery[id] = b;
      });
      state.selection.selected = ids;
      state.selection.scheme = {};
      ids.forEach(function (id) {
        var v = viewOf(rawById(id));
        var avail = v.schemes || [];
        var wanted = Core.util.isPlainObj(saved.schemes) ? saved.schemes[id] : null;
        var pick = avail.find(function (s) { return s.id === wanted; })
          || avail.find(function (s) { return s.id === defaultScheme[id]; })
          || avail[0] || null;
        state.selection.scheme[id] = pick ? pick.id : null;
      });
      return true;
    }
    function applyViewFields(v) {
      if (!Core.util.isPlainObj(v)) return;
      var p = state.prefs;
      if (['monthly', 'cumulative', 'net'].indexOf(v.view) >= 0) p.view = v.view;
      if (['linear', 'seg', 'log'].indexOf(v.scale) >= 0) p.scale = v.scale;
      if (v.insMode === 'annual' || v.insMode === 'monthly') { p.insMode = v.insMode; rawSet('cfc-insMode', p.insMode); }
      ['monthlyBudget', 'totalBudget'].forEach(function (k) { var x = Number(v[k]); if (Number.isFinite(x) && x >= 0) p[k] = Math.round(x); });
      if (typeof v.showExpect === 'boolean') p.showExpect = v.showExpect;
      if (v.resRate != null) {
        var r = Number(v.resRate);
        if (Number.isFinite(r) && r >= 0 && r <= 100) { p.resRate = r; rawSet('cfc-resRate', String(r)); }
      }
    }
    function applyCfgSnapshot(cfgObj) {
      if (!Core.util.isPlainObj(cfgObj)) return;
      C.CFG_KEYS.forEach(function (k) {
        if (!(k in cfgObj) || k === 'province') return;
        var isBool = typeof C.PROFILE_DEFAULTS[k] === 'boolean';
        var val = isBool ? !!cfgObj[k] : String(cfgObj[k] == null ? '' : cfgObj[k]).slice(0, 32);
        state.profile[k] = val;
        rawSet('cfc-' + k, isBool ? val : val);
      });
      var p = Core.util.provinceOf(String(cfgObj.province || ''));
      var curArea = state.profile.area;
      var hasCfgArea = C.PROVINCES.some(function (x) { return x.area === String(cfgObj.area); });
      var hasCurArea = C.PROVINCES.some(function (x) { return x.area === curArea; });
      var areaKey = p ? p.area : (hasCfgArea ? String(cfgObj.area) : (hasCurArea ? curArea : C.DEFAULT_AREA));
      state.profile.area = areaKey;
      var list = C.PROVINCES.filter(function (x) { return x.area === areaKey; });
      var provId = p ? p.id : (list[0] ? list[0].id : '');
      state.profile.province = provId;
      rawSet('cfc-province', provId);
    }
    function currentFullState() {
      return Core.deeplink.buildFullState(snapshotSelection(true), state.selection.manualByModel, snapshotProfile(), state.prefs);
    }
    function encodeStateParam() { return codec.encode(JSON.stringify(currentFullState())); }
    function decodeStateParam(str) {
      try { var obj = JSON.parse(codec.decode(str)); return Core.deeplink.isValid(obj) ? obj : null; } catch (e) { return null; }
    }
    // 复核深链：在给定的页面地址上去掉 query / hash 后附加 ?s=
    function reproduceUrl(baseHref) {
      var base = String(baseHref || '').split('#')[0].split('?')[0];
      var s = encodeStateParam();
      return s ? base + '?s=' + s : base;
    }

    // ---------- 启动：清理旧键 → 恢复 profile / 视图 / 残值率 / 手动方案 → 默认方案 → 深链或本机记忆优先 ----------
    function restoreInitialState(search) {
      var sParam = queryParam(search, 's');
      var urlState = sParam ? decodeStateParam(sParam) : null;
      if (urlState) {
        if (Core.util.isPlainObj(urlState.manualByModel)) {
          Object.keys(urlState.manualByModel).forEach(function (mid) {
            var arr = Array.isArray(urlState.manualByModel[mid])
              ? urlState.manualByModel[mid].map(function (x) { return Core.schemes.normalizeManualScheme(x, manualOpts()); }).filter(Boolean).slice(0, 20)
              : [];
            if (arr.length) state.selection.manualByModel[mid] = arr;
          });
        }
        applyCfgSnapshot(urlState.cfg);
        // 深链的固定开销 / 预算输入已覆盖：按深链输入重算默认方案，避免之后的输入变化把深链默认方案误判为手动选择
        initDefaultSchemes();
        applyViewFields(urlState.view);
        if (restoreSelection(urlState)) initialSource = 'url';
        // 深链状态落地到本机记忆，刷新后仍保留
        saveManualStore();
        saveSelectionState();
        saveViewState();
      } else {
        var savedSel = lsGet(C.LS_SELECTION);
        if (savedSel && restoreSelection(savedSel)) initialSource = 'saved';
      }
      return initialSource;
    }
    function init(search) {
      C.STALE_KEYS.forEach(function (k) { rawRemove('cfc-' + k); });
      loadProfileIntoState();
      restoreViewState();
      restoreResRate();
      var loadedManual = loadManualStore();
      var manualTarget = state.selection.manualByModel;
      Object.keys(manualTarget).forEach(function (k) { delete manualTarget[k]; });
      Object.keys(loadedManual).forEach(function (k) { manualTarget[k] = loadedManual[k]; });
      state.selection.selected = defaultIds();
      initDefaultSchemes();
      return restoreInitialState(search);
    }

    // ---------- 派生（页面 / 导出调用） ----------
    function series() {
      var c = costInputs();
      var entries = state.selection.selected.map(function (id, i) {
        var m = byId(id);
        var sc = m ? schemeOf(m, id) : null;
        return (m && sc) ? { model: m, scheme: sc, color: C.COLORS[i] } : null;
      }).filter(Boolean);
      var out = Core.finance.computeSeries(entries, c, state.prefs.resRate, C.COLORS);
      horizon = out.horizon;
      return out.rows;
    }
    function currentHorizon() { return horizon; }
    // 导出 JSON（协议 v1）：页面负责传绝对 URL 与复核链接
    function buildExportPayload(urls) {
      var c = costInputs(), bs = budget();
      var xs = series();
      var xMap = new Map(xs.map(function (x) { return [x.model.id, x]; }));
      var entries = state.selection.selected.map(function (id) {
        var rawModel = catalog.rawById(id), m = byId(id), sc = schemeOf(m, id);
        return { rawModel: rawModel, model: m, scheme: sc, seriesItem: xMap.get(id) || null };
      });
      var settings = Core.export.buildExportSettings(snapshotProfile(), state.prefs, currentBudget(), c, bs);
      return Core.export.buildExportPayload({
        catalog: catalog,
        header: { api_url: urls.api_url, llms_txt_url: urls.llms_txt_url, reproduce_url: urls.reproduce_url },
        generatedAt: clock.isoNow(), settings: settings, entries: entries, c: c, bs: bs
      });
    }

    // ---------- 命令（改状态；页面按需调用持久化方法） ----------
    function setProfileField(key, value) {
      if (!(key in C.PROFILE_DEFAULTS)) return;
      state.profile[key] = typeof C.PROFILE_DEFAULTS[key] === 'boolean' ? !!value : String(value == null ? '' : value);
    }
    // 切换大区：省份取该大区第一个（与原 fillProvinceOptions(area, null) 一致）
    function setArea(areaKey) {
      if (!C.PROVINCES.some(function (p) { return p.area === areaKey; })) areaKey = C.DEFAULT_AREA;
      state.profile.area = areaKey;
      var list = C.PROVINCES.filter(function (p) { return p.area === areaKey; });
      if (list.length) state.profile.province = list[0].id;
    }
    function setView(v) {
      var cur = currentBudget();
      if (state.prefs.view === 'monthly') state.prefs.monthlyBudget = cur; else state.prefs.totalBudget = cur;
      state.prefs.view = v;
    }
    // 首屏 ?view= 覆盖：等价原 syncViewUi 里对 state.view 的赋值（不改预算）
    function applyInitialView(v) { state.prefs.view = v; }
    function setScale(scale) { state.prefs.scale = scale; }
    function setInsMode(mode) { state.prefs.insMode = mode; rawSet('cfc-insMode', mode); }
    function setResRate(rawValue) { state.prefs.resRate = Number(rawValue) || 0; rawSet('cfc-resRate', rawValue); }
    function setBudgetInput(rawValue) {
      var v = Number(rawValue) || 0;
      if (state.prefs.view === 'monthly') state.prefs.monthlyBudget = v; else state.prefs.totalBudget = v;
    }
    function toggleShowExpect() { state.prefs.showExpect = !state.prefs.showExpect; }
    function toggleModel(id) {
      var sel = state.selection.selected;
      if (sel.indexOf(id) >= 0) {
        if (sel.length <= 1) return false;
        state.selection.selected = sel.filter(function (x) { return x !== id; });
      } else {
        if (sel.length >= 10) return false;
        sel.push(id);
      }
      return true;
    }
    function moveSelected(id, dir) {
      var sel = state.selection.selected;
      var i = sel.indexOf(id), j = i + dir;
      if (i < 0 || j < 0 || j >= sel.length) return false;
      var t = sel[i]; sel[i] = sel[j]; sel[j] = t;
      return true;
    }
    function clearSelected() { state.selection.selected = []; }
    function selectDefault() {
      state.selection.selected = defaultIds();
      state.selection.battery = {};
      catalog.models.forEach(function (m) {
        var ds = pickDefaultSchemeFor(viewOf(m));
        defaultScheme[m.id] = ds ? ds.id : null;
      });
      state.selection.selected.forEach(function (id) { state.selection.scheme[id] = defaultScheme[id]; });
    }
    function buildManualScheme(rawInput) { return Core.schemes.buildManualScheme(rawInput, manualOpts()); }
    function normalizeManualScheme(rawInput) { return Core.schemes.normalizeManualScheme(rawInput, manualOpts()); }
    function addManualScheme(modelId, rawInput) {
      var res = buildManualScheme(rawInput);
      if (!res.ok) return res;
      var byModel = state.selection.manualByModel;
      var list = (byModel[modelId] || []).slice();
      var idx = list.findIndex(function (x) { return x.id === res.scheme.id; });
      if (idx >= 0) list[idx] = res.scheme; else list.push(res.scheme);
      byModel[modelId] = list;
      saveManualStore();
      refreshDefaultScheme(modelId);
      state.selection.scheme[modelId] = res.scheme.id;
      return res;
    }
    function deleteManualScheme(modelId, schemeId) {
      var byModel = state.selection.manualByModel;
      var list = getManualSchemes(modelId);
      var next = list.filter(function (x) { return x.id !== schemeId; });
      if (!next.length) delete byModel[modelId]; else byModel[modelId] = next;
      saveManualStore();
      refreshDefaultScheme(modelId);
      var avail = (viewOf(rawById(modelId)).schemes) || [];
      if (!avail.some(function (s) { return s.id === state.selection.scheme[modelId]; })) {
        state.selection.scheme[modelId] = avail.some(function (s) { return s.id === defaultScheme[modelId]; })
          ? defaultScheme[modelId] : (avail[0] ? avail[0].id : null);
      }
    }
    function setScheme(modelId, schemeId) { state.selection.scheme[modelId] = schemeId; }
    function setBattery(modelId, batteryId) { state.selection.battery[modelId] = batteryId; }

    return {
      catalog: catalog,
      state: state,
      init: init,
      // 存储
      saveCfg: saveCfg,
      saveViewState: saveViewState,
      saveSelectionState: saveSelectionState,
      saveManualStore: saveManualStore,
      snapshotProfile: snapshotProfile,
      snapshotSelection: snapshotSelection,
      currentFullState: currentFullState,
      encodeStateParam: encodeStateParam,
      decodeStateParam: decodeStateParam,
      reproduceUrl: reproduceUrl,
      // 领域
      rawById: rawById,
      getManualSchemes: getManualSchemes,
      viewOf: viewOf,
      byId: byId,
      schemeOf: schemeOf,
      defaultSchemeOf: function (id) { return defaultScheme[id]; },
      defaultIds: defaultIds,
      costInputs: costInputs,
      budget: budget,
      currentBudget: currentBudget,
      initDefaultSchemes: initDefaultSchemes,
      refreshDefaultScheme: refreshDefaultScheme,
      recomputeDefaultSchemes: recomputeDefaultSchemes,
      series: series,
      horizon: currentHorizon,
      buildExportPayload: buildExportPayload,
      // 命令
      setProfileField: setProfileField,
      setArea: setArea,
      setView: setView,
      applyInitialView: applyInitialView,
      setScale: setScale,
      setInsMode: setInsMode,
      setResRate: setResRate,
      setBudgetInput: setBudgetInput,
      toggleShowExpect: toggleShowExpect,
      toggleModel: toggleModel,
      moveSelected: moveSelected,
      clearSelected: clearSelected,
      selectDefault: selectDefault,
      buildManualScheme: buildManualScheme,
      normalizeManualScheme: normalizeManualScheme,
      addManualScheme: addManualScheme,
      deleteManualScheme: deleteManualScheme,
      setScheme: setScheme,
      setBattery: setBattery
    };
  }

  return { createApp: createApp };
});
