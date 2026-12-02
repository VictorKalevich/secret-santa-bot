// 069 (specs/069-letter-typing/, контракт — contracts/letter-typing.md): набираемая строка длинного письма видна.
// autosize из склейки на поддельных узлах — сжатие поля на время замера не сдвигает прокрутку предков; правило
// дизайн-системы «место под липкой кнопкой черновика» и запись её высоты — только редактором черновика (071: плашка
// статуса не липнет — места сверху нет).
// Расписание черновика (DRAFT_GAP) — в poll-drafts.test.mjs; поведение в Chrome — letter-typing.ui.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { APP, where, topBlock, code } from './support/app-source.mjs';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const tokens = read('design-system/tokens.css');
const components = read('design-system/components.css');
const lines = (...l) => l.join('\n');
const at = (found) => found.map(([n]) => n);
const report = (found) => found.map(([n, why]) => `${where(n)}: ${why}`).join('\n');
function block(text, name) {
  const all = text.split('\n');
  const r = topBlock(all, name);
  return r ? { text: all.slice(r[0], r[1] + 1).join('\n'), line: r[0] + 1 } : null;
}

// ---------- autosize на поддельной странице ----------

// Страница (окно 640) и шторка (500) прокручиваются; у обеих содержимое — поле и ещё немного. Поле с height: auto —
// наименьшей высоты (220): содержимое короче, и прокрутка прижимается к новому концу, как в браузере
function fakePage() {
  let h = 2002;
  const boxes = [];
  const box = (extra, view, parentElement) => {
    let top = 0;
    const max = () => Math.max(0, extra + h - view);
    const n = {
      parentElement,
      get scrollTop() { return top; },
      set scrollTop(v) { top = Math.max(0, Math.min(v, max())); },
      clamp() { top = Math.min(top, max()); },
    };
    boxes.push(n);
    return n;
  };
  const html = box(400, 640, null);
  const sheet = box(300, 500, html);
  const card = { parentElement: sheet, scrollTop: 0 };
  const el = { parentElement: card, scrollHeight: 2000, style: {}, inputs: [], addEventListener(type, fn) { if (type === 'input') this.inputs.push(fn); } };
  Object.defineProperty(el.style, 'height', {
    get: () => h + 'px',
    set: (v) => { h = v === 'auto' ? 220 : parseFloat(v); boxes.forEach((b) => b.clamp()); },
  });
  return { html, sheet, el, height: () => h, input: () => el.inputs.forEach((fn) => fn()) };
}

function autosizeFrom(text) {
  const b = block(text, 'autosize');
  if (!b) return null;
  const frames = [];
  const autosize = Function('requestAnimationFrame', `${b.text}\nreturn autosize;`)((fn) => frames.push(fn));
  return { autosize, frames };
}

// Прокрутка предков после подстройки высоты: [страница, шторка, высота поля]
function afterFit(text, scrollHeight) {
  const made = autosizeFrom(text);
  const p = fakePage();
  made.autosize(p.el);
  made.frames.forEach((fn) => fn());
  p.html.scrollTop = 1700;
  p.sheet.scrollTop = 1500;
  p.el.scrollHeight = scrollHeight;
  p.input();
  return [p.html.scrollTop, p.sheet.scrollTop, p.height()];
}

test('autosize из склейки: высота — scrollHeight + 2, прокрутка страницы и шторки — прежняя', () => {
  assert.ok(autosizeFrom(APP), 'в склейке нет autosize');
  assert.deepEqual(afterFit(APP, 2000), [1700, 1500, 2002], 'та же высота');
  assert.deepEqual(afterFit(APP, 2025), [1700, 1500, 2027], 'поле выросло на строку');
  // Поле стало короче: прокрутке некуда остаться — у нового конца (так и в браузере), но не у верха
  assert.deepEqual(afterFit(APP, 1500), [400 + 1502 - 640, 300 + 1502 - 500, 1502], 'поле стало короче');
});

test('от противного: прежний autosize (до 069) прижимает прокрутку к верху', () => {
  const old = lines(
    '  function autosize(el) {',
    "    const fit = () => { el.style.height = 'auto'; el.style.height = el.scrollHeight + 2 + 'px'; };",
    "    el.addEventListener('input', fit);",
    '    requestAnimationFrame(fit);',
    '    return el;',
    '  }');
  assert.deepEqual(afterFit(old, 2025), [0, 20, 2027]);
});

// ---------- место под липкими элементами черновика ----------

const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
export function stickyCss(css, tok) {
  const found = [];
  const rule = /:root:has\(\.ds-card--draft\)\s*\{([^}]*)\}/.exec(strip(css));
  if (!rule) return ['нет правила :root:has(.ds-card--draft)'];
  const prop = (name) => new RegExp(`${name}:\\s*([^;]+);`).exec(rule[1])?.[1] || '';
  const bottom = prop('scroll-padding-bottom');
  if (/scroll-padding-top\s*:/.test(rule[1])) found.push('scroll-padding-top — сверху ничего не липнет');
  if (!/var\(--ds-letter-sticky-bottom\)/.test(bottom) || !/var\(--ds-safe-bottom\)/.test(bottom)) {
    found.push('scroll-padding-bottom — не по --ds-letter-sticky-bottom и --ds-safe-bottom');
  }
  if (!/--ds-letter-sticky-bottom:\s*0px;/.test(strip(tok))) found.push('токен --ds-letter-sticky-bottom не 0px по умолчанию');
  if (/--ds-letter-sticky-top/.test(strip(tok)) || /--ds-letter-sticky-top/.test(strip(css))) found.push('токен --ds-letter-sticky-top остался');
  const notice = /\.ds-notice--letter\s*\{([^}]*)\}/.exec(strip(css));
  if (notice && /position:\s*sticky/.test(notice[1])) found.push('плашка статуса черновика липнет');
  return found;
}

// Высоту пишет только редактор черновика: наблюдатель размеров кнопки publish, отцепленный — без записи
export function stickyWrites(text) {
  const found = [];
  const all = text.split('\n');
  const ed = block(text, 'letterDraftEditor');
  const inside = (i) => ed && i + 1 >= ed.line && i + 1 < ed.line + ed.text.split('\n').length;
  all.forEach((l, i) => {
    if (/--ds-letter-sticky-/.test(code(l)) && !inside(i)) found.push([i + 1, 'высоты липких элементов черновика пишет не letterDraftEditor']);
  });
  if (!ed) return [...found, [1, 'нет letterDraftEditor']];
  const body = ed.text;
  if (/--ds-letter-sticky-top/.test(code(body))) found.push([ed.line, 'пишет высоту плашки — она не липнет']);
  if (!/setProperty\('--ds-letter-sticky-bottom', publish\.offsetHeight \+ 'px'\)/.test(body)) found.push([ed.line, 'низ — не высота кнопки publish']);
  if (!/new ResizeObserver\(/.test(body) || !/\.observe\(publish\)/.test(body)) {
    found.push([ed.line, 'высота не следит за размером publish (ResizeObserver)']);
  }
  if (!/if \(!status\.isConnected\) \{ \w+\.disconnect\(\); return; \}/.test(body)) found.push([ed.line, 'сменённый редактор пишет свою высоту']);
  return found;
}

test('дизайн-система: пока черновик на экране, прокрутка оставляет место под кнопку, плашка не липнет', () => {
  assert.deepEqual(stickyCss(components, tokens), []);
});

test('склейка: высоту кнопки пишет только редактор черновика по её размеру', () => {
  assert.deepEqual(stickyWrites(APP), [], report(stickyWrites(APP)));
});

test('от противного: место сверху, липкая плашка, токен верха, запись высот вне редактора находятся', () => {
  const css = lines(
    ':root:has(.ds-card--draft) { scroll-padding-top: calc(var(--ds-letter-sticky-top) + var(--ds-space-2)); }',
    '.ds-notice--letter { position: sticky; top: 0; }');
  assert.deepEqual(stickyCss(css, ':root { --ds-letter-sticky-top: 90px; --ds-letter-sticky-bottom: 0px; }'), [
    'scroll-padding-top — сверху ничего не липнет',
    'scroll-padding-bottom — не по --ds-letter-sticky-bottom и --ds-safe-bottom',
    'токен --ds-letter-sticky-top остался',
    'плашка статуса черновика липнет',
  ]);
  assert.deepEqual(stickyCss('.ds-card--draft { scroll-padding-top: 0; }', tokens), ['нет правила :root:has(.ds-card--draft)']);
  const bad = lines(
    '  function letterDraftEditor(m, markDirty) {',
    "    document.documentElement.style.setProperty('--ds-letter-sticky-top', '96px');",
    '  }',
    '  function renderMy() {',
    "    document.documentElement.style.setProperty('--ds-letter-sticky-bottom', '60px');",
    '  }');
  assert.deepEqual(at(stickyWrites(bad)), [5, 1, 1, 1, 1]);
});
