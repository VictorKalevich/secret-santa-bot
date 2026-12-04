// 077 (specs/077-select-copy-links/): текст выделяется и копируется, адреса в письмах и в переписке Санты и подопечного —
// ссылки. По склейке и CSS: разбор адресов linkParts (из склейки, на таблице случаев), места вызова linkText (переписка
// Санты и подопечного, каждый показ письма — и больше нигде), ссылку <a> строит только linkText; правило выделения
// сильнее стиля, который вставляет Telegram для iOS, поля ввода не трогает, элементы управления не выделяются. У правил —
// «от противного». В Chrome — tests/select-links.ui.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { APP, where, code, topBlock, ownerOf } from './support/app-source.mjs';

const CSS = readFileSync(new URL('../design-system/components.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const report = (found) => found.map(([n, why]) => (n ? `${where(n)}: ${why}` : why)).join('\n');

// ---------- 1. Разбор адресов ----------
const LINK_DECLS = ['LINK_RE', 'LINK_TAIL', 'LINK_OPEN', 'linkUrl', 'linkTail', 'linkParts'];
// linkParts из склейки (с константами и помощниками); null — чего-то нет
export function loadLinkParts(text) {
  const lines = text.split('\n');
  const parts = [];
  for (const name of LINK_DECLS) {
    const b = topBlock(lines, name);
    if (!b) return null;
    parts.push(lines.slice(b[0], b[1] + 1).join('\n'));
  }
  return Function(`${parts.join('\n')}\nreturn linkParts;`)();
}

const href = (s) => new URL(s).href;
const L = (text, url = href(text)) => ({ text, url });
// [текст, ожидаемые части]
export const LINK_CASES = [
  ['Хочу вот это https://example.com/item?id=5.', ['Хочу вот это ', L('https://example.com/item?id=5'), '.']],
  ['www.ozon.ru/product/123, и ещё', [L('www.ozon.ru/product/123', 'https://www.ozon.ru/product/123'), ', и ещё']],
  ['(см. https://ru.wikipedia.org/wiki/Тайный_Санта)', ['(см. ', L('https://ru.wikipedia.org/wiki/Тайный_Санта'), ')']],
  ['https://en.wikipedia.org/wiki/Foo_(bar)', [L('https://en.wikipedia.org/wiki/Foo_(bar)')]],
  ['два: https://a.com/x и http://b.org/y!', ['два: ', L('https://a.com/x'), ' и ', L('http://b.org/y'), '!']],
  ['строка\nhttps://example.com/a?b=1&c=2\nещё', ['строка\n', L('https://example.com/a?b=1&c=2'), '\nещё']],
  ['«https://example.com/gift»', ['«', L('https://example.com/gift'), '»']],
  ['Ссылка: HTTPS://EXAMPLE.COM/X…', ['Ссылка: ', L('HTTPS://EXAMPLE.COM/X', 'https://example.com/X'), '…']],
  ['Канал https://t.me/santa_news;', ['Канал ', L('https://t.me/santa_news'), ';']],
  ['https://example.com/"><img src=x>', [L('https://example.com/'), '"><img src=x>']],
  ['[www.example.com]', ['[', L('www.example.com', 'https://www.example.com/'), ']']],
  ['javascript:alert(1)', ['javascript:alert(1)']],
  ['tg://resolve?domain=santa', ['tg://resolve?domain=santa']],
  ['mailto:santa@example.com', ['mailto:santa@example.com']],
  ['ftp://example.com/file', ['ftp://example.com/file']],
  ['ozon.ru/product/123', ['ozon.ru/product/123']],
  ['https://localhost:8080/', ['https://localhost:8080/']],
  ['https:// пусто', ['https:// пусто']],
  ['awww.example.com', ['awww.example.com']],
  ['www.', ['www.']],
  ['', []],
];

export function linkProblems(linkParts) {
  const bad = [];
  for (const [text, want] of LINK_CASES) {
    let got;
    try { got = linkParts(text); } catch (e) { bad.push(`${JSON.stringify(text)}: ${e.message}`); continue; }
    try { assert.deepEqual(got, want); } catch { bad.push(`${JSON.stringify(text)} → ${JSON.stringify(got)}`); continue; }
    const back = got.map((p) => (typeof p === 'string' ? p : p.text)).join('');
    if (back !== text) bad.push(`${JSON.stringify(text)}: части не складываются в текст`);
    for (const p of got) {
      if (typeof p !== 'string' && !/^https?:\/\//.test(p.url)) bad.push(`${JSON.stringify(text)}: ссылка ${p.url}`);
    }
  }
  return bad;
}

test('разбор адресов: http(s) и www. — ссылки, знаки в конце и скобка без пары — нет, другие схемы — текст', () => {
  const linkParts = loadLinkParts(APP);
  assert.ok(linkParts, `в склейке нет ${LINK_DECLS.join(', ')}`);
  assert.deepEqual(linkProblems(linkParts), []);
});

test('от противного: разбор без снятия знаков, без проверки схемы и без точки в имени находится', () => {
  const linkParts = loadLinkParts(APP);
  // Всё до пробела — ссылка, как есть
  const greedy = (text) => {
    const out = [];
    let at = 0;
    for (const m of text.matchAll(/\b(?:https?:\/\/|www\.)\S+/gi)) {
      if (m.index > at) out.push(text.slice(at, m.index));
      out.push({ text: m[0], url: m[0] });
      at = m.index + m[0].length;
    }
    if (at < text.length) out.push(text.slice(at));
    return out;
  };
  const bad = linkProblems(greedy);
  assert.ok(bad.some((b) => b.startsWith('"Хочу вот это')), 'точка в конце адреса не найдена');
  assert.ok(bad.some((b) => b.startsWith('"(см.')), 'скобка без пары не найдена');
  const anyScheme = (text) => (/^[a-z]+:\S+$/.test(text) ? [{ text, url: text }] : linkParts(text));
  assert.ok(linkProblems(anyScheme).some((b) => b.includes('javascript:')), 'ссылка javascript: не найдена');
  const lines = APP.replace(".hostname.includes('.')", '.hostname.length').split('\n');
  assert.ok(linkProblems(loadLinkParts(lines.join('\n'))).some((b) => b.includes('localhost')), 'адрес без точки не найден');
});

// ---------- 2. Где ссылки ----------
// Объявление верхнего уровня → вызовы linkText, которые в нём должны быть
export const LINK_PLACES = {
  openChat: ['linkText(m.text)'],
  renderWard: ['linkText(text)'],
  letterDraftEditor: ['linkText(m.wishlist)', 'linkText(previous)'],
  adminMemberMenu: ['linkText(w.wishlist)', 'linkText(w.wishlist)'],
  vaultPerson: ['linkText(m.text)', 'linkText(r.wishlist)'],
};
// → [номер строки склейки (с 1) или 0, что не так]
export function linkPlaceProblems(text) {
  const lines = text.split('\n');
  const found = [];
  const def = topBlock(lines, 'linkText');
  if (!def) return [[0, 'нет function linkText(']];
  const calls = {};
  lines.forEach((raw, i) => {
    const l = code(raw);
    if (i >= def[0] && i <= def[1]) return;
    if (/h\('a'/.test(l)) found.push([i + 1, 'ссылка <a> собрана в обход linkText']);
    for (const m of l.matchAll(/\blinkText\([^()]*\)/g)) {
      const owner = ownerOf(lines, i).name;
      if (!LINK_PLACES[owner]) found.push([i + 1, `linkText в ${owner} — ссылки только в переписке Санты и подопечного и в письмах`]);
      (calls[owner] ||= []).push(m[0]);
    }
    // Письмо текстом — только через linkText
    for (const m of l.matchAll(/ds-letter' \}, ([^,)]+[,)]?)/g)) {
      if (/wishlist|previous/.test(m[1]) && !m[1].startsWith('linkText(')) found.push([i + 1, `письмо без ссылок: ${m[0]}`]);
    }
  });
  for (const [owner, want] of Object.entries(LINK_PLACES)) {
    const got = (calls[owner] || []).slice().sort();
    if (JSON.stringify(got) !== JSON.stringify(want.slice().sort())) {
      const b = topBlock(lines, owner);
      found.push([b ? b[0] + 1 : 0, `${owner}: вызовы linkText ${JSON.stringify(got)}, ожидались ${JSON.stringify(want)}`]);
    }
  }
  for (const owner of ['supportBubble', 'openSupport', 'openSupportThread', 'renderInfo', 'contestCard']) {
    if (calls[owner]) found.push([0, `${owner}: ссылок там быть не должно (обращения, «Инфо», конкурс — без изменений)`]);
  }
  return found;
}

test('ссылки — в переписке Санты и подопечного и в каждом показе письма, больше нигде; <a> строит только linkText', () => {
  const found = linkPlaceProblems(APP);
  assert.equal(found.length, 0, report(found));
});

test('от противного: письмо без ссылок, ссылки в обращениях и своя <a> находятся', () => {
  const has = (text, part) => linkPlaceProblems(text).some(([, why]) => why.includes(part));
  const plain = APP.replace("h('div', { class: 'ds-letter' }, linkText(text))", "h('div', { class: 'ds-letter' }, text)");
  assert.notEqual(plain, APP);
  assert.ok(has(plain, 'renderWard'), 'письмо подопечного без ссылок не найдено');
  const admin = APP.replace("h('div', { class: 'ds-card ds-letter' }, linkText(w.wishlist))", "h('div', { class: 'ds-card ds-letter' }, w.wishlist)");
  assert.notEqual(admin, APP);
  assert.ok(has(admin, 'письмо без ссылок'), 'письмо у организатора без ссылок не найдено');
  const support = APP.replace("    m.text, h('div', { class: 'ds-chat__meta' }, (m.mine", "    linkText(m.text), h('div', { class: 'ds-chat__meta' }, (m.mine");
  assert.notEqual(support, APP);
  assert.ok(has(support, 'supportBubble'), 'ссылки в обращениях не найдены');
  const own = APP.replace('  function autosize(el) {', "  function mail(x) { return h('a', { href: x }, x); }\n  function autosize(el) {");
  assert.ok(has(own, 'в обход linkText'), 'своя <a> не найдена');
});

// ---------- 3. Выделение текста ----------
// Стиль, который Telegram для iOS вставляет в мини-приложение (research.md, R1)
export const TELEGRAM_IOS_CSS = '*{-webkit-touch-callout:none;} :not(input):not(textarea):not([contenteditable="true"]){-webkit-user-select:none;}';

// Разбиение по запятым верхнего уровня
function splitTop(s) {
  const out = [];
  let depth = 0, cur = '';
  for (const ch of s) {
    if (ch === '(' || ch === '[') depth++;
    if (ch === ')' || ch === ']') depth--;
    if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = ''; } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const cmp = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
// Специфичность селектора [id, класс/атрибут/псевдокласс, тип]; :not и :is — наибольшая из аргументов, :where — 0
export function specificity(sel) {
  let total = [0, 0, 0];
  let rest = '';
  for (let i = 0; i < sel.length;) {
    const m = /^:(not|is|where)\(/.exec(sel.slice(i));
    if (!m) { rest += sel[i++]; continue; }
    let depth = 1, j = i + m[0].length;
    for (; j < sel.length && depth; j++) { if (sel[j] === '(') depth++; if (sel[j] === ')') depth--; }
    const args = splitTop(sel.slice(i + m[0].length, j - 1));
    if (m[1] !== 'where') total = add(total, args.map(specificity).sort(cmp).pop() || [0, 0, 0]);
    rest += ' ';
    i = j;
  }
  for (const t of rest.match(/#[\w-]+|\.[\w-]+|\[[^\]]*\]|::?[\w-]+|[a-zA-Z][\w-]*|\*/g) || []) {
    if (t[0] === '#') total = add(total, [1, 0, 0]);
    else if (t[0] === '.' || t[0] === '[' || (t[0] === ':' && t[1] !== ':')) total = add(total, [0, 1, 0]);
    else if (t !== '*') total = add(total, [0, 0, 1]);
  }
  return total;
}

const rules = (css) => [...css.matchAll(/([^{}]+)\{([^}]*)\}/g)].map((m) => ({ selectors: splitTop(m[1].trim()), body: m[2] }));
// Элементы управления и скрытое, которое не выделяется (FR-002, FR-003)
export const NO_SELECT = ['button', 'select', 'label', 'summary', '[role="button"]', '.ds-calendar', '.ds-stamp', '.ds-ward-card__name--hidden'];

// → [что не так]
export function selectionProblems(css) {
  const found = [];
  const telegram = Math.max(...rules(TELEGRAM_IOS_CSS).flatMap((r) => r.selectors).map((s) => specificity(s)).map((s) => s[0] * 1e6 + s[1] * 1e3 + s[2]));
  const all = rules(css);
  const text = all.find((r) => /-webkit-user-select:\s*text/.test(r.body));
  if (!text) return ['нет правила «-webkit-user-select: text» — выделение запрещено стилем Telegram для iOS'];
  for (const [re, what] of [[/(^|[;\s])user-select:\s*text/, 'user-select: text'], [/-webkit-touch-callout:\s*default/, '-webkit-touch-callout: default']]) {
    if (!re.test(text.body)) found.push(`в правиле выделения нет ${what}`);
  }
  const score = (s) => s[0] * 1e6 + s[1] * 1e3 + s[2];
  for (const s of text.selectors) {
    if (score(specificity(s)) <= telegram) found.push(`«${s}» слабее правила Telegram для iOS (${specificity(s)} ≤ 0,1,2)`);
  }
  if (!text.selectors.some((s) => /\.ds-root$/.test(s))) found.push('правило выделения не задано самому корню .ds-root');
  if (!text.selectors.some((s) => /\.ds-root :not\(input, textarea\)$/.test(s))) found.push('правило выделения задевает поля ввода или не задано потомкам');
  const none = all.filter((r) => /-webkit-user-select:\s*none/.test(r.body) && /(^|[;\s])user-select:\s*none/.test(r.body)
    && r.selectors.some((s) => s.startsWith(':root .ds-root :is(')));
  const covered = new Set();
  let ownStrong = false, kids = false;
  for (const r of none) {
    for (const s of r.selectors) {
      const m = /^:root \.ds-root :is\((.*)\)( \*)?$/.exec(s);
      if (!m) continue;
      if (m[2]) kids = true; else ownStrong = true;
      for (const x of splitTop(m[1])) covered.add(x);
      if (score(specificity(s)) <= Math.max(...text.selectors.map((t) => score(specificity(t))))) found.push(`«${s}» не сильнее правила выделения`);
    }
  }
  for (const x of NO_SELECT) if (!covered.has(x)) found.push(`${x} выделяется — элементы управления и скрытое не выделяются`);
  if (!ownStrong || !kids) found.push('запрет выделения — и самим элементам управления, и их потомкам');
  return found;
}

test('выделение: правило сильнее стиля Telegram для iOS, поля ввода не задеты, элементы управления не выделяются', () => {
  assert.deepEqual(selectionProblems(CSS), []);
});

test('от противного: слабое правило, без меню копирования и без запрета для кнопок находятся', () => {
  const has = (css, part) => selectionProblems(css).some((p) => p.includes(part));
  assert.ok(has(CSS.replace(':root .ds-root, :root .ds-root :not(input, textarea)', '.ds-root, .ds-root *'), 'слабее правила Telegram'), 'слабое правило не найдено');
  assert.ok(has(CSS.replace('-webkit-touch-callout: default', '-webkit-touch-callout: none'), 'touch-callout'), 'без меню не найдено');
  assert.ok(has(CSS.replace(':root .ds-root :not(input, textarea)', ':root .ds-root *:not(#x)'), 'поля ввода'), 'поля ввода задеты');
  assert.ok(has(CSS.split('button, select, label').join('select, label'), 'button выделяется'), 'кнопка без запрета не найдена');
  assert.ok(has(CSS.replace(/-webkit-user-select:\s*text/, '-webkit-user-select: auto'), 'нет правила'), 'auto вместо text не найдено');
});

test('специфичность считается как в CSS', () => {
  assert.deepEqual(specificity(':not(input):not(textarea):not([contenteditable="true"])'), [0, 1, 2]);
  assert.deepEqual(specificity(':root .ds-root :not(input, textarea)'), [0, 2, 1]);
  assert.deepEqual(specificity(':root .ds-root :is(button, .ds-calendar) *'), [0, 3, 0]);
  assert.deepEqual(specificity(':where(.ds-root) :where(button)'), [0, 0, 0]);
  assert.deepEqual(specificity('#a .b c::before'), [1, 1, 2]);
});
