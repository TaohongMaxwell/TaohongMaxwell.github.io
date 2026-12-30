/* car-finance 数据访问层（前端「后端」接口客户端）
 * 数据 API：同目录 index.json（Hugo 由 data/car-finance/ 生成，契约见 data/car-finance/schema.json 与
 * _docs/car-finance/02-schema.md「数据 API」）。本文件只负责：请求 / 校验 / 展平 / 排序 / 链接标题映射，
 * 不操作 DOM，可单独迁移到其他项目复用。
 */
(function () {
'use strict';
const API_SCHEMA_VERSION = 2;
// 非数据来源（二手车估值、媒体等页面静态文案用到的站点）的链接标题；
// 数据来源域名来自 meta.source_sites（如 问界官网 / 工信部公告查询）与 brands[].domains / link_label。
const STATIC_LINK_SITES = {
  '12365auto.com': '媒体报道',
  'dongchedi.com': '懂车帝二手车',
  'che168.com': '汽车之家二手车',
  'guazi.com': '瓜子二手车',
  'renrenche.com': '人人车',
  'cada.cn': '中国汽车流通协会',
  'jingzhengu.com': '精真估',
  'che300.com': '车300',
  'sohu.com': '搜狐汽车'
};

class DataLoadError extends Error {
  constructor(message) { super(message); this.name = 'DataLoadError'; }
}

function hostOf(url) {
  try { return new URL(String(url), typeof location !== 'undefined' ? location.href : 'https://example.invalid/').hostname.toLowerCase(); }
  catch (e) { return ''; }
}

// 域名归属判定：hostname 精确相等或子域后缀匹配（防止「evil-tesla.cn」这类子串误命中）
function hostMatches(host, domain) {
  const d = String(domain || '').toLowerCase().replace(/^\.+|\.+$/g, '');
  return !!host && !!d && (host === d || host.endsWith('.' + d));
}

// 构建 linkTitle(url)：按域名长度降序匹配（更具体的子域先匹配）；未命中时回退英文 hostname
function makeLinkTitle(sourceSites, brands) {
  const pairs = [];
  (sourceSites || []).forEach(s => (s.domains || []).forEach(d => pairs.push([String(d).toLowerCase(), s.label])));
  (brands || []).forEach(b => (b.domains || []).forEach(d => pairs.push([String(d).toLowerCase(), b.link_label || (b.name + '官网')])));
  Object.keys(STATIC_LINK_SITES).forEach(d => pairs.push([d.toLowerCase(), STATIC_LINK_SITES[d]]));
  pairs.sort((a, b) => b[0].length - a[0].length);
  return function linkTitle(url) {
    const host = hostOf(url);
    const hit = host ? pairs.find(([d]) => hostMatches(host, d)) : null;
    if (hit) return hit[1];
    try { return new URL(String(url)).hostname.replace(/^www\./, ''); } catch (e) { return String(url); }
  };
}

// 展平：brands（active，按数组顺序）→ catalog[brandId] 下各车系文件（按 order 升序）→ models[]
// 车系共享字段铺底，配置同名字段覆盖，再补 brand / series 等身份键；车系内按价格升序。
function flattenModels(brands, catalog) {
  const models = [];
  (brands || []).forEach((b, brandRank) => {
    const cat = (catalog && catalog[b.id]) || {};
    const files = Object.values(cat).sort((a, c) => (a.order != null ? a.order : 9999) - (c.order != null ? c.order : 9999));
    files.forEach((s, si) => {
      const shared = {};
      Object.keys(s || {}).forEach(k => { if (!['id', 'name', 'order', 'models'].includes(k)) shared[k] = s[k]; });
      (s.models || []).forEach(m => {
        models.push(Object.assign({}, shared, m, {
          brand: b.name, brand_id: b.id, series: s.name, series_id: s.id, _brandRank: brandRank, _seriesOrder: si,
          // 品牌级销售渠道 / 价格口径 / 门店赠品标注（来自 brands.yaml，见 index.json brands[]）
          brand_channel: b.channel || null,
          brand_unified_price: typeof b.unified_price === 'boolean' ? b.unified_price : null,
          brand_dealer_gifts: typeof b.dealer_gifts === 'boolean' ? b.dealer_gifts : null,
          brand_channel_basis: b.channel_basis || '',
          brand_channel_verified_at: b.channel_verified_at || ''
        }));
      });
    });
  });
  models.sort((a, b) => (a._brandRank - b._brandRank) || (a._seriesOrder - b._seriesOrder) || (a.price - b.price));
  return models;
}

async function load(apiUrl) {
  let res;
  try {
    res = await fetch(apiUrl, { headers: { Accept: 'application/json' }, cache: 'no-cache' });
  } catch (e) {
    throw new DataLoadError('网络请求失败，请检查网络后重试');
  }
  if (!res.ok) throw new DataLoadError(`数据请求失败（HTTP ${res.status}）`);
  let raw;
  try { raw = await res.json(); } catch (e) { throw new DataLoadError('数据文件不是合法 JSON'); }
  if (!raw || raw.schema_version !== API_SCHEMA_VERSION) {
    throw new DataLoadError(`数据版本不兼容（需要 schema_version ${API_SCHEMA_VERSION}，实际 ${raw && raw.schema_version}）`);
  }
  if (!Array.isArray(raw.brands) || !raw.catalog || typeof raw.catalog !== 'object') {
    throw new DataLoadError('数据格式不完整（缺少 brands / catalog）');
  }
  const sourceSites = Array.isArray(raw.source_sites) ? raw.source_sites : [];
  const brands = raw.brands.filter(b => b && b.status === 'active');
  const policies = (Array.isArray(raw.policies) ? raw.policies.slice() : []).sort((a, b) => (a.order != null ? a.order : 0) - (b.order != null ? b.order : 0));
  return {
    schema_version: raw.schema_version,
    snapshot_date: raw.snapshot_date,
    valid_until: raw.valid_until,
    sales_month: raw.sales_month,
    sales_source: raw.sales_source,
    brands,
    source_sites: sourceSites,
    models: flattenModels(brands, raw.catalog),
    policies,
    linkTitle: makeLinkTitle(sourceSites, brands)
  };
}

window.CarFinanceData = { load, hostMatches, flattenModels, makeLinkTitle, STATIC_LINK_SITES, API_SCHEMA_VERSION };
})();
