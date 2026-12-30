// 纯度守卫：car-finance-core.js 不得依赖 DOM / 存储 / 网络 / 时钟 / 随机数 / locale / HTML
// 以及「core 可以被 Node 直接 require（无 window / document 环境）」
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const CORE_PATH = path.resolve(__dirname, '..', '..', '..', 'assets', 'js', 'car-finance-core.js');

function stripComments(src) {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\/])\/\/[^\n]*/g, '$1');
}

test('core 源码不含环境 / 显示 / 时钟 / locale 依赖', () => {
  const code = stripComments(fs.readFileSync(CORE_PATH, 'utf8'));
  const forbidden = [
    [/\bdocument\b/, 'document'],
    [/\bwindow\b/, 'window'],
    [/\blocalStorage\b/, 'localStorage'],
    [/\bsessionStorage\b/, 'sessionStorage'],
    [/innerHTML/, 'innerHTML'],
    [/querySelector/, 'querySelector'],
    [/getElementById/, 'getElementById'],
    [/addEventListener/, 'addEventListener'],
    [/\blocation\b/, 'location'],
    [/\bnavigator\b/, 'navigator'],
    [/\bfetch\s*\(/, 'fetch'],
    [/XMLHttpRequest/, 'XMLHttpRequest'],
    [/\bnew Date\b/, 'new Date'],
    [/\bDate\.now\b/, 'Date.now'],
    [/\bMath\.random\b/, 'Math.random'],
    [/\bIntl\b/, 'Intl'],
    [/toLocaleString/, 'toLocaleString'],
    [/localeCompare/, 'localeCompare'],
    [/\bnew URL\b/, 'new URL'],
    [/\bBlob\b/, 'Blob'],
    [/\bbtoa\b/, 'btoa'],
    [/\batob\b/, 'atob'],
    [/\bTextEncoder\b/, 'TextEncoder'],
    [/\bTextDecoder\b/, 'TextDecoder'],
    [/requestAnimationFrame/, 'requestAnimationFrame'],
    [/\bsetTimeout\b/, 'setTimeout'],
    [/\bsetInterval\b/, 'setInterval'],
    [/\balert\s*\(/, 'alert'],
    [/console\./, 'console'],
    [/\bclassList\b/, 'classList'],
    [/\bstate\./, '闭包内 state 全局引用'],
    [/\bDATA\./, '闭包内 DATA 全局引用'],
  ];
  const hits = forbidden.filter(([re]) => re.test(code)).map(([, name]) => name);
  assert.deepEqual(hits, [], 'core 出现禁止的依赖：' + hits.join(', '));
});

test('core 可在 Node 无 window/document 环境 require 并暴露完整模块', () => {
  const Core = require(CORE_PATH);
  for (const key of ['constants', 'util', 'format', 'profile', 'budget', 'finance', 'schemes', 'catalog', 'compliance', 'export', 'deeplink']) {
    assert.ok(Core[key] && typeof Core[key] === 'object', 'missing Core.' + key);
  }
  assert.equal(typeof Core.finance.costParts, 'function');
  assert.equal(typeof Core.catalog.createCatalog, 'function');
  assert.equal(typeof Core.export.buildExportPayload, 'function');
});

test('app 源码不直接依赖 DOM / 浏览器存储（平台能力走注入的 adapter）', () => {
  const appPath = path.resolve(__dirname, '..', '..', '..', 'assets', 'js', 'car-finance-app.js');
  const code = stripComments(fs.readFileSync(appPath, 'utf8'));
  const forbidden = [
    [/\bdocument\b/, 'document'], [/\bwindow\b/, 'window'], [/\blocalStorage\b/, 'localStorage'],
    [/innerHTML/, 'innerHTML'], [/querySelector/, 'querySelector'], [/getElementById/, 'getElementById'],
    [/addEventListener/, 'addEventListener'], [/\bnavigator\b/, 'navigator']
  ];
  const hits = forbidden.filter(([re]) => re.test(code)).map(([, name]) => name);
  assert.deepEqual(hits, [], 'app 出现禁止的依赖：' + hits.join(', '));
  const App = require(appPath);
  assert.equal(typeof App.createApp, 'function');
});
