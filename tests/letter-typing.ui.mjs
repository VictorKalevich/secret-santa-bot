// node --test tests/letter-typing.ui.mjs (Chrome или CHROME_PATH); Worker и D1 из локального тестового мира.
// 069 (specs/069-letter-typing/): длинное письмо в узком окне ПК (как Telegram Desktop — WebView на Chromium). Строка с
// курсором после каждого нажатия — в окне; плашка статуса (071) и кнопка «Опубликовать» (085) не липнут — прокручиваются
// вместе с письмом; подстройка высоты поля без набора не двигает прокрутку; черновик — через 5 с после правки. 073:
// обычного редактора нет — только черновик.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { startWorld, restoreFetch } from './support/world.mjs';
import { initData } from './support/auth.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const LONG = Array.from({ length: 40 }, (_, i) => `Строка письма ${i + 1}: шарф, варежки и что-нибудь ещё к празднику`).join('\n');

// Событие до жеребьёвки: владелец бота участвует, ещё двое — письмо можно править
async function letterWorld() {
  const w = await startWorld({});
  const owner = { id: 6901, name: 'Олег' };
  await w.say(owner, '/start ' + (await w.setup()).adminCode);
  await w.say(owner, owner.name);
  const event = (await w.api(owner, 'event.create', { participate: false, title: 'Ёлка' })).event.id;
  const code = /start=(inv_[a-z0-9]+)/.exec((await w.api(owner, 'admin.state', { event })).settings.invite_link)[1];
  for (const u of [{ id: 6911, name: 'Аня' }, { id: 6912, name: 'Боря' }]) { await w.say(u, '/start ' + code); await w.say(u, u.name); }
  await w.api(owner, 'admin.participate', { event, on: true });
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
    const bottom = top + mark.offsetHeight; // высота букв (и курсора), без межстрочного запаса
    mirror.remove();
    const above = 0;
    const below = innerHeight;
    const notice = document.querySelector('.ds-notice--letter')?.getBoundingClientRect().bottom ?? 0;
    return { top: Math.round(top), bottom: Math.round(bottom), above, below, notice: Math.round(notice),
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
  const p = await openLetter(t, browser, await letterWorld());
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

test('085: «Опубликовать» — на своём месте внизу письма, поверх экрана не висит', async (t) => {
  const browser = await launch(t);
  const z = await letterWorld();
  const p = await openLetter(t, browser, z);
  const publish = () => p.page.evaluate(() => {
    const b = document.querySelector('.ds-card--draft').lastElementChild, r = b.getBoundingClientRect();
    const card = b.previousElementSibling.getBoundingClientRect();
    return { text: b.textContent, y: Math.round(r.top + scrollY), shown: r.top < innerHeight && r.bottom > 0, whole: r.top >= 0 && r.bottom <= innerHeight,
      gap: Math.round(r.top - card.bottom) };
  });
  const scroll = (part) => p.page.evaluate((part) => scrollTo(0, Math.round((document.documentElement.scrollHeight - innerHeight) * part)), part);
  const walk = async (text) => {
    const at = [];
    for (const part of [0, 0.5, 1]) { await scroll(part); at.push(await publish()); }
    assert.deepEqual(at.map((b) => b.text), [text, text, text]);
    assert.deepEqual(at.map((b) => b.shown), [false, false, true], `«${text}»: видна только внизу`);
    assert.ok(at[2].whole, `«${text}»: внизу видна целиком`);
    assert.equal(new Set(at.map((b) => b.y)).size, 1, `«${text}»: место на странице не зависит от прокрутки`);
    assert.ok(at[2].gap > 0 && at[2].gap < 24, `«${text}»: сразу под кнопкой открытки, промежуток ${at[2].gap}`);
  };
  await p.field.fill(LONG);
  await walk('Опубликовать письмо');
  await p.page.locator('.ds-card--draft > .ds-btn:last-child').click();
  await p.page.waitForFunction(() => document.querySelector('.ds-card--draft').lastElementChild.textContent === 'Опубликовать изменения');
  await walk('Опубликовать изменения');
  await p.field.fill(LONG + '\nи ещё шапку');
  await walk('Опубликовать изменения');
  assert.deepEqual(p.errors, []);
});

test('069: подстройка высоты без набора не двигает прокрутку', async (t) => {
  const browser = await launch(t);
  const p = await openLetter(t, browser, await letterWorld());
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
  assert.deepEqual(after, [y, y], `прокрутка ${y} → ${after}`);
  assert.deepEqual(p.errors, []);
});

test('069: одна правка черновика — сохранение через 5 с, не раньше', async (t) => {
  const browser = await launch(t);
  const p = await openLetter(t, browser, await letterWorld());
  await sleep(300);
  const before = p.count('wishlist.draft');
  await p.field.fill('Дорогой Санта!');
  await sleep(4000);
  assert.equal(p.count('wishlist.draft'), before, 'через 4 с — ещё не сохраняли');
  await sleep(2000);
  assert.equal(p.count('wishlist.draft'), before + 1, 'через 6 с — одно сохранение');
  assert.deepEqual(p.errors, []);
});
