// node --test tests/letter-stamp.ui.mjs (Chrome или CHROME_PATH); Worker и D1 из локального тестового мира.
// 070 (specs/070-letter-read-stamp/): печать «Прочитано» на вкладке «Письмо». Вид: 15 открыток и письмо без открытки ×
// светлая и тёмная тема × 320 px — печать видна, своими цветами, не заходит на бумагу открытки, наклейку, поле и текст,
// нажатие проходит сквозь неё; слово каждого из 11 языков — одной строкой в ширине письма. Поведение: правка — бледная с
// подписью, вернули текст — яркая; «Сохранить» и «Опубликовать изменения» — печати нет до нового открытия Сантой;
// черновик изменений после повторного входа — бледная, подпись в плашке; событие завершено — яркая.
// Снимки печати для глаз — test-results/070-*.png.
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
    await page.locator('.ds-stamped').waitFor();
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

const meets = (a, b) => !!a && !!b && a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;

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

test('070: черновики — черновик изменений бледная и подпись в плашке, «Опубликовать изменения» — без печати', async (t) => {
  const browser = await launch(t);
  const z = await stampWorld({ drafts: true });
  const ru = DICTIONARIES.ru.app;
  await z.draft(LETTER + '\nИ носки.');
  const p = await openAnya(t, browser, z);
  let m = await measure(p.page);
  assertPlaced(m, 'черновик изменений');
  assert.ok(m.faded, 'бледная');
  assert.ok(m.notice.includes(ru['app.event.letter.readPrevious']), `плашка: ${m.notice}`);
  assert.ok(!m.notice.includes(ru['app.event.draft.seesPrevious']));
  await shot(p.page, 'draft-faded');
  await p.page.locator('.ds-btn--letter-publish').click();
  await p.page.waitForFunction(() => document.querySelector('.ds-stamp').hidden);
  m = await measure(p.page);
  assert.ok(m.hidden && !m.on, 'после публикации изменений — печати нет');
  assert.ok(m.notice.includes(ru['app.event.draft.seesLetter']), `плашка: ${m.notice}`);
  assert.equal(await z.isRead(), false);
  // Публикация без изменений печать не снимает: Санта открыл, черновик вернули к письму и опубликовали
  await z.santaOpens();
  await p.open();
  assert.equal((await measure(p.page)).faded, false);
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
