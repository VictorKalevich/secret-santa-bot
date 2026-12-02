// 030: панель организатора по секциям — правила по склейке мини-приложения, по образцу app-ui (026). Панель — часть
// src/app/06-admin.js.txt: renderAdmin собирает объект панели p, секции adminXxx(p) — функции верхнего уровня.
// Контракт — specs/030-admin-panel-parts/contracts/admin-panel.md. Переключатель регистрации в браузере проверяет
// checkRegistration в tests/screenshots.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { APP, where, partLines, indent, code, blockAt, ownerOf, topBlock } from './support/app-source.mjs';

const PANEL = partLines('06-admin.js.txt');
const PANEL_MAX = 100;

// ---------- 1. Функции панели не длиннее предела ----------
// [from, to] — строки части (с 0); → [номер строки, что не так]
export function longPanelFunctions(text, [from, to] = PANEL, max = PANEL_MAX) {
  const lines = text.split('\n');
  const found = [];
  for (let i = from; i <= to; i++) {
    const m = /^  (?:(?:async )?function (\w+)|(?:const|let) (\w+) = )/.exec(lines[i]);
    if (!m || indent(lines[i]) !== 2) continue;
    const [a, b] = blockAt(lines, i);
    if (b - a + 1 > max) found.push([i + 1, `${m[1] || m[2]} — ${b - a + 1} строк, предел ${max}: раздели на секции`]);
    i = b;
  }
  return found;
}

// ---------- 2. Переключатель, от значения которого зависит другая часть панели, обновляет её ----------
// Переключатель: const имя = h('input', { … checked: s.ключ | d.ключ … }) и bindToggle(имя, …). Если s.ключ (d.ключ)
// читается в панели где-то ещё, обработчик перестраивает панель (again/refresh) или сообщает set('ключ', …)
export function togglesUpdate(text, [from, to] = PANEL) {
  const lines = text.split('\n');
  const found = [];
  for (let i = from; i <= to; i++) {
    const m = /\bbindToggle\((\w+),/.exec(code(lines[i]));
    if (!m) continue;
    let decl = i;
    while (decl >= from && !new RegExp(`\\bconst ${m[1]} = h\\('input'`).test(lines[decl])) decl--;
    const key = decl >= from && /\bchecked: ([sd])\.(\w+)/.exec(code(lines[decl]));
    if (!key) continue;
    const [a, b] = blockAt(lines, i);
    const use = new RegExp(`\\b${key[1]}\\.${key[2]}\\b`);
    let other = -1;
    for (let j = from; j <= to && other < 0; j++) {
      if (j !== decl && (j < a || j > b) && use.test(code(lines[j]))) other = j;
    }
    if (other < 0) continue;
    const body = lines.slice(a, b + 1).map(code).join('\n');
    if (!/\b(again|refresh)\(/.test(body) && !body.includes(`set('${key[2]}'`)) {
      found.push([i + 1, `переключатель ${key[1]}.${key[2]}: от него зависит ${where(other + 1)}, а обработчик не перестраивает панель (again/refresh) и не сообщает set('${key[2]}', …)`]);
    }
  }
  return found;
}

// ---------- 3. Без копий ----------
// [что, образец строки, единственное объявление верхнего уровня, где он может стоять]
const ONCE = [
  ['заголовок строки «имя  @username»', /'  @' \+/, 'personTitle'],
  ['возврат к событию после шторки', /\brenderWard\(\{ cached: true \}\)/, 'backToEvent'],
];
export function copies(text) {
  const lines = text.split('\n');
  const found = [];
  lines.forEach((l, i) => {
    for (const [what, re, home] of ONCE) {
      const owner = ownerOf(lines, i).name;
      if (re.test(code(l)) && owner !== home) found.push([i + 1, `${what} в ${owner || 'коде верхнего уровня'} — только в ${home}`]);
    }
  });
  return found;
}

// ---------- 4. Отдельные экраны «Управления» (073) ----------
// Блок со списком ведёт на свой экран: в блоке — panelLink(…, 'экран') и ни списка, ни формы; экран — строка PANEL_PAGES
// со своей секцией. Точка у заголовка — только у обращений и только при открытых. Список исключений — в шторке, ✕ —
// на месте (inPlace). Контракт — specs/073-admin-pages/contracts/admin-pages.md
const LINKS = [
  ['adminSupport', 'support', 'adminSupportPage'],
  ['adminMembers', 'members', 'adminMembersPage'],
  ['adminExclusions', 'exclusions', 'adminExclusionsPage'],
  ['adminOrganizers', 'organizers', 'adminOrganizersPage'],
  ['adminInfo', 'info', 'adminInfoPage'], // 074: «Информация о событии» — форма параметров
];
export function panelPages(text) {
  const lines = text.split('\n');
  const found = [];
  const part = (name) => {
    const r = topBlock(lines, name);
    return r ? { at: r[0] + 1, text: lines.slice(r[0], r[1] + 1).map(code).join('\n') } : null;
  };
  const pages = part('PANEL_PAGES');
  for (const [name, key, page] of LINKS) {
    const b = part(name);
    if (!b) { found.push([1, `нет ${name}`]); continue; }
    if (!new RegExp(`panelLink\\(t\\('[\\w.]+'\\), '${key}'\\)`).test(b.text)) found.push([b.at, `${name}: нет перехода panelLink(…, '${key}')`]);
    if (/ds-card--flush|ruleList\(|ruleForm\(|adminMemberMenu\(|openSupportThread\(|xapi\('admin\.game'/.test(b.text)) {
      found.push([b.at, `${name}: список или форма на «Управлении» — им место на экране ${key}`]);
    }
    if (!pages || !new RegExp(`\\b${key}: \\{ title: \\(\\) => t\\('[\\w.]+'\\), section: ${page} \\}`).test(pages.text)) {
      found.push([pages?.at || 1, `PANEL_PAGES: экран ${key} — не ${page}`]);
    }
  }
  lines.forEach((l, i) => {
    if (/ds-section-title__dot/.test(code(l)) && (ownerOf(lines, i).name !== 'adminSupport' || !/^\s*if \(openCount\) /.test(l))) {
      found.push([i + 1, 'точка у заголовка — только у обращений и только при открытых (openCount)']);
    }
  });
  const ex = part('adminExclusionsPage');
  if (!ex || !/openSheet\(t\('app\.admin\.exclusions\.title'\), ruleList\(/.test(ex.text) || !/inPlace: true/.test(ex.text)) {
    found.push([ex?.at || 1, 'исключения: список — в шторке, ✕ — на месте (inPlace)']);
  }
  return found;
}

// ---------- 5. Порядок «Управления» и место закреплённых пар (074) ----------
// Секции «Управления» в renderAdmin — ровно в этом порядке (идущее событие — first, завершённое — firstDone, затем rest);
// закреплённые пары (adminFixed) — только на экране «Исключения». Контракт — specs/074-admin-info-screen/contracts/admin-info.md
export const PANEL_ORDER = {
  first: ['adminInvite', 'adminRequests', 'adminRemoved', 'adminInviteFrom', 'adminInfo', 'adminAnnounce'],
  firstDone: ['adminRequests'],
  rest: ['adminMembers', 'adminSupport', 'adminExclusions', 'adminDraw', 'adminContest', 'adminLog', 'adminSwap', 'adminVault', 'adminOrganizers', 'adminDanger'],
};
export function panelOrder(text) {
  const lines = text.split('\n');
  const found = [];
  const r = topBlock(lines, 'renderAdmin');
  if (!r) return [[1, 'нет renderAdmin']];
  const body = lines.slice(r[0], r[1] + 1).map(code).join('\n');
  const names = (m) => (m ? m[1].split(',').map((x) => x.trim()).filter(Boolean) : null);
  const got = {
    firstDone: names(/p\.done\s*\?\s*\[([^\]]*)\]/.exec(body)),
    first: names(/p\.done\s*\?\s*\[[^\]]*\]\s*:\s*\[([^\]]*)\]/.exec(body)),
    rest: names(/\[page\.section\] : \[\.\.\.sections, ([^\]]*)\]/.exec(body)),
  };
  for (const [key, want] of Object.entries(PANEL_ORDER)) {
    if (JSON.stringify(got[key]) !== JSON.stringify(want)) found.push([r[0] + 1, `секции «Управления» (${key}): ${JSON.stringify(got[key])}, ожидалось ${JSON.stringify(want)}`]);
  }
  let onPage = false;
  lines.forEach((l, i) => {
    if (!/(?<!function )\badminFixed\b/.test(code(l))) return;
    if (ownerOf(lines, i).name === 'adminExclusionsPage' && /\.\.\.adminFixed\(p\)/.test(l)) onPage = true;
    else found.push([i + 1, 'закреплённые пары — только на экране «Исключения» (...adminFixed(p) в adminExclusionsPage)']);
  });
  if (!onPage) found.push([topBlock(lines, 'adminExclusionsPage')?.[0] + 1 || 1, 'на экране «Исключения» нет закреплённых пар (...adminFixed(p))']);
  return found;
}

// ---------- тесты ----------
const RULES = [
  [`1. функции панели не длиннее ${PANEL_MAX} строк`, longPanelFunctions],
  ['2. переключатель, от которого зависит другая часть панели, обновляет её', togglesUpdate],
  ['3. без копий: заголовок «имя  @username» и возврат к событию после шторки — по одному помощнику', copies],
  ['4. блоки со списками ведут на свои экраны, точка — у открытых обращений, исключения — в шторке (073)', panelPages],
  ['5. порядок блоков «Управления», закреплённые пары — на экране «Исключения» (074)', panelOrder],
];
for (const [name, rule] of RULES) {
  test(name, () => {
    assert.deepEqual(rule(APP).map(([n, why]) => `${where(n)}: ${why}`), []);
  });
}

const lines = (...l) => l.join('\n');
const at = (found) => found.map(([n]) => n);

test('от противного 1: длинная функция панели находится, короткая и вне части — нет', () => {
  const body = (n) => Array.from({ length: n }, () => '    x++;');
  const text = lines(
    '  const renderAdmin = screen(async () => {', ...body(2), '  });',
    '  function adminBig(p) {', ...body(4), '  }',
    '  const short = (p) => p.x;',
    '  function elsewhere() {', ...body(4), '  }');
  // Часть панели — строки 1–11; adminBig — 6 строк
  assert.deepEqual(at(longPanelFunctions(text, [0, 10], 5)), [5]);
  assert.deepEqual(longPanelFunctions(text, [0, 10], 6), []);
  assert.deepEqual(at(longPanelFunctions(text, [0, 16], 5)), [5, 12]);
});

test('от противного 2: переключатель без обновления зависимой части находится', () => {
  const text = lines(
    '  function adminA(p) {',
    "    const reg = h('input', { type: 'checkbox', checked: s.registration_open });",
    '    bindToggle(reg, async (on) => {',
    "      await xapi('admin.registration', { open: on }); // again() в комментарии не считается",
    '    });',
    "    const appr = h('input', { type: 'checkbox', checked: s.approval });",
    "    bindToggle(appr, async (on) => { await xapi('admin.game', { approval: on }); });",
    "    const part = h('input', { type: 'checkbox', checked: d.me_member });",
    '    bindToggle(part, async (on) => { await refresh(); });',
    '  }',
    '  function adminB(p) {',
    '    inv.disabled = !s.registration_open;',
    '    vault(d.me_member);',
    '  }');
  assert.deepEqual(at(togglesUpdate(text, [0, 13])), [3]);
  assert.deepEqual(togglesUpdate(text.replace('{ open: on });', "{ open: on }); p.set('registration_open', on);"), [0, 13]), []);
  assert.deepEqual(togglesUpdate(text.replace('{ open: on });', '{ open: on }); await again();'), [0, 13]), []);
  // Зависимой части нет — обновлять нечего
  assert.deepEqual(togglesUpdate(text, [0, 9]), []);
});

test('от противного 3: копия вне своего помощника находится, в помощнике и в комментарии — нет', () => {
  const text = lines(
    "  const personTitle = (u) => h('div', {}, u.name, u.username ? h('span', {}, '  @' + u.username) : null);",
    '  function adminRemoved(p) {',
    "    remList.append(h('div', {}, r.name, r.username ? h('span', {}, '  @' + r.username) : null));",
    "    // раньше: '  @' + r.username",
    '  }',
    '  async function backToEvent(evId) {',
    '    renderWard({ cached: true });',
    '  }',
    '  function openSupport() {',
    '    const own = openSheet(t, [], { onClose: async () => { renderWard({ cached: true }); } });',
    '  }');
  assert.deepEqual(at(copies(text)), [3, 10]);
});

test('от противного 4: список на «Управлении», экран не по таблице, лишняя точка и список исключений без шторки находятся', () => {
  const ok = [
    '  const PANEL_PAGES = {',
    "    support: { title: () => t('a.support'), section: adminSupportPage },",
    "    members: { title: () => t('a.members'), section: adminMembersPage },",
    "    exclusions: { title: () => t('a.ex'), section: adminExclusionsPage },",
    "    organizers: { title: () => t('a.org'), section: adminOrganizersPage },",
    "    info: { title: () => t('a.info'), section: adminInfoPage },",
    '  };',
    '  function adminSupport(p) {',
    "    if (openCount) title.append(h('span', { class: 'ds-section-title__dot' }));",
    "    return [title, panelLink(t('a.open'), 'support')];",
    '  }',
    '  function adminMembers(p) {',
    "    return [panelLink(t('a.show'), 'members')];",
    '  }',
    '  function adminExclusions(p) {',
    "    return [panelLink(t('a.ex'), 'exclusions')];",
    '  }',
    '  function adminExclusionsPage(p) {',
    "    show.addEventListener('click', () => openSheet(t('app.admin.exclusions.title'), ruleList(p, pairs, { del: { inPlace: true } })));",
    '  }',
    '  function adminOrganizers() {',
    "    return [panelLink(t('a.org'), 'organizers')];",
    '  }',
    '  function adminInfo(p) {',
    "    return [ui.section(t('a.info')), panelLink(t('a.info.open'), 'info')];",
    '  }',
  ];
  assert.deepEqual(panelPages(ok.join('\n')), []);
  const bad = [...ok];
  bad[3] = "    exclusions: { title: () => t('a.ex'), section: adminExclusions },";
  bad[12] = "    const list = h('div', { class: 'ds-card ds-card--flush' }); return [panelLink(t('a.show'), 'members'), list];";
  bad[15] = "    return [ruleList(p, pairs, {}), panelLink(t('a.ex'), 'exclusions')];";
  bad[18] = "    nodes.push(ruleList(p, pairs, { del: {} }));";
  bad[21] = "    return [h('span', { class: 'ds-section-title__dot' }), panelLink(t('a.org'), 'organizers')];";
  bad[24] = "    await xapi('admin.game', values()); return [panelLink(t('a.info.open'), 'info')];";
  assert.deepEqual(at(panelPages(bad.join('\n'))), [12, 15, 1, 24, 22, 18]);
});

test('от противного 5: другой порядок блоков и закреплённые пары не на экране «Исключения» находятся', () => {
  const list = (a) => a.join(', ');
  const ok = [
    '  const renderAdmin = screen(async () => {',
    `    const sections = p.done ? [${list(PANEL_ORDER.firstDone)}] : [${list(PANEL_ORDER.first)}];`,
    `    for (const section of page ? [page.section] : [...sections, ${list(PANEL_ORDER.rest)}]) {`,
    '      nodes.push(...section(p));',
    '    }',
    '  });',
    '  function adminExclusionsPage(p) {',
    '    return [form, ui.card(show), ...adminFixed(p)];',
    '  }',
    '  function adminFixed(p) {',
    '    return [];',
    '  }',
  ];
  assert.deepEqual(panelOrder(ok.join('\n')), []);
  const bad = [...ok];
  bad[1] = `    const sections = p.done ? [adminRequests, adminSupport] : [${list(PANEL_ORDER.first.filter((x) => x !== 'adminInfo'))}, adminSupport];`;
  bad[2] = `    for (const section of page ? [page.section] : [...sections, adminFixed, ${list(PANEL_ORDER.rest)}]) {`;
  bad[7] = '    return [form, ui.card(show)];';
  const found = panelOrder(bad.join('\n'));
  assert.deepEqual(at(found), [1, 1, 1, 3, 7]);
  assert.match(found[3][1], /только на экране «Исключения»/);
  assert.match(found[4][1], /нет закреплённых пар/);
});
