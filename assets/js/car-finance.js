(() => {
'use strict';
const DATA = JSON.parse(document.getElementById('scheme-data').textContent);
const COLORS = ['#2563eb','#f59e0b','#10b981','#8b5cf6','#ec4899','#06b6d4','#f97316','#6366f1','#14b8a6','#e11d48'];
const BASE_MONTHS = 60;
let HORIZON = 72;
const CFG_KEYS = ['parkHome','parkWork','misc','km','elec','maint','incTax','incIns'];
// 各价位畅销代表车型：初始选中与「默认」按钮共用 defaultIds()，
// 按 DATA.models 的 sales 字段在 PRICE_TIERS 四个价位档各选销量最高车系（档内最低价在售配置）；销量随手动刷新更新，网页端不实时获取
const PRICE_TIERS = [[10,15],[15,20],[20,25],[25,999]];
function defaultIds() {
  return PRICE_TIERS.map(([lo, hi]) => {
    const tier = DATA.models.filter(m => m.price >= lo * 10000 && m.price < hi * 10000);
    const groups = new Map();
    tier.forEach(m => {
      const key = m.brand + '|' + m.series;
      const g = groups.get(key) || { sales: 0, items: [] };
      g.sales = Math.max(g.sales, m.sales || 0);
      g.items.push(m);
      groups.set(key, g);
    });
    const ranked = [...groups.values()].filter(g => g.sales > 0)
      .sort((a, b) => b.sales - a.sales || Math.min(...a.items.map(x => x.price)) - Math.min(...b.items.map(x => x.price)));
    if (!ranked.length) return null;
    return ranked[0].items.sort((a, b) => a.price - b.price)[0].id;
  }).filter(Boolean);
}
const state = { selected: defaultIds(), scheme: {}, resRate: {}, globalResRate: null, view: 'monthly', budget: 5000, monthlyBudget: 5000, cumCustom: false, pinMonth: null, brandFilter: '全部' };
DATA.models.forEach(m => { state.scheme[m.id] = m.schemes[0].id; state.resRate[m.id] = m.res_default; });
const byId = id => DATA.models.find(m => m.id === id);
const nonEV = m => !!m.powertrain && m.powertrain !== '纯电';
const needsNoEnergy = m => nonEV(m) || !m.cltc;
const fmt = n => Math.round(n).toLocaleString('zh-CN');
const yuan = n => '¥' + fmt(n);
const cfg = () => {
  const num = k => Number(document.getElementById(k).value) || 0;
  return { parkHome:num('parkHome'), parkWork:num('parkWork'), misc:num('misc'), km:num('km'), elec:num('elec'), maint:num('maint'),
           incTax:document.getElementById('incTax').checked, incIns:document.getElementById('incIns').checked };
};
function linkTitle(url) {
  if (url.includes('tesla.cn/support')) return '特斯拉官网金融页';
  if (url.includes('tesla.cn/financing-calculator')) return '特斯拉官网金融计算器';
  if (url.includes('tesla.cn')) return '特斯拉官网';
  if (url.includes('xiaomiev.com/car-config')) return '小米汽车官网参数页';
  if (url.includes('xiaomiev.com')) return '小米汽车官网';
  if (url.includes('airstarfinance.net')) return '小米汽车金融试算器';
  if (url.includes('lixiang.com/help')) return '理想官网金融页';
  if (url.includes('lixiang.com/mall/one/calc.html')) return '理想官网金融试算器';
  if (url.includes('lixiang.com')) return '理想官网';
  if (url.includes('xiaopeng.com/finance')) return '小鹏官网金融页';
  if (url.includes('xiaopeng.com')) return '小鹏官网参数页';
  if (url.includes('leapmotor.com') || url.includes('leapmotor.cn')) return url.includes('parameter-pk') ? '零跑官网参数页' : '零跑官网';
  if (url.includes('zeekrlife.com/finance')) return '极氪官网金融计算器';
  if (url.includes('zeekrlife.com') || url.includes('zeekr.com')) return '极氪官网';
  if (url.includes('nio.cn') || url.includes('nio.com')) return '蔚来官网';
  if (url.includes('onvo.cn')) return '乐道官网';
  if (url.includes('hima.auto/wenjie/financing-calculator')) return '鸿蒙智行金融计算器';
  if (url.includes('hima.auto') || url.includes('aito.auto')) return '鸿蒙智行官网';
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
// 顶部「默认残值率」只存 cfc-resRate（用户改过才写入）；载入时恢复到全部车型
(function restoreResRate() {
  let v = null;
  try { v = localStorage.getItem('cfc-resRate'); } catch (e) {}
  if (v === null || v === '') return;
  const r = Number(v);
  if (Number.isNaN(r) || r < 0 || r > 100) return;
  state.globalResRate = r;
  document.getElementById('resRate').value = v;
  DATA.models.forEach(m => { state.resRate[m.id] = r; });
})();

function monthlyLoan(scheme, m) {
  let v = 0;
  for (const p of scheme.phases) if (m >= p.from && m <= p.to) v = p.m;
  return v;
}
function cashflow(model, scheme, c) {
  const arr = new Array(HORIZON + 1).fill(0);
  const tax = c.incTax ? Math.min(model.price / 1.13 * 0.05, 15000) + 300 : 0;
  const ins1 = c.incIns ? model.price * 0.0289 : 0;
  const insMonth = c.incIns ? model.price * 0.0231 / 12 : 0;
  const energy = needsNoEnergy(model) ? 0 : c.km * (model.cltc / 100) * 1.18 * 1.1 * c.elec;
  arr[0] += scheme.down + tax + ins1;
  for (let m = 1; m <= HORIZON; m++) {
    arr[m] += monthlyLoan(scheme, m) + c.parkHome + c.parkWork + c.misc + c.maint + energy + insMonth;
  }
  if (scheme.tail) arr[scheme.term] += scheme.tail;
  return arr;
}
function series() {
  const c = cfg();
  const maxTerm = Math.max(...state.selected.map(id => {
    const m = byId(id);
    return (m.schemes.find(s => s.id === state.scheme[id]) || m.schemes[0]).term;
  }));
  HORIZON = Math.max(BASE_MONTHS, maxTerm + 12);
  return state.selected.map((id, i) => {
    const m = byId(id), sc = m.schemes.find(s => s.id === state.scheme[id]) || m.schemes[0];
    const cf = cashflow(m, sc, c);
    const cum = []; let sum = 0;
    cf.forEach(v => { sum += v; cum.push(sum); });
    const res = m.price * (state.resRate[id] ?? m.res_default) / 100;
    return { model:m, scheme:sc, color:COLORS[i], cf, cum, res };
  });
}

// 排序：按品牌官方顺序 → 系列（小米 SU7 与 SU7 Ultra 归为同族相邻、YU7 置后，其余按最低价升序）→ 配置价格升序
const BRAND_ORDER = ['特斯拉','小米','理想','小鹏','零跑','极氪','鸿蒙智行'];
const SERIES_PIN = {'小米': ['SU7','SU7 Ultra','YU7']};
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

// 全宽 / 标准宽度切换：默认宽度与站点其它页面一致，主题完全跟随站点顶栏（无页面独立主题按钮）
(function initWidthToggle() {
  const page = document.querySelector('.cfc-page'), btn = document.getElementById('widthBtn');
  if (!page || !btn) return;
  const apply = wide => {
    page.classList.toggle('cfc-wide', wide);
    btn.textContent = wide ? '标准宽度' : '全宽';
    btn.setAttribute('aria-pressed', wide ? 'true' : 'false');
  };
  let wide = false;
  try { wide = localStorage.getItem('cfc-wide') === '1'; } catch (e) {}
  apply(wide);
  btn.onclick = () => {
    wide = !page.classList.contains('cfc-wide');
    apply(wide);
    try { localStorage.setItem('cfc-wide', wide ? '1' : '0'); } catch (e) {}
  };
})();

// 数据过期提示：多数方案活动截止日早于本地当天时显示
(function initStaleNotice() {
  const el = document.getElementById('staleNotice');
  if (!el || !DATA.valid_until) return;
  const d = new Date(), pad = n => String(n).padStart(2, '0');
  const today = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  if (today > DATA.valid_until) {
    el.textContent = `数据快照于 ${DATA.snapshot_date}，多数方案活动截止日 ${DATA.valid_until} 已过，实际方案与价格以品牌官网为准。`;
    el.hidden = false;
  }
})();

function toggleModel(id) {
  if (state.selected.includes(id)) {
    if (state.selected.length <= 1) return;
    state.selected = state.selected.filter(x => x !== id);
  } else {
    if (state.selected.length >= 10) return;
    state.selected.push(id);
    const m = byId(id);
    if (m) state.resRate[id] = state.globalResRate ?? m.res_default;
  }
  renderAll();
}
function renderFilters() {
  const models = DATA.models;
  const brands = ['全部', ...new Set(models.map(m => m.brand))];
  document.getElementById('brandRow').innerHTML = brands.map(b =>
    `<button type="button" class="chip ${state.brandFilter === b ? 'on' : ''}" data-brand="${b}">${b}</button>`).join('');
  document.querySelectorAll('#brandRow .chip').forEach(b => b.onclick = () => {
    state.brandFilter = b.dataset.brand; renderFilters();
  });
  const visible = models.filter(m => state.brandFilter === '全部' || m.brand === state.brandFilter);
  const chipHtml = m => `<button type="button" class="chip ${state.selected.includes(m.id) ? 'selected' : ''}" data-id="${m.id}">${m.model} · ${(m.price/10000).toFixed(2)}万</button>`;
  if (state.brandFilter === '全部') {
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
    const m = byId(id), sc = m.schemes.find(s => s.id === state.scheme[id]) || m.schemes[0];
    const options = m.schemes.map(s => `<option value="${s.id}" ${s.id===sc.id?'selected':''}>${s.name}</option>`).join('');
    const src = linkHtml(sc.source);
    return `<div class="pick">
      <div class="head"><strong><span class="dot" style="background:${COLORS[i]}"></span>${m.brand} ${m.model}</strong><span class="muted">${yuan(m.price)}</span></div>
      <select data-id="${id}">${options}</select>
      <div class="kv"><span>首付 <b>${yuan(sc.down)}</b></span><span>期数 <b>${sc.term}期</b></span>
        <span>月供 <b>${yuan(monthlyLoan(sc,1))}</b></span><span>利息 <b>${sc.interest==null?'未公布':yuan(sc.interest)}</b></span>
        ${sc.tail?`<span>尾款 <b>${yuan(sc.tail)}</b></span>`:''}</div>
      <div class="muted" style="margin-top:4px">${sc.note}</div>
      <div class="resline"><label>残值率 %</label><input type="number" data-res="${id}" value="${state.resRate[id]}" min="0" max="100" step="1">
        <span class="muted">≈ ${yuan(m.price * state.resRate[id] / 100)}</span></div>
      <div class="src">来源：${src} · 采集 ${sc.collected_at} · 截止 ${sc.valid_until} · ${sc.verify_status==='official'?'官方':'媒体转述'}</div>
    </div>`;
  }).join('');
  document.querySelectorAll('#picks select').forEach(sel => sel.onchange = () => {
    state.scheme[sel.dataset.id] = sel.value; renderAll();
  });
  document.querySelectorAll('#picks input[data-res]').forEach(inp => inp.oninput = () => {
    state.resRate[inp.dataset.res] = Number(inp.value) || 0; renderChart(); renderPicksResHint(inp);
  });
}
function renderPicksResHint(inp) {
  const m = byId(inp.dataset.res), hint = inp.parentElement.querySelector('.muted');
  if (hint) hint.textContent = '≈ ' + yuan(m.price * (Number(inp.value) || 0) / 100);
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
function renderChart() {
  const s = series(), isMonthly = state.view === 'monthly';
  const arrs = s.map(x => isMonthly ? x.cf.slice() : x.cum.slice());
  const svg = document.getElementById('chart');
  const W = 1000, H = 380, L = 62, R = 16, T = 20, B = 34, plotH = H - T - B;
  const X = m => L + (W - L - R) * m / HORIZON;

  // 每月成本含第0月首付：若首付远高于月供，使用断轴，避免压扁月供曲线
  const maxAll = Math.max(...arrs.flat(), state.budget, 1000);
  const maxMonthly = Math.max(...arrs.map(a => Math.max(...a.slice(1))), state.budget, 1000);
  const useBreak = isMonthly && maxAll > maxMonthly * 1.5;
  const stepLo = niceStep(maxMonthly, 5);
  const breakLo = Math.ceil(maxMonthly * 1.08 / stepLo) * stepLo;
  const stepHi = niceStep(maxAll, 5);
  const topHi = Math.ceil(maxAll / stepHi) * stepHi;
  const gap = 16, lowerH = plotH * 0.66, upperH = plotH - lowerH - gap;
  const yBreakTop = H - B - lowerH - gap;
  const Y = v => {
    if (!useBreak) return H - B - plotH * v / topHi;
    if (v <= breakLo) return H - B - lowerH * v / breakLo;
    return yBreakTop - upperH * Math.min(1, (v - breakLo) / Math.max(1, topHi - breakLo));
  };
  let g = '<defs>' + s.map((x, i) =>
    `<linearGradient id="grad${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${x.color}" stop-opacity="0.16"/><stop offset="100%" stop-color="${x.color}" stop-opacity="0.01"/></linearGradient>`
  ).join('') + '</defs>';

  if (useBreak) {
    for (let v = 0; v <= breakLo; v += stepLo) {
      const y = Y(v);
      g += `<line x1="${L}" y1="${y.toFixed(1)}" x2="${W-R}" y2="${y.toFixed(1)}" class="grid" stroke-width="1"/>`;
      g += `<text x="${L-8}" y="${(y+4).toFixed(1)}" text-anchor="end" font-size="11" class="tick" font-variant-numeric="tabular-nums">${tickLabel(v)}</text>`;
    }
    for (let v = breakLo + stepHi; v <= topHi; v += stepHi) {
      const y = Y(v);
      g += `<line x1="${L}" y1="${y.toFixed(1)}" x2="${W-R}" y2="${y.toFixed(1)}" class="grid" stroke-width="1"/>`;
      g += `<text x="${L-8}" y="${(y+4).toFixed(1)}" text-anchor="end" font-size="11" class="tick" font-variant-numeric="tabular-nums">${tickLabel(v)}</text>`;
    }
    g += `<line x1="${L}" y1="${yBreakTop}" x2="${L+16}" y2="${yBreakTop+5}" class="brk" stroke-width="1.5"/>`;
    g += `<line x1="${L}" y1="${H-B-lowerH+5}" x2="${L+16}" y2="${H-B-lowerH}" class="brk" stroke-width="1.5"/>`;
    g += `<text x="${L+22}" y="${(yBreakTop+H-B-lowerH)/2+4}" font-size="10" class="brkt">断档 · 第0月首付</text>`;
  } else {
    const step = niceStep(maxAll, 5), top = Math.ceil(maxAll / step) * step;
    for (let v = 0; v <= top; v += step) {
      const y = Y(v);
      g += `<line x1="${L}" y1="${y.toFixed(1)}" x2="${W-R}" y2="${y.toFixed(1)}" class="grid" stroke-width="1"/>`;
      g += `<text x="${L-8}" y="${(y+4).toFixed(1)}" text-anchor="end" font-size="11" class="tick" font-variant-numeric="tabular-nums">${tickLabel(v)}</text>`;
    }
  }
  for (let m = 0; m <= HORIZON; m += 12) {
    g += `<line x1="${X(m)}" y1="${T}" x2="${X(m)}" y2="${H-B}" class="vgrid" stroke-width="1"/>`;
    g += `<text x="${X(m)}" y="${H-B+18}" text-anchor="middle" font-size="11" class="tick">${m === 0 ? '提车' : m + '月'}</text>`;
  }
  if (document.getElementById('showBudget').checked && state.budget > 0) {
    const y = Y(state.budget), label = `${isMonthly ? '月供预期支出' : '全款预期支出'} ${yuan(state.budget)}`;
    const w = label.length * 7 + 18;
    g += `<line x1="${L}" y1="${y.toFixed(1)}" x2="${W-R}" y2="${y.toFixed(1)}" class="limline" stroke-width="1.5" stroke-dasharray="6 5" opacity="0.8"/>`;
    g += `<rect x="${W-R-w}" y="${(y-19).toFixed(1)}" width="${w}" height="17" rx="8.5" class="limbg"/>`;
    g += `<text x="${W-R-9}" y="${(y-7).toFixed(1)}" text-anchor="end" font-size="10.5" class="limtext">${label}</text>`;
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
  if (state.pinMonth !== null) {
    const pm = state.pinMonth, px = X(pm);
    g += `<line x1="${px.toFixed(1)}" y1="${T}" x2="${px.toFixed(1)}" y2="${H-B}" class="pinline" stroke-width="1.3" opacity="0.45"/>`;
    g += `<rect x="${(px-24).toFixed(1)}" y="${T-18}" width="48" height="17" rx="8.5" class="pinbg"/>`;
    g += `<text x="${px.toFixed(1)}" y="${T-6}" text-anchor="middle" font-size="10" class="pintext">第${pm}月</text>`;
    arrs.forEach((a, i) => {
      g += `<circle cx="${px.toFixed(1)}" cy="${Y(a[pm]).toFixed(1)}" r="3.8" style="fill:${s[i].color};stroke:var(--cfc-card)" stroke-width="1.6"/>`;
    });
  }
  g += `<rect id="hit" x="${L}" y="${T}" width="${W-L-R}" height="${plotH}" fill="transparent"/>`;
  g += `<line id="cross" x1="0" y1="${T}" x2="0" y2="${H-B}" class="cross" stroke-width="1" stroke-dasharray="3 3" visibility="hidden"/>`;
  svg.innerHTML = g;

  document.getElementById('legend').innerHTML = s.map((x, i) => {
    const total = x.cum[BASE_MONTHS], over = arrs[i].slice(1, BASE_MONTHS + 1).filter(v => v > state.budget).length;
    return `<span><i style="background:${x.color}"></i>
      ${x.model.brand} ${x.model.model}（${x.scheme.name}）· 5 年 ${yuan(total)}
      ${document.getElementById('showBudget').checked ? ` · ${isMonthly ? '超预期' : '超全款预算'} ${over} 月` : ''}</span>`;
  }).join('');
  const pinPanel = document.getElementById('pinPanel');
  if (state.pinMonth !== null) {
    pinPanel.style.display = 'block';
    document.getElementById('pinTitle').textContent = `已固定标尺 · 第 ${state.pinMonth} 月`;
    document.getElementById('pinItems').innerHTML = s.map((x, i) =>
      `<span class="pinitem"><i style="background:${x.color}"></i>${x.model.model}：<b>${yuan(arrs[i][state.pinMonth])}</b></span>`
    ).join('');
  } else pinPanel.style.display = 'none';
  document.getElementById('chartNote').textContent =
    '单击图表固定 x 轴标尺与当月金额，再次单击同月或点「清除标尺」取消；纵轴以 1k / 1w 为刻度。' +
    '实线＝贷款期内（含月供）｜虚线＋空心点＝已还完车贷（不含月供，衔接处同样平滑）。' +
    `横轴自动延长至第 ${HORIZON} 月，保证每款车还完贷款后至少展示 12 个月的无贷款成本；表内「5 年总支出」仍按前 60 个月统计。` +
    (s.some(x => needsNoEnergy(x.model)) ? '非纯电车型（增程 / 插混等）或电耗未公布的细分版本未计入能源费，其曲线与总支出低于实际花费，仅供金融方案对照。' : '');

  const tip = document.getElementById('tip'), cross = document.getElementById('cross');
  const monthFromEvent = e => {
    const r = svg.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width * W;
    return Math.max(0, Math.min(HORIZON, Math.round((px - L) / (W - L - R) * HORIZON)));
  };
  document.getElementById('hit').onmousemove = e => {
    const m = monthFromEvent(e);
    cross.setAttribute('x1', X(m)); cross.setAttribute('x2', X(m)); cross.setAttribute('visibility','visible');
    tip.innerHTML = `<b>第 ${m} 月</b><br>` + s.map((x,i) =>
      `<span style="color:${x.color}">●</span> ${x.model.model}：${yuan(arrs[i][m])}`).join('<br>');
    tip.style.display = 'block';
    tip.style.left = Math.min(e.clientX + 14, innerWidth - 240) + 'px';
    tip.style.top = Math.min(e.clientY + 14, innerHeight - 140) + 'px';
  };
  document.getElementById('hit').onmouseleave = () => { tip.style.display='none'; cross.setAttribute('visibility','hidden'); };
  document.getElementById('hit').onclick = e => {
    const m = monthFromEvent(e);
    state.pinMonth = state.pinMonth === m ? null : m;
    renderChart();
  };
  renderTables();
}
function buildTable(elId, rows, defs, bestKeys) {
  const bests = {};
  (bestKeys || []).forEach(k => bests[k] = Math.min(...rows.map(r => r[k]).filter(v => typeof v === 'number')));
  let html = '<table><thead><tr><th>参数项</th>' +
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
    const noEnergy = needsNoEnergy(x.model);
    const energy = noEnergy ? 0 : c.km * (x.model.cltc / 100) * 1.18 * 1.1 * c.elec;
    const monthlyFixed = c.parkHome + c.parkWork + c.misc + c.maint + energy + (c.incIns ? x.model.price * 0.0231 / 12 : 0);
    const sc = x.scheme;
    return {
      model: x.model, scheme: sc, color: x.color,
      price: x.model.price, listPrice: x.model.list_price, cltc: x.model.cltc ? x.model.cltc : '未核实', rangeKm: x.model.range_km,
      battery: x.model.battery || '未核实', specUrl: x.model.spec_url || '',
      down: sc.down, term: sc.term, monthly: monthlyLoan(sc, 1), interest: sc.interest, tail: sc.tail,
      upfront: x.cf[0], energy, monthlyFixed, total: x.cum[BASE_MONTHS], res: x.res, net: x.cum[BASE_MONTHS] - x.res,
      over: x.cf.slice(1, BASE_MONTHS + 1).filter(v => v > state.monthlyBudget).length,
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
    ['__group__', '二、政策与权益（以品牌官网金融 / 权益页为准）'],
    ['金融活动有效期', r => v(m(r), 'policy_period'), null],
    ['下订 / 提车截止日', r => v(m(r), 'policy_deadline'), null],
    ['官方首付比例或门槛', r => v(m(r), 'down_rule'), null],
    ['可选贷款期限', r => v(m(r), 'terms'), null],
    ['限时权益内容', r => v(m(r), 'benefits'), null],
    ['权益互斥规则', r => v(m(r), 'exclusive'), null],
    ['合作金融机构', r => v(m(r), 'banks'), null, true],
    ['贴息政策适用说明', r => v(m(r), 'subsidy'), null, true],
    ['__group__', '三、用车成本与限额对照'],
    ['提车一次性（首付+税+上牌+首险）', r => y(r.upfront), 'upfront'],
    ['月均能源费', r => nonEV(r.model) ? `未核实（${r.model.powertrain}含油费，未计入）` : (!r.model.cltc ? '未核实（电耗未公布，未计入）' : y(r.energy)), 'energy'],
    ['月均固定开销（停车+能源+保养+续保）', r => needsNoEnergy(r.model) ? y(r.monthlyFixed) + '（不含能源费）' : y(r.monthlyFixed), 'monthlyFixed'],
    ['5 年总支出（实际花出的钱）', r => y(r.total), 'total'],
    ['残值率 / 5 年后残值估算', r => `${state.resRate[r.model.id]}% · ${y(r.res)}`, null],
    ['5 年净成本（总支出 − 残值）', r => y(r.net), 'net'],
    ['超出月供预期支出的月数', r => r.over + ' 个月', null],
    ['方案来源与核验', r => `${r.note}｜${linkify(r.src)} · ${r.status} · ${r.collected}`, null, true]
  ], ['down', 'monthly', 'interest', 'upfront', 'total', 'net']);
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
    ['CLTC 电耗 kWh/100km', r => r.cltc, 'cltc'],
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
  const prev = state.view;
  state.view = v;
  document.querySelectorAll('[data-view]').forEach(x => x.classList.toggle('on', x.dataset.view === v));
  document.getElementById('budgetLabel').textContent = v === 'cumulative' ? '全款预期支出 ¥' : '月供预期支出 ¥';
  if (v === 'cumulative') {
    if (prev === 'monthly') state.monthlyBudget = state.budget;
    state.cumCustom = false;
    const cum = series().map(x => x.cum[BASE_MONTHS]);
    if (cum.length) state.budget = Math.round(Math.max(...cum) * 0.6 / 1000) * 1000;
  } else {
    state.budget = state.monthlyBudget;
  }
  document.getElementById('budget').value = state.budget;
  renderChart();
}
function renderAll() {
  // 累计视图未手动改过预算时，选择变化后按当前选择重算 60% 默认全款预算（避免空选择残留旧值）
  if (state.view === 'cumulative' && !state.cumCustom) {
    const cum = series().map(x => x.cum[BASE_MONTHS]);
    if (cum.length) {
      state.budget = Math.round(Math.max(...cum) * 0.6 / 1000) * 1000;
      document.getElementById('budget').value = state.budget;
    }
  }
  renderFilters(); renderPicks(); renderChart(); saveCfg();
}

document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => setView(b.dataset.view));
document.getElementById('budget').oninput = e => { state.budget = Number(e.target.value) || 0; if (state.view === 'monthly') state.monthlyBudget = state.budget; else state.cumCustom = true; renderChart(); };
document.getElementById('showBudget').onchange = renderChart;
document.getElementById('pinClear').onclick = () => { state.pinMonth = null; renderChart(); };
document.getElementById('clearSelected').onclick = () => { state.selected = []; state.pinMonth = null; renderAll(); };
document.getElementById('defaultSelected').onclick = () => {
  state.selected = defaultIds();
  state.selected.forEach(id => state.scheme[id] = byId(id).schemes[0].id);
  state.pinMonth = null;
  state.brandFilter = '全部';
  renderAll();
};
document.getElementById('resRate').oninput = e => {
  const v = Number(e.target.value) || 0;
  state.globalResRate = v;
  state.selected.forEach(id => state.resRate[id] = v);
  try { localStorage.setItem('cfc-resRate', e.target.value); } catch (err) {}
  renderPicks(); renderChart();
};
CFG_KEYS.forEach(k => {
  const el = document.getElementById(k);
  el.oninput = el.onchange = () => { renderChart(); saveCfg(); };
});
const qView = new URLSearchParams(location.search).get('view');
renderAll();
if (qView === 'cumulative' || qView === 'monthly') setView(qView);
})();
