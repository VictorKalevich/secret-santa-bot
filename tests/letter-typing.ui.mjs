// node --test tests/letter-typing.ui.mjs (Chrome или CHROME_PATH); Worker и D1 из локального тестового мира.
// 069 (specs/069-letter-typing/): длинное письмо в узком окне ПК (как Telegram Desktop — WebView на Chromium). Строка с
// курсором после каждого нажатия — между верхом окна и верхом липкой кнопки «Опубликовать письмо» (071: плашка статуса не
// липнет — уходит вверх вместе с письмом); подстройка высоты поля без набора не двигает прокрутку (черновик и прежний
// редактор); черновик — через 5 с после правки.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { startWorld, restoreFetch } from './support/world.mjs';
import { initData } from './support/auth.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const LONG = Array.from({ length: 40 }, (_, i) => `Строка письма ${i + 1}: шарф, варежки и что-нибудь ещё к празднику`).join('\n');

// Событие до жеребьёвки: владелец бота участвует, ещё двое — письмо можно править
async function letterWorld({ drafts }) {
  const w = await startWorld({});
  const owner = { id: 6901, name: 'Олег' };
  await w.say(owner, '/start ' + (await w.setup()).adminCode);
  await w.say(owner, owner.name);
  const event = (await w.api(owner, 'event.create', { participate: false, title: 'Ёлка' })).event.id;
  const code = /start=(inv_[a-z0-9]+)/.exec((await w.api(owner, 'admin.state', { event })).settings.invite_link)[1];
  for (const u of [{ id: 6911, name: 'Аня' }, { id: 6912, name: 'Боря' }]) { await w.say(u, '/start ' + code); await w.say(u, u.name); }
  await w.api(owner, 'admin.participate', { event, on: true });
  if (drafts) await w.api(owner, 'admin.game', { event, letter_drafts: true });
  return { w, owner, event };
}

async function launch(t) {
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' });
  t.after(() => browser.close());
  t.after(restoreFetch);
  return browser;
}

// Узкое окно ПК: без isMobile и касаний, заглушка SDK Telegram, счёт запросов
async function openLetter(t, browser, { w, owner, event }) {
  const page = await browser.newPage({ viewport: { width: 360, height: 640 } });
  t.after(() => page.close());
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    window.Telegram = { WebApp: { initData: '', isActive: true, ready() {}, expand() {}, isVersionAtLeast: () => false, onEvent() {} } };
  });
  const requests = [];
  await page.route('**/*', async (route) => {
    const req = route.request(), url = new URL(req.url());
    if (url.host !== 'w.test') return route.abort();
    if (url.pathname.startsWith('/api/')) requests.push(url.pathname.slice(5));
    const res = await w.request(url.pathname, { method: req.method(), headers: req.headers(), body: req.postData() });
    await route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: await res.text() });
  });
  await page.goto(`https://w.test/app?event=${event}#tgWebAppData=` + encodeURIComponent(initData(owner)));
  const field = page.locator('textarea.ds-input--letter');
  await field.waitFor();
  // Высоту липкой кнопки редактор черновика пишет после первой отрисовки (ResizeObserver) — до неё человек не печатает
  await page.waitForFunction(() => !document.querySelector('.ds-card--draft')
    || parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ds-letter-sticky-bottom')) > 0);
  return { page, field, errors, count: (action) => requests.filter((r) => r === action).length };
}

// Строка курсора в окне: зеркало поля (те же шрифт, ширина, отступы, переносы) с текстом до курсора
function caretLine(page) {
  return page.evaluate(() => {
    const ta = document.querySelector('textarea.ds-input--letter');
    const cs = getComputedStyle(ta);
    const mirror = document.createElement('div');
    for (const p of ['boxSizing', 'width', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'borderTopWidth',
      'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth', 'fontFamily', 'fontSize', 'fontWeight', 'lineHeight',
      'letterSpacing', 'wordSpacing', 'tabSize', 'overflowWrap', 'wordBreak']) mirror.style[p] = cs[p];
    Object.assign(mirror.style, { position: 'absolute', visibility: 'hidden', whiteSpace: 'pre-wrap', top: '0', left: '0', borderStyle: 'solid' });
    mirror.textContent = ta.value.slice(0, ta.selectionEnd);
    const mark = document.createElement('span');
    mark.textContent = '​';
    mirror.append(mark);
    document.body.append(mirror);
    const top = ta.getBoundingClientRect().top + mark.offsetTop - ta.scrollTop;
    mirror.remove();
    const bottom = top + parseFloat(cs.lineHeight);
    const above = 0;
    const below = document.querySelector('.ds-btn--letter-publish')?.getBoundingClientRect().top ?? innerHeight;
    const notice = document.querySelector('.ds-notice--letter')?.getBoundingClientRect().bottom ?? 0;
    return { top: Math.round(top), bottom: Math.round(bottom), above, below: Math.round(below), notice: Math.round(notice),
      visible: top >= above - 0.5 && bottom <= below + 0.5 };
  });
}

const put = (page, at) => page.evaluate((at) => {
  const ta = document.querySelector('textarea.ds-input--letter');
  const pos = at === 'end' ? ta.value.length : at;
  ta.setSelectionRange(pos, pos);
}, at);

test('069: длинное письмо в узком окне — строка с курсором видна после каждого нажатия', async (t) => {
  const browser = await launch(t);
  const p = await openLetter(t, browser, await letterWorld({ drafts: true }));
  await p.field.fill(LONG);
  await p.field.focus();
  const check = async (what) => {
    await sleep(60);
    const c = await caretLine(p.page);
    assert.ok(c.visible, `${what}: строка курсора ${c.top}–${c.bottom}, видно ${c.above}–${c.below}`);
  };
  // В конце: буквы и Enter
  await put(p.page, 'end');
  for (const key of [...'шапку', 'Enter', ...'и носки', 'Enter', 'Enter', ...'ёлку']) {
    if (key === 'Enter') await p.page.keyboard.press(key); else await p.page.keyboard.type(key);
    await check(`конец письма, «${key}»`);
  }
  const end = await caretLine(p.page);
  assert.ok(end.notice <= 0, `плашка статуса ушла вверх вместе с письмом, а не прилипла: низ ${end.notice}`);
  // В середине: курсор выше видимой части (страница внизу) и ниже (страница вверху)
  for (const [where, scroll, at] of [['выше окна', 1e6, 700], ['ниже окна', 0, 2000], ['середина, перенос', 1e6, 1200]]) {
    await p.page.evaluate((y) => scrollTo(0, y), scroll);
    await put(p.page, at);
    await p.page.keyboard.type('ой', { delay: 20 });
    await check(`${where}: буквы`);
    await p.page.keyboard.press('Enter');
    await check(`${where}: Enter`);
  }
  // Вставка куска текста в середину
  await put(p.page, 900);
  await p.page.keyboard.insertText('\nвставка\nиз трёх\nстрок\n');
  await check('вставка в середину');
  assert.deepEqual(p.errors, []);
});

test('069: подстройка высоты без набора не двигает прокрутку — черновик и прежний редактор', async (t) => {
  const browser = await launch(t);
  for (const drafts of [true, false]) {
    const p = await openLetter(t, browser, await letterWorld({ drafts }));
    await p.field.fill(LONG);
    await sleep(100);
    const y = await p.page.evaluate(() => { scrollTo(0, Math.round(document.documentElement.scrollHeight / 2)); return scrollY; });
    assert.ok(y > 500, 'страница прокручена к середине письма');
    // Программная правка («Восстановить» — так же): браузер к курсору не прокручивает — прокрутка прежняя
    const after = await p.page.evaluate(() => {
      const ta = document.querySelector('textarea.ds-input--letter');
      ta.dispatchEvent(new Event('input'));
      const same = scrollY;
      ta.value += '\nещё строка';
      ta.dispatchEvent(new Event('input'));
      return [same, scrollY];
    });
    assert.deepEqual(after, [y, y], `${drafts ? 'черновик' : 'прежний редактор'}: прокрутка ${y} → ${after}`);
    assert.deepEqual(p.errors, []);
  }
});

test('069: одна правка черновика — сохранение через 5 с, не раньше', async (t) => {
  const browser = await launch(t);
  const p = await openLetter(t, browser, await letterWorld({ drafts: true }));
  await sleep(300);
  const before = p.count('wishlist.draft');
  await p.field.fill('Дорогой Санта!');
  await sleep(4000);
  assert.equal(p.count('wishlist.draft'), before, 'через 4 с — ещё не сохраняли');
  await sleep(2000);
  assert.equal(p.count('wishlist.draft'), before + 1, 'через 6 с — одно сохранение');
  assert.deepEqual(p.errors, []);
});
