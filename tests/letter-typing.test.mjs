// 069 (specs/069-letter-typing/, контракт — contracts/letter-typing.md): набираемая строка длинного письма видна.
// autosize из склейки на поддельных узлах — сжатие поля на время замера не сдвигает прокрутку предков. 071, 085: в карточке
// черновика ничего не липнет — ни плашка статуса, ни кнопка публикации — и места под липкое прокрутка не оставляет.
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

// ---------- в карточке черновика ничего не липнет (071, 085) ----------

const strip = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');
// Классы карточки черновика: названные в редакторе и те, что ставят помощники ui.btn и ui.hint
export function draftSticky(css, text) {
  const found = [];
  const ed = block(text, 'letterDraftEditor');
  if (!ed) return ['нет letterDraftEditor'];
  const body = ed.text.split('\n').map(code).join('\n');
  const own = new Set(['ds-btn', 'ds-hint', ...[...body.matchAll(/(?<!-)\bds-[a-z0-9_-]+/g)].map((m) => m[0])]);
  for (const [, selector, rule] of strip(css).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    // Последнее звено селектора — элемент, к которому относится правило
    for (const one of selector.split(',').map((x) => x.trim())) {
      const target = [...one.split(/[\s>+~]+/).pop().matchAll(/\.(ds-[a-z0-9_-]+)/g)].map((m) => m[1]);
      if (/position:\s*(?:sticky|fixed)/.test(rule) && target.some((c) => own.has(c))) found.push(`липнет ${one}`);
      if (/scroll-padding/.test(rule) && one.includes('ds-card--draft')) found.push(`место под липкое: ${one}`);
    }
  }
  if (/setProperty\(/.test(body)) found.push('редактор пишет токен');
  if (!/class: 'ds-card ds-stack ds-card--draft' \},[^\n]*, card, publish\);/.test(body)) found.push('кнопка публикации — не последняя в карточке, под кнопкой открытки');
  return found;
}

test('черновик письма: ни плашка, ни кнопка публикации не липнут, кнопка — последняя в карточке', () => {
  assert.deepEqual(draftSticky(components, APP), []);
  assert.doesNotMatch(tokens + components + APP, /--ds-letter-sticky|ds-btn--letter-publish/);
});

test('от противного: липкие кнопка и плашка, место под них, запись высоты и чужой порядок находятся', () => {
  const css = lines(
    '.ds-tabs { position: sticky; top: 0; }',
    '.ds-notice--letter { position: sticky; top: 0; }',
    '.ds-card--draft > .ds-btn:last-child { position: sticky; bottom: 0; }',
    ':root:has(.ds-card--draft) { scroll-padding-bottom: 60px; }');
  const bad = lines(
    '  function letterDraftEditor(m, markDirty) {',
    "    const status = h('div', { class: 'ds-notice ds-notice--letter' });",
    "    document.documentElement.style.setProperty('--ds-space-2', '60px');",
    "    return h('div', { class: 'ds-card ds-stack ds-card--draft' }, status, publish, paper, card);",
    '  }');
  assert.deepEqual(draftSticky(css, bad), [
    'липнет .ds-notice--letter',
    'липнет .ds-card--draft > .ds-btn:last-child',
    'место под липкое: :root:has(.ds-card--draft)',
    'редактор пишет токен',
    'кнопка публикации — не последняя в карточке, под кнопкой открытки',
  ]);
});
