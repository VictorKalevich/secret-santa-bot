// 077 (specs/077-select-copy-links/): в Chrome со стилем, который Telegram для iOS вставляет в мини-приложение
// (research.md, R1; в Chrome -webkit-user-select — то же свойство, что user-select, поэтому запрет действует и здесь).
// Текст письма и сообщений выделяется мышью, кнопки, вкладки и размытое имя — нет, поля ввода — как раньше; адреса в
// письме и в переписке — ссылки у Санты, у подопечного, у организатора и в служебном просмотре; нажатие — tg.openLink
// (t.me — openTelegramLink) с точным адресом, страница никуда не уходит; длинный адрес — без горизонтальной прокрутки.
// node --test tests/select-links.ui.mjs (Chrome или CHROME_PATH).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { startWorld, restoreFetch } from './support/world.mjs';
import { initData } from './support/auth.mjs';
import { TELEGRAM_IOS_CSS } from './select-links.test.mjs';

const LONG = 'https://example.com/very/' + 'long-'.repeat(40) + 'end';
const LETTER = 'Дорогой Санта! Хочу варежки: https://example.com/mittens?size=m.\n'
  + 'Канал с идеями: https://t.me/santa_news\nИли книгу www.example.org/book (подойдёт).\nДлинная: ' + LONG;
const LETTER_LINKS = [
  ['https://example.com/mittens?size=m', 'https://example.com/mittens?size=m'],
  ['https://t.me/santa_news', 'https://t.me/santa_news'],
  ['www.example.org/book', 'https://www.example.org/book'],
  [LONG, LONG],
];
const FROM_SANTA = 'Привет! Такие подойдут? https://example.com/gloves';
const FROM_WARD = 'Да! А ещё вот: www.example.net/scarf.';

async function linksWorld() {
  const w = await startWorld();
  const owner = { id: 7701, name: 'Олег' };
  await w.say(owner, '/start ' + (await w.setup()).adminCode);
  await w.say(owner, owner.name);
  const event = (await w.api(owner, 'event.create', { participate: false, title: 'Ёлка' })).event.id;
  const code = /start=(inv_[a-z0-9]+)/.exec((await w.api(owner, 'admin.state', { event })).settings.invite_link)[1];
  const people = [{ id: 7711, name: 'Аня' }, { id: 7712, name: 'Боря' }, { id: 7713, name: 'Вера' }];
  for (const u of people) { await w.say(u, '/start ' + code); await w.say(u, u.name); }
  const api = (u, action, body = {}) => w.api(u, action, { event, ...body });
  const [anya] = people;
  await api(anya, 'wishlist.save', { text: LETTER });
  await api(owner, 'admin.draw');
  const santaId = w.query('SELECT santa FROM pairs WHERE event_id = ? AND ward = ?', event, anya.id)[0].santa;
  const santa = people.find((u) => u.id === santaId);
  await api(santa, 'message.send', { to: 'ward', text: FROM_SANTA });
  await api(anya, 'message.send', { to: 'santa', text: FROM_WARD });
  return { w, owner, anya, santa, event };
}

// Страница: заглушка SDK (открытые ссылки — в window.__opened), стиль Telegram для iOS — последним в <head>, как его
// дописывает клиент после загрузки документа
async function openApp(t, browser, z, user, width = 320) {
  const page = await browser.newPage({ viewport: { width, height: 720 } });
  t.after(() => page.close());
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  page.on('dialog', (d) => d.accept());
  await page.addInitScript((css) => {
    window.__opened = [];
    window.Telegram = { WebApp: {
      initData: '', isActive: true, ready() {}, expand() {}, isVersionAtLeast: () => false, onEvent() {},
      openLink: (url) => window.__opened.push(['web', url]),
      openTelegramLink: (url) => window.__opened.push(['tg', url]),
    } };
    document.addEventListener('DOMContentLoaded', () => {
      const style = document.createElement('style');
      style.textContent = css;
      document.head.appendChild(style);
    });
  }, TELEGRAM_IOS_CSS);
  await page.route('**/*', async (route) => {
    const req = route.request(), url = new URL(req.url());
    if (url.host !== 'w.test') return route.abort();
    const res = await z.w.request(url.pathname, { method: req.method(), headers: req.headers(), body: req.postData() });
    await route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: await res.text() });
  });
  await page.goto(`https://w.test/app?event=${z.event}#tgWebAppData=` + encodeURIComponent(initData(user)));
  return { page, errors };
}

const selectOf = (loc) => loc.evaluate((el) => getComputedStyle(el).getPropertyValue('user-select'));
const links = (loc) => loc.locator('a.ds-link').evaluateAll((as) => as.map((a) => [a.textContent, a.getAttribute('href')]));
// Мышью от начала до конца первой строки элемента → выделенный текст
async function dragSelect(page, loc) {
  await page.evaluate(() => getSelection().removeAllRanges());
  const box = await loc.evaluate((el) => {
    const r = document.createRange();
    r.selectNodeContents(el);
    const first = r.getClientRects()[0];
    return { x: first.left, y: first.top + first.height / 2, w: first.width };
  });
  await page.mouse.move(box.x + 2, box.y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.w / 2, box.y, { steps: 5 });
  await page.mouse.move(box.x + box.w - 2, box.y, { steps: 5 });
  await page.mouse.up();
  return page.evaluate(() => getSelection().toString());
}
const noScroll = (page) => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

test('077: текст выделяется при стиле Telegram для iOS, элементы управления — нет; ссылки в письмах и переписке', async (t) => {
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' });
  t.after(() => browser.close());
  t.after(restoreFetch);
  const z = await linksWorld();

  // ---------- Санта: «Подопечный» ----------
  const { page, errors } = await openApp(t, browser, z, z.santa);
  await page.locator('.ds-tab', { hasText: 'Подопечный' }).click();
  const letter = page.locator('#main .ds-letter');
  await letter.waitFor({ timeout: 5000 });
  assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('user-select')), 'none',
    'стиль Telegram для iOS действует (у <html> выделение запрещено)');
  assert.equal(await letter.textContent(), LETTER, 'текст письма прежний');
  assert.deepEqual(await links(letter), LETTER_LINKS);
  assert.equal(await selectOf(letter), 'text');
  const picked = await dragSelect(page, letter);
  assert.ok(picked.length > 5 && LETTER.startsWith(picked.trim().slice(0, 5)), `выделение в письме: «${picked}»`);
  assert.equal(await selectOf(page.locator('#main .ds-ward-card__name--hidden')), 'none', 'размытое имя не выделяется');
  assert.equal(await selectOf(page.locator('.ds-tab').first()), 'none', 'вкладка не выделяется');
  const showName = page.locator('#main .ds-btn', { hasText: 'Показать имя' });
  assert.equal(await selectOf(showName), 'none', 'кнопка не выделяется');
  assert.equal(await dragSelect(page, showName), '', 'протяжка по кнопке ничего не выделяет');
  assert.equal(await selectOf(page.locator('#main .ds-ward-card__name')), 'text', 'показанное имя выделяется');
  assert.ok(await noScroll(page), 'длинный адрес — без горизонтальной прокрутки');

  const before = page.url();
  await letter.locator('a.ds-link').nth(0).click();
  await letter.locator('a.ds-link').nth(1).click();
  await letter.locator('a.ds-link').nth(2).click();
  assert.deepEqual(await page.evaluate(() => window.__opened), [
    ['web', 'https://example.com/mittens?size=m'], ['tg', 'https://t.me/santa_news'], ['web', 'https://www.example.org/book']]);
  assert.equal(page.url(), before, 'страница никуда не ушла');

  // Переписка: своё сообщение и сообщение подопечного — со ссылками и выделяются; поле ответа — как раньше
  await page.locator('#main .ds-btn', { hasText: 'Написать подопечному' }).click();
  const chat = page.locator('.ds-sheet .ds-chat');
  await chat.locator('.ds-chat__msg').nth(1).waitFor({ timeout: 5000 });
  const mine = chat.locator('.ds-chat__msg--mine'), theirs = chat.locator('.ds-chat__msg--theirs');
  assert.deepEqual(await links(mine), [['https://example.com/gloves', 'https://example.com/gloves']]);
  assert.deepEqual(await links(theirs), [['www.example.net/scarf', 'https://www.example.net/scarf']]);
  assert.ok((await mine.textContent()).startsWith(FROM_SANTA) && (await theirs.textContent()).startsWith(FROM_WARD), 'тексты сообщений прежние');
  assert.equal(await selectOf(mine), 'text');
  assert.ok((await dragSelect(page, theirs)).length > 3, 'сообщение собеседника выделяется мышью');
  const colors = await page.evaluate(() => {
    const c = (sel) => getComputedStyle(document.querySelector(sel)).color;
    return { mine: c('.ds-chat__msg--mine'), mineLink: c('.ds-chat__msg--mine .ds-link'), theirs: c('.ds-chat__msg--theirs'), theirsLink: c('.ds-chat__msg--theirs .ds-link') };
  });
  assert.equal(colors.mineLink, colors.mine, 'в своём пузыре ссылка цветом текста');
  assert.notEqual(colors.theirsLink, colors.theirs, 'в пузыре собеседника ссылка цветом ссылки');
  assert.notEqual(await selectOf(page.locator('.ds-sheet textarea')), 'none', 'поле ответа не задето');
  await theirs.locator('a.ds-link').click();
  assert.deepEqual((await page.evaluate(() => window.__opened)).at(-1), ['web', 'https://www.example.net/scarf']);
  assert.deepEqual(errors, []);

  // ---------- Подопечный: переписка с Сантой ----------
  const ward = await openApp(t, browser, z, z.anya);
  await ward.page.locator('.ds-tab', { hasText: 'Письмо' }).click();
  await ward.page.locator('#main .ds-btn', { hasText: 'Написать Санте' }).click();
  const wardChat = ward.page.locator('.ds-sheet .ds-chat');
  await wardChat.locator('.ds-chat__msg').nth(1).waitFor({ timeout: 5000 });
  assert.deepEqual(await links(wardChat.locator('.ds-chat__msg--theirs')), [['https://example.com/gloves', 'https://example.com/gloves']]);
  assert.deepEqual(await links(wardChat.locator('.ds-chat__msg--mine')), [['www.example.net/scarf', 'https://www.example.net/scarf']]);
  assert.deepEqual(ward.errors, []);

  // ---------- Организатор: письмо участника и служебный просмотр ----------
  const org = await openApp(t, browser, z, z.owner);
  await org.page.locator('.ds-tab', { hasText: 'Управление' }).click();
  await org.page.locator('#main .ds-menu__item', { hasText: 'Список участников' }).click();
  await org.page.locator('#main .ds-list-item', { hasText: 'Аня' }).locator('.ds-icon-btn[title="Действия с участником"]').click();
  await org.page.locator('.ds-sheet .ds-btn', { hasText: 'Открыть письмо' }).click();
  const orgLetter = org.page.locator('.ds-sheet', { hasText: 'Письмо: Аня' }).locator('.ds-letter');
  await orgLetter.waitFor({ timeout: 5000 });
  assert.deepEqual(await links(orgLetter), LETTER_LINKS);
  assert.ok((await dragSelect(org.page, orgLetter)).length > 5, 'письмо у организатора выделяется');
  await org.page.locator('.ds-sheet .ds-icon-btn[title="Закрыть"]').click();
  await org.page.locator('#heroBack').click();
  await org.page.locator('#main .ds-menu__item', { hasText: 'Открыть служебный просмотр' }).click();
  await org.page.locator('.ds-sheet input.ds-input').fill('ОТКРЫТЬ');
  await org.page.locator('.ds-sheet .ds-btn', { hasText: 'Войти' }).click();
  await org.page.locator('.ds-sheet select.ds-input').selectOption(String(z.anya.id));
  await org.page.locator('.ds-sheet .ds-btn', { hasText: 'Открыть участника' }).click();
  const vaultLetter = org.page.locator('.ds-sheet .ds-card.ds-letter');
  await vaultLetter.waitFor({ timeout: 5000 });
  assert.deepEqual(await links(vaultLetter), LETTER_LINKS);
  const vaultChats = org.page.locator('.ds-sheet .ds-chat');
  assert.deepEqual(await links(vaultChats.first()), [['https://example.com/gloves', 'https://example.com/gloves'], ['www.example.net/scarf', 'https://www.example.net/scarf']]);
  assert.deepEqual(org.errors, []);
});
