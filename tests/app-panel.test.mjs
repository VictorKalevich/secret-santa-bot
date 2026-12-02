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

const blockOf = (lines, name) => {
  const r = topBlock(lines, name);
  return r ? { at: r[0] + 1, text: lines.slice(r[0], r[1] + 1).map(code).join('\n') } : null;
};

// ---------- 4. Строки «Управления» к отдельным экранам (073, 076) ----------
// Секция ведёт на свой экран строкой меню panelRow(…, () => openPanel('экран')) и ни списка, ни формы, ни
// переключателей; экран — строка PANEL_PAGES со своей секцией. Точка — только у строки обращений и только при открытых.
// Список исключений — в шторке, ✕ — на месте (inPlace). Контракты — specs/073-admin-pages/contracts/admin-pages.md,
// specs/076-admin-menu-list/contracts/admin-menu.md
const LINKS = [
  ['adminSupport', 'support', 'adminSupportPage'],
  ['adminMembers', 'members', 'adminMembersPage'],
  ['adminExclusions', 'exclusions', 'adminExclusionsPage'],
  ['adminOrganizers', 'organizers', 'adminOrganizersPage'],
  ['adminInfo', 'info', 'adminInfoPage'], // 074: «Информация о событии» — форма параметров
  ['adminInvite', 'invite', 'adminInvitePage'], // 075: «Приглашение» — переключатели, ссылка, заявки, удалённые
];
export function panelPages(text) {
  const lines = text.split('\n');
  const found = [];
  const pages = blockOf(lines, 'PANEL_PAGES');
  for (const [name, key, page] of LINKS) {
    const b = blockOf(lines, name);
    if (!b) { found.push([1, `нет ${name}`]); continue; }
    if (!new RegExp(`panelRow\\([^;]*\\(\\) => openPanel\\('${key}'\\)`).test(b.text)) found.push([b.at, `${name}: нет строки panelRow(…, () => openPanel('${key}'))`]);
    if (/ds-card--flush|ruleList\(|ruleForm\(|adminMemberMenu\(|openSupportThread\(|xapi\(|bindToggle\(/.test(b.text)) {
      found.push([b.at, `${name}: список, форма или действие на «Управлении» — им место на экране ${key}`]);
    }
    if (!pages || !new RegExp(`\\b${key}: \\{ title: \\(\\) => t\\('[\\w.]+'\\), section: ${page} \\}`).test(pages.text)) {
      found.push([pages?.at || 1, `PANEL_PAGES: экран ${key} — не ${page}`]);
    }
  }
  lines.forEach((l, i) => {
    const c = code(l), owner = ownerOf(lines, i).name;
    if (/ds-menu__dot|ds-section-title__dot/.test(c) && owner !== 'panelRow') found.push([i + 1, 'точка строки — только в panelRow']);
    if (/\bdot: /.test(c) && (owner !== 'adminSupport' || !/\bdot: openCount > 0\b/.test(c))) {
      found.push([i + 1, 'точка — только у строки обращений и только при открытых (openCount)']);
    }
  });
  const ex = blockOf(lines, 'adminExclusionsPage');
  if (!ex || !/openSheet\(t\('app\.admin\.exclusions\.title'\), ruleList\(/.test(ex.text) || !/inPlace: true/.test(ex.text)) {
    found.push([ex?.at || 1, 'исключения: список — в шторке, ✕ — на месте (inPlace)']);
  }
  return found;
}

// ---------- 5. Порядок строк «Управления» и секции отдельных экранов (074–076) ----------
// Меню «Управления» (panelMenu в renderAdmin) — ровно эти секции в этом порядке; в завершённом событии над меню —
// заявки; закреплённые пары (adminFixed) — только на экране «Исключения»; заявки, удалённые и приглашение из прошлого
// события — на экране «Приглашение» (заявки — ещё над меню завершённого события). Контракт —
// specs/076-admin-menu-list/contracts/admin-menu.md
export const MENU_ORDER = ['adminAnnounce', 'adminInvite', 'adminInfo', 'adminMembers', 'adminSupport', 'adminExclusions', 'adminSwap', 'adminContest', 'adminVault', 'adminOrganizers', 'adminLog', 'adminDraw', 'adminDanger'];
// [секция, экран, где она стоит (...секция(p)), что не так вне его]
const ON_PAGE = [
  ['adminFixed', 'adminExclusionsPage', 'закреплённые пары — только на экране «Исключения»'],
  ['adminRequests', 'adminInvitePage', 'заявки — на экране «Приглашение» (и над меню завершённого события)'],
  ['adminRemoved', 'adminInvitePage', 'удалённые — только на экране «Приглашение»'],
  ['adminInviteFrom', 'adminInvitePage', 'приглашение из прошлого события — только на экране «Приглашение»'],
];
const DONE_ABOVE = 'adminRequests';
export function panelOrder(text) {
  const lines = text.split('\n');
  const found = [];
  const r = blockOf(lines, 'renderAdmin');
  if (!r) return [[1, 'нет renderAdmin']];
  const m = /panelMenu\(p, \[([^\]]*)\]\)/.exec(r.text);
  const got = m ? m[1].split(',').map((x) => x.trim()).filter(Boolean) : null;
  if (JSON.stringify(got) !== JSON.stringify(MENU_ORDER)) found.push([r.at, `строки «Управления»: ${JSON.stringify(got)}, ожидалось ${JSON.stringify(MENU_ORDER)}`]);
  if (!/if \(p\.done\) nodes\.push\(\.\.\.adminRequests\(p\)\);/.test(r.text)) found.push([r.at, 'завершённое событие: заявки — над меню (...adminRequests(p))']);
  for (const [name, home, what] of ON_PAGE) {
    let onPage = false;
    lines.forEach((l, i) => {
      if (!new RegExp(`(?<!function )\\b${name}\\b`).test(code(l))) return;
      const owner = ownerOf(lines, i).name;
      if (owner === home && l.includes(`...${name}(p)`)) onPage = true;
      else if (owner !== 'renderAdmin' || name !== DONE_ABOVE) found.push([i + 1, `${what} (...${name}(p) в ${home})`]);
    });
    if (!onPage) found.push([topBlock(lines, home)?.[0] + 1 || 1, `на экране ${home} нет ...${name}(p)`]);
  }
  return found;
}

// ---------- 6. Конкурс: строка без сведений, подсказка и строка о раздаче — на экране конкурса (075, 076) ----------
export function contestBlock(text) {
  const lines = text.split('\n');
  const found = [];
  const block = blockOf(lines, 'adminContest'), screen = blockOf(lines, 'contestScreen');
  if (!block) found.push([1, 'нет adminContest']);
  else if (/app\.admin\.contest\.(status|hint)/.test(block.text)) found.push([block.at, 'строка «Настроить конкурс»: сведения о конкурсе — только на экране конкурса']);
  if (!screen || !screen.text.includes("t('app.admin.contest.status'")) found.push([screen?.at || 1, 'на экране конкурса нет строки о раздаче ролей']);
  if (!screen || !/const nodes = \[\s*ui\.hint\(t\('app\.admin\.contest\.hint'\)/.test(screen.text)) found.push([screen?.at || 1, 'экран конкурса: первой — подсказка «Игра на празднике…»']);
  return found;
}

// ---------- 7. «Управление» — только строки меню (076) ----------
// Секция меню возвращает строки panelRow — без заголовков, карточек, подсказок и кнопок; объявление, жеребьёвка и
// опасная зона открывают шторки с заголовком прежнего блока; «Меню жеребьёвки» — только до жеребьёвки; «Опасная зона» —
// красная; «Письма написали X из Y.» — первой на экране участников
const SHEETS = [
  ['adminAnnounce', 'openAnnounceSheet', 'app.admin.announce.title'],
  ['adminDraw', 'openDrawSheet', 'app.admin.draw.title'],
  ['adminDanger', 'openDangerSheet', 'app.admin.danger.title'],
];
export function menuRows(text) {
  const lines = text.split('\n');
  const found = [];
  for (const name of MENU_ORDER) {
    const b = blockOf(lines, name);
    if (!b) { found.push([1, `нет ${name}`]); continue; }
    if (!/panelRow\(/.test(b.text)) found.push([b.at, `${name}: нет строки panelRow`]);
    if (/ui\.(section|card|hint|btn)\(|h\('div'|ds-btn/.test(b.text)) found.push([b.at, `${name}: на «Управлении» — только строка меню (без заголовка, карточки, подсказки и кнопки)`]);
  }
  for (const [name, sheet, title] of SHEETS) {
    const b = blockOf(lines, name), sh = blockOf(lines, sheet);
    if (b && !b.text.includes(`() => ${sheet}(p)`)) found.push([b.at, `${name}: строка не открывает ${sheet}`]);
    if (!sh || !sh.text.includes(`openSheet(t('${title}')`)) found.push([sh?.at || 1, `${sheet}: нет шторки ${title}`]);
  }
  const draw = blockOf(lines, 'adminDraw');
  if (draw && !draw.text.includes('if (p.s.draw_done) return [];')) found.push([draw.at, 'строка «Меню жеребьёвки» — только до жеребьёвки']);
  const danger = blockOf(lines, 'adminDanger');
  if (danger && !danger.text.includes('danger: true')) found.push([danger.at, '«Опасная зона» — красной строкой (danger: true)']);
  const members = blockOf(lines, 'adminMembersPage');
  if (!members || !members.text.includes("const top = [ui.hint(t('app.admin.members.letters'") || !members.text.includes('return [...top, list];')) {
    found.push([members?.at || 1, 'экран участников: первой — «Письма написали X из Y.», затем список']);
  }
  return found;
}

// ---------- тесты ----------
const RULES = [
  [`1. функции панели не длиннее ${PANEL_MAX} строк`, longPanelFunctions],
  ['2. переключатель, от которого зависит другая часть панели, обновляет её', togglesUpdate],
  ['3. без копий: заголовок «имя  @username» и возврат к событию после шторки — по одному помощнику', copies],
  ['4. строки «Управления» ведут на свои экраны, точка — у открытых обращений, исключения — в шторке (073, 076)', panelPages],
  ['5. порядок строк «Управления», закреплённые пары — на экране «Исключения», заявки и удалённые — на экране «Приглашение» (074–076)', panelOrder],
  ['6. строка «Настроить конкурс» без сведений, подсказка и строка о раздаче — на экране конкурса (075, 076)', contestBlock],
  ['7. «Управление» — только строки меню, объявление, жеребьёвка и опасная зона — в шторках, «Письма написали…» — на экране участников (076)', menuRows],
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

test('от противного 4: список и действие на «Управлении», экран не по таблице, лишняя точка и список исключений без шторки находятся', () => {
  const ok = [
    '  const PANEL_PAGES = {',
    "    support: { title: () => t('a.support'), section: adminSupportPage },",
    "    members: { title: () => t('a.members'), section: adminMembersPage },",
    "    exclusions: { title: () => t('a.ex'), section: adminExclusionsPage },",
    "    organizers: { title: () => t('a.org'), section: adminOrganizersPage },",
    "    info: { title: () => t('a.info'), section: adminInfoPage },",
    "    invite: { title: () => t('a.invite'), section: adminInvitePage },",
    '  };',
    '  function adminSupport(p) {',
    "    return [panelRow(label, () => openPanel('support'), { dot: openCount > 0 })];",
    '  }',
    '  function adminMembers() {',
    "    return [panelRow(t('a.show'), () => openPanel('members'))];",
    '  }',
    '  function adminExclusions(p) {',
    "    return [panelRow(t('a.ex'), () => openPanel('exclusions'))];",
    '  }',
    '  function adminExclusionsPage(p) {',
    "    show.addEventListener('click', () => openSheet(t('app.admin.exclusions.title'), ruleList(p, pairs, { del: { inPlace: true } })));",
    '  }',
    '  function adminOrganizers() {',
    "    return [panelRow(t('a.org'), () => openPanel('organizers'))];",
    '  }',
    '  function adminInfo(p) {',
    "    return [panelRow(t('a.info.open'), () => openPanel('info'))];",
    '  }',
    '  function adminInvite(p) {',
    "    return [panelRow(t('a.invite.open'), () => openPanel('invite'))];",
    '  }',
    '  function panelRow(label, open, { danger = false, dot = false } = {}) {',
    "    return h('button', {}, label, dot ? h('span', { class: 'ds-menu__dot' }) : null);",
    '  }',
  ];
  assert.deepEqual(panelPages(ok.join('\n')), []);
  const bad = [...ok];
  bad[3] = "    exclusions: { title: () => t('a.ex'), section: adminExclusions },";
  bad[12] = "    const list = h('div', { class: 'ds-card ds-card--flush' }); return [panelRow(t('a.show'), () => openPanel('members')), list];";
  bad[15] = "    return [ruleList(p, pairs, {}), panelRow(t('a.ex'), () => openPanel('exclusions'))];";
  bad[18] = '    nodes.push(ruleList(p, pairs, { del: {} }));';
  bad[21] = "    return [panelRow(t('a.org'), () => openPanel('organizers'), { dot: true })];";
  bad[24] = "    await xapi('admin.game', values()); return [panelRow(t('a.info.open'), () => openPanel('info'))];";
  bad[27] = "    return [panelRow(t('a.invite.open'), () => openPanel('info'))];";
  assert.deepEqual(at(panelPages(bad.join('\n'))), [12, 15, 1, 24, 27, 22, 18]);
  // Точка вне panelRow (и прежняя точка у заголовка секции) находится; строка обращений без panelRow — тоже
  const dots = [...ok];
  dots[9] = "    return [ui.section(label), h('span', { class: 'ds-section-title__dot' })];";
  assert.deepEqual(at(panelPages(dots.join('\n'))), [9, 10]);
});

test('от противного 5: другой порядок строк, заявки завершённого события не над меню и секции экранов не на своих экранах находятся', () => {
  const ok = [
    '  const renderAdmin = screen(async () => {',
    '    if (p.done) nodes.push(...adminRequests(p));',
    `    nodes.push(panelMenu(p, [${MENU_ORDER.join(', ')}]));`,
    '  });',
    '  function adminExclusionsPage(p) {',
    '    return [form, ui.card(show), ...adminFixed(p)];',
    '  }',
    '  function adminInvitePage(p) {',
    '    return [regCard, ...adminRequests(p), ...adminRemoved(p), ...adminInviteFrom(p)];',
    '  }',
    '  function adminFixed(p) {',
    '    return [];',
    '  }',
  ];
  assert.deepEqual(panelOrder(ok.join('\n')), []);
  const bad = [...ok];
  bad[1] = '    nodes.push(...adminRemoved(p));';
  bad[2] = `    nodes.push(panelMenu(p, [${[...MENU_ORDER.filter((x) => x !== 'adminDraw'), 'adminFixed'].join(', ')}]));`;
  bad[5] = '    return [form, ui.card(show)];';
  bad[8] = '    return [regCard, ...adminRequests(p), ...adminInviteFrom(p)];';
  const found = panelOrder(bad.join('\n'));
  assert.deepEqual(at(found), [1, 1, 3, 5, 2, 8]);
  assert.match(found[0][1], /строки «Управления»/);
  assert.match(found[1][1], /заявки — над меню/);
  assert.match(found[2][1], /только на экране «Исключения»/);
  assert.match(found[3][1], /adminExclusionsPage нет \.\.\.adminFixed\(p\)/);
  assert.match(found[4][1], /удалённые — только на экране «Приглашение»/);
  assert.match(found[5][1], /adminInvitePage нет \.\.\.adminRemoved\(p\)/);
});

test('от противного 6: сведения о конкурсе в строке, нет строки о раздаче и подсказка не первой на экране конкурса находятся', () => {
  const ok = [
    '  function adminContest(p) {',
    "    const row = panelRow(t('app.admin.contest.setup'), () => openContest());",
    '  }',
    '  function contestScreen(c, ev, nav) {',
    '    const nodes = [',
    "      ui.hint(t('app.admin.contest.hint'), 'ds-hint--inset'),",
    "      c.token ? h('div', {}, t('app.admin.contest.status', { time })) : null,",
    '    ];',
    '  }',
  ];
  assert.deepEqual(contestBlock(ok.join('\n')), []);
  const bad = [...ok];
  bad[1] = "    const row = panelRow(t('app.admin.contest.setup'), () => openContest()); ui.hint(t('app.admin.contest.hint'));";
  bad[5] = '      finishedNotice(ev),';
  bad[6] = '      null,';
  assert.deepEqual(at(contestBlock(bad.join('\n'))), [1, 4, 4]);
  // В комментарии — не в счёт
  assert.deepEqual(contestBlock(ok.join('\n').replace('    const row', "    // было: t('app.admin.contest.status')\n    const row")), []);
});

test('от противного 7: блок на «Управлении», строка без шторки, жеребьёвка после неё, не красная опасная зона и экран участников без первой строки находятся', () => {
  const rows = MENU_ORDER.flatMap((name) => [`  function ${name}(p) {`, `    return [panelRow(t('a.${name}'), () => openPanel('x'))];`, '  }']);
  const ok = [
    ...rows,
    '  function openAnnounceSheet(p) {', "    const own = openSheet(t('app.admin.announce.title'), ui.card());", '  }',
    '  function openDrawSheet(p) {', "    const own = openSheet(t('app.admin.draw.title'), drawCard);", '  }',
    '  function openDangerSheet(p) {', "    openSheet(t('app.admin.danger.title'), ui.card());", '  }',
    '  function adminMembersPage(p) {', "    const top = [ui.hint(t('app.admin.members.letters', { filled }), 'ds-hint--inset')];", '    return [...top, list];', '  }',
  ].join('\n');
  // Первая строка тела секции name — body
  const put = (text, name, body) => text.replace(new RegExp(`(  function ${name}\\(p\\) \\{\\n)[^\\n]*`), (_, head) => head + body);
  let good = put(ok, 'adminAnnounce', "    return [panelRow(t('a'), () => openAnnounceSheet(p))];");
  good = put(good, 'adminDraw', "    if (p.s.draw_done) return []; return [panelRow(t('a'), () => openDrawSheet(p))];");
  good = put(good, 'adminDanger', "    return [panelRow(t('a'), () => openDangerSheet(p), { danger: true })];");
  assert.deepEqual(menuRows(good), []);
  let bad = put(good, 'adminLog', "    return [ui.section(t('a')), ui.card(ui.btn(t('b')))];");
  bad = put(bad, 'adminAnnounce', "    return [panelRow(t('a'), () => openPanel('x'))];");
  bad = put(bad, 'adminDraw', "    return [panelRow(t('a'), () => openDrawSheet(p))];");
  bad = put(bad, 'adminDanger', "    return [panelRow(t('a'), () => openDangerSheet(p))];");
  bad = bad.replace("openSheet(t('app.admin.danger.title')", "openSheet(t('x')").replace('return [...top, list];', 'return [list, ...top];');
  assert.deepEqual(menuRows(bad).map(([, why]) => why.split(':')[0].split(' — ')[0]), [
    'adminLog', 'adminLog', 'adminAnnounce', 'openDangerSheet', 'строка «Меню жеребьёвки»', '«Опасная зона»', 'экран участников',
  ]);
});
