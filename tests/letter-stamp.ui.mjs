// node --test tests/letter-stamp.ui.mjs (Chrome или CHROME_PATH); Worker и D1 из локального тестового мира.
// 070 (specs/070-letter-read-stamp/): печать «Прочитано» на вкладке «Письмо». Вид: 15 открыток и письмо без открытки ×
// светлая и тёмная тема × 320 px — печать видна, своими цветами, не заходит на бумагу открытки, наклейку, поле и текст,
// нажатие проходит сквозь неё; слово каждого из 11 языков — одной строкой в ширине письма. Поведение: правка — бледная с
// подписью, вернули текст — яркая; «Сохранить» и «Опубликовать изменения» — печати нет до нового открытия Сантой;
// черновик изменений после повторного входа — бледная, подпись в плашке; событие завершено — яркая.
// 071 (specs/071-letter-editor-layout/): письмо без черновиков — над письмом ничего, «Раскрасить письмо» прямо над
// «Сохранить»; редактор черновика — печать в строке плашки на высоте «Опубликовано» / «Черновик изменений» (11 языков ×
// 320 px: в плашке, не на заголовке и пояснении, одной строкой), обёртки печати вокруг письма нет, пояснения «доступно
// Санте» нет, плашка при прокрутке уходит вверх. Снимки печати для глаз — test-results/070-*.png, 071-*.png.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { startWorld, restoreFetch } from './support/world.mjs';
import { initData } from './support/auth.mjs';
import { POSTCARDS } from '../src/looks.js';
import { LANGUAGES, DICTIONARIES } from '../src/i18n/index.js';

const OUT = new URL('../test-results/', import.meta.url);
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const LETTER = 'Дорогой Санта!\n\nМечтаю о тёплом шарфе и хорошей книге.\n\nС любовью, Аня';

// Тема Telegram: SDK заблокирован — переменные темы ставим сами, как tests/screenshots.mjs (011)
const LIGHT = { '--tg-color-scheme': 'light' };
const DARK = {
  '--tg-color-scheme': 'dark', '--tg-theme-bg-color': '#1c1c1e', '--tg-theme-secondary-bg-color': '#0f0f10',
  '--tg-theme-section-bg-color': '#1c1c1e', '--tg-theme-text-color': '#ffffff', '--tg-theme-hint-color': '#8d8e93',
  '--tg-theme-link-color': '#64b5ef', '--tg-theme-button-color': '#3e88f7', '--tg-theme-button-text-color': '#ffffff',
};

// Событие после жеребьёвки: Аня, Боря, Вера; письмо Ани опубликовано, Санта его открыл
async function stampWorld({ drafts = false } = {}) {
  const w = await startWorld({});
  const owner = { id: 7001, name: 'Олег' };
  await w.say(owner, '/start ' + (await w.setup()).adminCode);
  await w.say(owner, owner.name);
  const event = (await w.api(owner, 'event.create', { participate: false, title: 'Ёлка' })).event.id;
  const code = /start=(inv_[a-z0-9]+)/.exec((await w.api(owner, 'admin.state', { event })).settings.invite_link)[1];
  const [anya, ...rest] = [{ id: 7101, name: 'Аня' }, { id: 7102, name: 'Боря' }, { id: 7103, name: 'Вера' }];
  for (const u of [anya, ...rest]) { await w.say(u, '/start ' + code); await w.say(u, u.name); }
  if (drafts) await w.api(owner, 'admin.game', { event, letter_drafts: true });
  const api = (u, action, body = {}) => w.api(u, action, { event, ...body });
  const draftBody = async (text) => {
    const d = (await api(anya, 'event.get')).member.draft;
    return { text, revision: d.revision, joined_at: d.joined_at };
  };
  const z = {
    w, owner, anya, event, api,
    publish: async (text) => (drafts ? api(anya, 'wishlist.publish', await draftBody(text)) : api(anya, 'wishlist.save', { text })),
    draft: async (text) => api(anya, 'wishlist.draft', await draftBody(text)),
    santaOpens: async () => {
      const santa = w.query('SELECT santa FROM pairs WHERE event_id = ? AND ward = ?', event, anya.id)[0].santa;
      await w.api({ id: santa, name: [owner, ...rest].find((u) => u.id === santa)?.name }, 'ward.get', { event });
    },
    isRead: async () => (await api(anya, 'event.get')).member.letter_read,
  };
  await z.publish(LETTER);
  await w.api(owner, 'admin.draw', { event });
  await z.santaOpens();
  return z;
}

async function launch(t) {
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' });
  t.after(() => browser.close());
  t.after(restoreFetch);
  return browser;
}

// Страница Ани в окне 320 px: заглушка SDK Telegram, тема, всё — через мир
async function openAnya(t, browser, z, { dark = false, width = 320 } = {}) {
  const page = await browser.newPage({ viewport: { width, height: 720 } });
  t.after(() => page.close());
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((vars) => {
    window.Telegram = { WebApp: { initData: '', isActive: true, ready() {}, expand() {}, isVersionAtLeast: () => false, onEvent() {} } };
    document.addEventListener('DOMContentLoaded', () => {
      for (const [k, v] of Object.entries(vars)) document.documentElement.style.setProperty(k, v);
    });
  }, dark ? DARK : LIGHT);
  await page.route('**/*', async (route) => {
    const req = route.request(), url = new URL(req.url());
    if (url.host !== 'w.test') return route.abort();
    const res = await z.w.request(url.pathname, { method: req.method(), headers: req.headers(), body: req.postData() });
    await route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: await res.text() });
  });
  // Тот же адрес с # Chrome не загружает заново (переход внутри документа) — у каждого входа свой параметр
  let visit = 0;
  const open = async () => {
    await page.goto(`https://w.test/app?event=${z.event}&visit=${++visit}#tgWebAppData=` + encodeURIComponent(initData(z.anya)));
    // После жеребьёвки при непустом письме открывается «Подопечный»; первая вкладка — «Письмо»
    await page.locator('#tabs .ds-tab').first().click();
    await page.locator('.ds-stamp').waitFor({ state: 'attached' });
    await sleep(50); // requestAnimationFrame(update) редактора
  };
  await open();
  return { page, errors, open };
}

// Печать и её соседи: прямоугольники в окне (у повёрнутой печати — описанный), наклейка открытки — ::after
function measure(page) {
  return page.evaluate(() => {
    const box = (r) => r && { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
    const stamp = document.querySelector('.ds-stamp');
    const wrap = stamp.parentElement;
    const word = stamp.querySelector('.ds-stamp__word');
    const card = wrap.querySelector('.ds-postcard');
    let sticker = null;
    if (card) {
      const c = card.getBoundingClientRect(), a = getComputedStyle(card, '::after');
      const right = c.right - parseFloat(a.right), top = c.top + parseFloat(a.top);
      sticker = { left: right - parseFloat(a.width), top, right, bottom: top + parseFloat(a.height) };
    }
    const text = wrap.querySelector('textarea, .ds-letter, .ds-text-muted');
    const r = stamp.getBoundingClientRect();
    const cs = getComputedStyle(stamp);
    const hit = stamp.hidden ? null : document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
    return {
      hidden: stamp.hidden || cs.display === 'none',
      card: card ? [...card.classList].find((c) => c.startsWith('ds-postcard--')).slice(13) : '',
      lang: document.documentElement.lang,
      on: wrap.classList.contains('ds-stamped--on'),
      faded: stamp.classList.contains('ds-stamp--faded'),
      opacity: Number(cs.opacity),
      stamp: box(r), wrap: box(wrap.getBoundingClientRect()),
      paper: box(wrap.querySelector('.ds-postcard__paper')?.getBoundingClientRect()),
      sticker, text: box(text?.getBoundingClientRect()),
      height: stamp.offsetHeight, size: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ds-size-stamp')),
      word: word.textContent, wordOver: word.scrollWidth > word.clientWidth + 0.5,
      bg: cs.backgroundColor, color: cs.color, label: stamp.getAttribute('aria-label'),
      passes: hit !== null && !stamp.contains(hit),
      hint: [...document.querySelectorAll('.ds-hint')].filter((e) => !e.hidden).map((e) => e.textContent),
      notice: document.querySelector('.ds-notice--letter')?.textContent ?? '',
    };
  });
}

// 071: печать в строке плашки черновика, заголовок и пояснение (у пояснения — строки текста, не блок)
function measureInline(page) {
  return page.evaluate(() => {
    const box = (r) => r && { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
    const notice = document.querySelector('.ds-notice--letter');
    const stamp = notice.querySelector('.ds-stamp');
    const title = notice.querySelector('strong');
    const word = stamp.querySelector('.ds-stamp__word');
    const cs = getComputedStyle(stamp);
    const r = stamp.getBoundingClientRect();
    const hit = stamp.hidden ? null : document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
    const lines = [...notice.querySelectorAll('.ds-hint')].filter((e) => !e.hidden && e.textContent).flatMap((e) => {
      const range = document.createRange();
      range.selectNodeContents(e);
      return [...range.getClientRects()].map(box);
    });
    return {
      hidden: stamp.hidden || cs.display === 'none',
      inline: stamp.classList.contains('ds-stamp--inline'),
      wrapped: document.querySelectorAll('.ds-stamped').length,
      stamps: document.querySelectorAll('.ds-stamp').length,
      lang: document.documentElement.lang,
      faded: stamp.classList.contains('ds-stamp--faded'),
      opacity: Number(cs.opacity),
      stamp: box(r), title: box(title.getBoundingClientRect()), notice: box(notice.getBoundingClientRect()), lines,
      titleText: title.textContent, position: getComputedStyle(notice).position,
      height: stamp.offsetHeight, size: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ds-size-stamp')),
      word: word.textContent, wordOver: word.scrollWidth > word.clientWidth + 0.5,
      bg: cs.backgroundColor, color: cs.color, label: stamp.getAttribute('aria-label'),
      passes: hit !== null && !stamp.contains(hit),
      text: notice.textContent,
    };
  });
}

const meets = (a, b) => !!a && !!b && a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;

// Печать в плашке черновика — на высоте заголовка, справа от него, внутри плашки, одной строкой, ничего не закрывает
function assertInline(m, what) {
  assert.equal(m.hidden, false, `${what}: печать видна`);
  assert.ok(m.inline, `${what}: печать в строке плашки`);
  assert.equal(m.stamps, 1, `${what}: одна печать`);
  assert.equal(m.wrapped, 0, `${what}: письмо без обёртки печати`);
  assert.equal(m.bg, 'rgb(255, 250, 240)', `${what}: бумага печати`);
  assert.equal(m.color, 'rgb(142, 27, 22)', `${what}: чернила печати`);
  assert.equal(m.height, m.size, `${what}: слово в одну строку (высота ${m.height})`);
  assert.equal(m.wordOver, false, `${what}: слово «${m.word}» помещается`);
  const mid = (b) => (b.top + b.bottom) / 2;
  assert.ok(Math.abs(mid(m.stamp) - mid(m.title)) <= 1, `${what}: на высоте заголовка (${mid(m.stamp)} и ${mid(m.title)})`);
  assert.ok(m.stamp.left >= m.title.right - 0.5, `${what}: справа от заголовка`);
  assert.ok(m.stamp.left >= m.notice.left - 0.5 && m.stamp.right <= m.notice.right + 0.5
    && m.stamp.top >= m.notice.top - 0.5 && m.stamp.bottom <= m.notice.bottom + 0.5,
  `${what}: внутри плашки ${JSON.stringify([m.stamp, m.notice])}`);
  for (const l of m.lines) assert.ok(!meets(m.stamp, l), `${what}: пояснение открыто ${JSON.stringify([m.stamp, l])}`);
  assert.ok(m.passes, `${what}: нажатие проходит сквозь печать`);
}

// Яркая печать стоит на своём месте и ничего не закрывает
function assertPlaced(m, what) {
  assert.equal(m.hidden, false, `${what}: печать видна`);
  assert.ok(m.on, `${what}: место под печать`);
  assert.ok(m.stamp.width > 20 && m.stamp.height > 20, `${what}: размер ${m.stamp.width}×${m.stamp.height}`);
  assert.equal(m.bg, 'rgb(255, 250, 240)', `${what}: бумага печати`);
  assert.equal(m.color, 'rgb(142, 27, 22)', `${what}: чернила печати`);
  assert.equal(m.height, m.size, `${what}: слово в одну строку (высота ${m.height})`);
  assert.equal(m.wordOver, false, `${what}: слово «${m.word}» помещается`);
  assert.ok(m.stamp.left >= m.wrap.left - 0.5 && m.stamp.right <= m.wrap.right + 0.5, `${what}: в ширине письма`);
  assert.ok(m.stamp.top >= m.wrap.top - 0.5, `${what}: не выше письма`);
  if (m.paper) {
    assert.ok(m.stamp.bottom <= m.paper.top + 0.5, `${what}: не на бумаге (низ печати ${m.stamp.bottom}, бумага ${m.paper.top})`);
    assert.ok(!meets(m.stamp, m.sticker), `${what}: наклейка открыта ${JSON.stringify([m.stamp, m.sticker])}`);
  } else {
    assert.ok(!meets(m.stamp, m.text), `${what}: текст и поле открыты ${JSON.stringify([m.stamp, m.text])}`);
  }
  assert.ok(m.passes, `${what}: нажатие проходит сквозь печать`);
}

const shot = (page, name) => page.locator('.ds-stamped').screenshot({ path: fileURLToPath(new URL(`070-${name}.png`, OUT)) });
const shotNotice = (page, name) => page.locator('.ds-notice--letter').screenshot({ path: fileURLToPath(new URL(`071-${name}.png`, OUT)) });

test('070: печать на 15 открытках и без открытки, светлая и тёмная тема, 320 px', async (t) => {
  const browser = await launch(t);
  const z = await stampWorld();
  const ru = DICTIONARIES.ru.app;
  for (const dark of [false, true]) {
    const p = await openAnya(t, browser, z, { dark });
    for (const card of ['', ...POSTCARDS.map((c) => c.id)]) {
      await z.api(z.anya, 'card.set', { card });
      await p.open();
      const what = `${card || 'без открытки'}${dark ? ' (тёмная)' : ''}`;
      const m = await measure(p.page);
      assert.equal(m.card, card, what);
      assertPlaced(m, what);
      assert.equal(m.faded, false, `${what}: яркая`);
      assert.equal(m.opacity, 1);
      assert.equal(m.word, ru['app.event.letter.stamp']);
      assert.equal(m.label, ru['app.event.letter.stampRead']);
      await shot(p.page, `${card || 'plain'}-${dark ? 'dark' : 'light'}`);
    }
    assert.deepEqual(p.errors, []);
  }
  assert.equal(await z.isRead(), true, 'смена открытки печать не сбрасывает');
});

test('070: слово печати на 11 языках — одной строкой в ширине письма (открытка и без неё)', async (t) => {
  const browser = await launch(t);
  const z = await stampWorld();
  const p = await openAnya(t, browser, z);
  for (const card of ['', 'aurora']) {
    await z.api(z.anya, 'card.set', { card });
    for (const lang of LANGUAGES) {
      await z.w.api(z.anya, 'lang.set', { lang });
      await p.open();
      const m = await measure(p.page);
      const what = `${lang}, ${card || 'без открытки'}`;
      assert.deepEqual([m.lang, m.card], [lang, card], what);
      assert.equal(m.word, DICTIONARIES[lang].app['app.event.letter.stamp'], what);
      assertPlaced(m, what);
      if (card) await shot(p.page, `lang-${lang}`);
    }
  }
  assert.deepEqual(p.errors, []);
});

test('070: правка — бледная с подписью, вернули — яркая; «Сохранить» — без печати до нового открытия', async (t) => {
  const browser = await launch(t);
  const z = await stampWorld();
  const ru = DICTIONARIES.ru.app;
  await z.api(z.anya, 'card.set', { card: 'night' });
  const p = await openAnya(t, browser, z);
  const field = p.page.locator('textarea.ds-input--letter');
  assert.equal((await measure(p.page)).faded, false);
  // 071: над письмом в карточке ничего нет, «Раскрасить письмо» — прямо над «Сохранить», последней
  const layout = await p.page.evaluate((labels) => {
    const kids = [...document.querySelector('.ds-stamped').parentElement.children];
    const btn = (text) => kids.findIndex((e) => e.tagName === 'BUTTON' && e.textContent === text);
    return { first: kids[0].classList.contains('ds-stamped'), card: btn(labels[0]), save: btn(labels[1]), last: kids.length - 1 };
  }, [ru['app.event.card.button'], ru['app.core.save']]);
  assert.ok(layout.first, 'письмо — первым в карточке');
  assert.deepEqual([layout.card, layout.save], [layout.last - 1, layout.last], JSON.stringify(layout));
  await field.focus();
  await p.page.keyboard.press('End');
  await p.page.keyboard.press('Control+End');
  await p.page.keyboard.type('!');
  let m = await measure(p.page);
  assertPlaced(m, 'правка');
  assert.ok(m.faded && m.opacity < 1, 'правка: бледная');
  assert.equal(m.label, ru['app.event.letter.readPrevious']);
  assert.ok(m.hint.includes(ru['app.event.letter.readPrevious']), 'подпись под открыткой');
  await shot(p.page, 'faded');
  await p.page.keyboard.press('Backspace');
  m = await measure(p.page);
  assert.ok(!m.faded && m.opacity === 1, 'вернули текст — яркая');
  assert.ok(!m.hint.includes(ru['app.event.letter.readPrevious']), 'подписи нет');
  // Новая публикация: печати нет
  await p.page.keyboard.type('\nИ носки.');
  await p.page.getByRole('button', { name: ru['app.core.save'] }).click();
  await p.page.waitForFunction(() => document.querySelector('.ds-stamp').hidden);
  m = await measure(p.page);
  assert.ok(m.hidden && !m.on, 'после «Сохранить» — печати и места под неё нет');
  assert.ok(!m.hint.includes(ru['app.event.letter.readPrevious']));
  assert.equal(await z.isRead(), false);
  // Санта открыл новое письмо — после входа печать снова есть
  await z.santaOpens();
  await p.open();
  assertPlaced(await measure(p.page), 'после нового открытия');
  assert.deepEqual(p.errors, []);
});

test('070, 071: черновики — печать в строке плашки: бледная у черновика изменений, «Опубликовать изменения» — без печати', async (t) => {
  const browser = await launch(t);
  const z = await stampWorld({ drafts: true });
  const ru = DICTIONARIES.ru.app;
  await z.draft(LETTER + '\nИ носки.');
  const p = await openAnya(t, browser, z);
  let m = await measureInline(p.page);
  assertInline(m, 'черновик изменений');
  assert.equal(m.titleText, ru['app.event.draft.changes']);
  assert.ok(m.faded && m.opacity < 1, 'бледная');
  assert.equal(m.label, ru['app.event.letter.readPrevious']);
  assert.ok(m.text.includes(ru['app.event.letter.readPrevious']), `плашка: ${m.text}`);
  assert.ok(!m.text.includes(ru['app.event.draft.seesPrevious']));
  await shotNotice(p.page, 'draft-faded');
  // «Раскрасить письмо» — прямо над «Опубликовать изменения», последней
  const order = await p.page.evaluate((label) => {
    const publish = document.querySelector('.ds-btn--letter-publish');
    return [publish.previousElementSibling?.textContent === label, publish.nextElementSibling === null];
  }, ru['app.event.card.button']);
  assert.deepEqual(order, [true, true], 'кнопка открытки над публикацией');
  await p.page.locator('.ds-btn--letter-publish').click();
  await p.page.waitForFunction(() => document.querySelector('.ds-stamp').hidden);
  m = await measureInline(p.page);
  assert.ok(m.hidden, 'после публикации изменений — печати нет');
  assert.equal(m.titleText, ru['app.event.draft.published']);
  assert.deepEqual(m.lines, [], `пояснения «доступно Санте» нет: ${m.text}`);
  assert.equal(await z.isRead(), false);
  // Санта открыл опубликованное — «✅ Опубликовано» и яркая печать в одной строке, пояснения нет
  await z.santaOpens();
  await p.open();
  m = await measureInline(p.page);
  assertInline(m, 'опубликовано, прочитано');
  assert.equal(m.titleText, ru['app.event.draft.published']);
  assert.ok(!m.faded && m.opacity === 1, 'яркая');
  assert.equal(m.label, ru['app.event.letter.stampRead']);
  assert.deepEqual(m.lines, []);
  await shotNotice(p.page, 'published-read');
  assert.deepEqual(p.errors, []);
});

test('071: печать в плашке на 11 языках × 320 px — «Опубликовано» и «Черновик изменений», светлая и тёмная тема', async (t) => {
  const browser = await launch(t);
  const z = await stampWorld({ drafts: true });
  for (const dark of [false, true]) {
    const p = await openAnya(t, browser, z, { dark });
    for (const lang of LANGUAGES) {
      const app = DICTIONARIES[lang].app;
      await z.w.api(z.anya, 'lang.set', { lang });
      for (const [key, faded] of [['app.event.draft.published', false], ['app.event.draft.changes', true]]) {
        if (faded) await z.draft(LETTER + '\nИ носки.'); else await z.draft(LETTER);
        await p.open();
        const m = await measureInline(p.page);
        const what = `${lang}, ${key.slice(16)}${dark ? ' (тёмная)' : ''}`;
        assert.equal(m.lang, lang, what);
        assert.equal(m.titleText, app[key], what);
        assert.equal(m.word, app['app.event.letter.stamp'], what);
        assert.equal(m.faded, faded, what);
        assertInline(m, what);
        if (!dark) await shotNotice(p.page, `${lang}-${faded ? 'faded' : 'read'}`);
      }
    }
    await z.w.api(z.anya, 'lang.set', { lang: 'ru' });
    assert.deepEqual(p.errors, []);
  }
});

test('071: плашка черновика не липнет — при прокрутке уходит вверх вместе с письмом', async (t) => {
  const browser = await launch(t);
  const z = await stampWorld({ drafts: true });
  const long = Array.from({ length: 40 }, (_, i) => `Строка ${i + 1}: шарф, варежки и книга`).join('\n');
  await z.publish(long);
  await z.santaOpens();
  const p = await openAnya(t, browser, z);
  const before = await measureInline(p.page);
  assertInline(before, 'длинное письмо до прокрутки');
  assert.notEqual(before.position, 'sticky');
  await p.page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await sleep(50);
  const after = await measureInline(p.page);
  assert.ok(after.notice.bottom <= 0, `плашка ушла вверх: низ ${after.notice.bottom}`);
  assert.ok(await p.page.evaluate(() => scrollY > 500), 'страница прокручена');
  assert.deepEqual(p.errors, []);
});

test('070: завершённое событие — письмо только для чтения, печать яркая', async (t) => {
  const browser = await launch(t);
  const z = await stampWorld();
  await z.w.api(z.owner, 'admin.event.finish', { event: z.event });
  for (const card of ['gingerbread', '']) {
    await z.api(z.anya, 'card.set', { card }).catch(() => z.w.sql(`UPDATE members SET card = '${card}' WHERE user_id = ${z.anya.id}`));
    const p = await openAnya(t, browser, z);
    assert.equal(await p.page.locator('textarea').count(), 0, 'только для чтения');
    const m = await measure(p.page);
    assert.equal(m.card, card);
    assertPlaced(m, `только для чтения, ${card || 'без открытки'}`);
    assert.equal(m.faded, false);
    await shot(p.page, `read-only-${card || 'plain'}`);
    assert.deepEqual(p.errors, []);
  }
});
