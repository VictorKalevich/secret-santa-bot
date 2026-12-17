// 081 (specs/081-chat-remind-receipts/): в Chrome — «🔔 Напомнить об ответе» под «Написать подопечному»: причина отказа без
// окна, отказ в окне — ничего не уходит, подтверждение — одно сообщение подопечному; в завершённом больше недели назад кнопки
// нет. Галочки: у Санты галочка → галочка с чертой вживую (опрос), у подопечного — при новом открытии или с ответом Санты; у чужих
// сообщений галочек нет. 320 px × 11 языков — без горизонтальной прокрутки. Снимки — при SHOTS=<папка>.
// node --test tests/chat-receipts.ui.mjs (Chrome или CHROME_PATH).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { startWorld, restoreFetch } from './support/world.mjs';
import { initData } from './support/auth.mjs';
import { LANGUAGES, t as text } from '../src/i18n/index.js';

const ASK = 'Отправить подопечному напоминание, что Санта ждёт ответа?';

async function chatWorld() {
  const w = await startWorld();
  const owner = { id: 8201, name: 'Олег' };
  await w.say(owner, '/start ' + (await w.setup()).adminCode);
  await w.say(owner, owner.name);
  const event = (await w.api(owner, 'event.create', { participate: false, title: 'Ёлка' })).event.id;
  const code = /start=(inv_[a-z0-9]+)/.exec((await w.api(owner, 'admin.state', { event })).settings.invite_link)[1];
  const people = [{ id: 8211, name: 'Аня' }, { id: 8212, name: 'Боря' }, { id: 8213, name: 'Вера' }];
  for (const u of people) { await w.say(u, '/start ' + code); await w.say(u, u.name); }
  await w.api(owner, 'admin.draw', { event });
  const [santa] = people;
  const ward = people.find((u) => u.id === w.query('SELECT ward FROM pairs WHERE event_id = ? AND santa = ?', event, santa.id)[0].ward);
  const reminders = () => w.calls.filter((c) => c.method === 'sendMessage' && c.params.chat_id === ward.id && /Санта ждёт вашего ответа/.test(c.params.text)).length;
  return { w, owner, santa, ward, event, reminders };
}

// Страница приложения: окна — в page.asked, ответ на них — page.answer; часы Playwright — для опроса переписки
async function openApp(t, browser, z, user, { width = 390, dark = false } = {}) {
  const page = await browser.newPage({ viewport: { width, height: 760 }, deviceScaleFactor: 2 });
  t.after(() => page.close());
  page.errors = [];
  page.asked = [];
  page.answer = true;
  page.on('pageerror', (e) => page.errors.push(e.message));
  page.on('dialog', (d) => { page.asked.push(d.message()); return page.answer ? d.accept() : d.dismiss(); });
  await page.clock.install();
  await page.addInitScript((night) => {
    window.Telegram = { WebApp: { initData: '', isActive: true, ready() {}, expand() {}, isVersionAtLeast: () => false, onEvent() {} } };
    if (!night) return;
    const vars = { bg: '#17212b', 'secondary-bg': '#232e3c', 'section-bg': '#17212b', text: '#f5f5f5', hint: '#708499', link: '#6ab3f3', button: '#5288c1', 'button-text': '#ffffff' };
    document.addEventListener('DOMContentLoaded', () => {
      for (const [k, v] of Object.entries(vars)) document.documentElement.style.setProperty(`--tg-theme-${k}-color`, v);
    });
  }, dark);
  await page.route('**/*', async (route) => {
    const req = route.request(), url = new URL(req.url());
    if (url.host !== 'w.test') return route.abort();
    const res = await z.w.request(url.pathname, { method: req.method(), headers: req.headers(), body: req.postData() });
    await route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: await res.text() });
  });
  await page.goto(`https://w.test/app?event=${z.event}#tgWebAppData=` + encodeURIComponent(initData(user)));
  await page.waitForSelector('.ds-tabs:not([hidden])');
  return page;
}
const snap = (page, name) => (process.env.SHOTS ? page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }) : null);
const toastText = async (page) => {
  await page.locator('.ds-toast--visible').waitFor({ timeout: 5000 });
  return page.locator('.ds-toast').textContent();
};
const marks = (page) => page.locator('.ds-sheet .ds-chat__msg').evaluateAll((els) => els.map((el) => {
  const mark = el.querySelector('.ds-chat__ticks');
  return (el.classList.contains('ds-chat__msg--mine') ? 'я' : 'он') + (mark ? (mark.classList.contains('ds-chat__ticks--read') ? '✓/' : '✓') + mark.getAttribute('aria-label') : '');
}));
// Дождаться галочек; часы страницы идут вперёд — опрос раз в 6 с
async function marksBecome(page, expected, why) {
  let now;
  for (let i = 0; i < 40; i++) {
    now = await marks(page);
    if (JSON.stringify(now) === JSON.stringify(expected)) return;
    await page.clock.runFor(1000);
    await new Promise((r) => setTimeout(r, 25));
  }
  assert.deepEqual(now, expected, why);
}
// 083: прочитанное — цветом текста сообщения и чуть жирнее, отправленное и время — бледные. 084: у прочитанного справа черта —
// тот же наклон, длина и толщина, что у длинного плеча галочки, сдвиг только вбок; строка не выше, чем с одним временем
async function looksRight(page, why) {
  const own = await page.locator('.ds-sheet .ds-chat__msg--mine').evaluateAll((els) => els.map((el) => {
    const mark = el.querySelector('.ds-chat__ticks'), meta = el.querySelector('.ds-chat__meta');
    const css = getComputedStyle(mark), tick = getComputedStyle(mark, '::before'), slash = getComputedStyle(mark, '::after');
    const same = ['transform', 'height', 'width', 'bottom', 'left', 'borderRightWidth', 'borderRightColor'].filter((k) => tick[k] !== slash[k]);
    return { read: mark.classList.contains('ds-chat__ticks--read'), color: tick.borderRightColor === getComputedStyle(el).color,
      stroke: parseFloat(tick.borderRightWidth), slash: slash.content !== 'none' && { differs: same, step: slash.marginLeft, short: slash.borderBottomWidth },
      opacity: getComputedStyle(meta).opacity * css.opacity, time: getComputedStyle(meta).opacity * getComputedStyle(meta.firstElementChild).opacity,
      tall: meta.getBoundingClientRect().height > parseFloat(getComputedStyle(meta).lineHeight) + 0.5 };
  }));
  assert.ok(own.some((m) => m.read), why);
  assert.ok(await page.locator('.ds-sheet .ds-chat').evaluate((el) => el.scrollWidth <= el.clientWidth), `${why}: прокрутка вбок`);
  const thin = own.find((m) => !m.read);
  for (const m of own) {
    assert.deepEqual(m, { read: m.read, color: true, stroke: m.stroke, slash: m.read && { differs: [], step: '3.5px', short: '0px' },
      opacity: m.read ? 1 : 0.7, time: 0.7, tall: false }, why);
    if (m.read && thin) assert.ok(m.stroke > thin.stroke, `${why}: прочитанное жирнее`);
  }
}
const SENT = 'я✓Отправлено', READ = 'я✓/Прочитано';

test('081: напоминание подопечному и галочки в переписке', async (t) => {
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' });
  t.after(() => browser.close());
  t.after(restoreFetch);
  const z = await chatWorld();
  const send = (u, to, body) => z.w.api(u, 'message.send', { event: z.event, to, text: body });

  // ---------- напоминание ----------
  const page = await openApp(t, browser, z, z.santa);
  const ward = page.locator('.ds-tab', { hasText: 'Подопечный' });
  await ward.click();
  const card = page.locator('#main .ds-card', { hasText: 'Есть вопрос?' });
  await card.waitFor({ timeout: 5000 });
  assert.deepEqual(await card.locator('.ds-btn').allTextContents(), ['💬 Написать подопечному', '🔔 Напомнить об ответе']);
  await snap(page, '01-ward');
  const remind = card.locator('.ds-btn', { hasText: 'Напомнить' });
  await remind.click();
  assert.equal(await toastText(page), '⚠️ Сначала задай вопрос — напоминать пока не о чем.');
  assert.deepEqual(page.asked, [], 'причина — без окна');

  await send(z.santa, 'ward', 'Привет! Какой у тебя размер перчаток?');
  page.answer = false;
  await remind.click();
  await page.waitForFunction(() => !document.querySelector('#main .ds-btn:disabled'));
  assert.deepEqual(page.asked, [ASK]);
  assert.equal(z.reminders(), 0, 'отказ в окне — ничего не ушло');
  page.answer = true;
  await remind.click();
  await page.waitForFunction(() => /Напоминание отправлено\./.test(document.querySelector('.ds-toast').textContent));
  assert.equal(z.reminders(), 1);
  await snap(page, '02-reminded');
  await remind.click();
  await page.waitForFunction(() => /раз в час/.test(document.querySelector('.ds-toast').textContent));
  assert.equal(page.asked.length, 2, 'повтор — причина без окна');
  assert.equal(z.reminders(), 1);
  // 082: подопечный ответил «напишу позже» — окно всё равно есть, напоминание уходит
  await send(z.ward, 'santa', 'Сейчас не помню, напишу вечером');
  z.w.query('UPDATE pairs SET reminded_at = 0');
  await remind.click();
  await page.waitForFunction(() => /Напоминание отправлено\./.test(document.querySelector('.ds-toast').textContent));
  assert.deepEqual(page.asked, [ASK, ASK, ASK]);
  assert.equal(z.reminders(), 2);
  // Дальше — галочки: одно сообщение Санты, ещё не прочитанное
  z.w.query('DELETE FROM messages WHERE sender = ?', 'ward');
  z.w.query('UPDATE messages SET read_at = 0');

  // ---------- галочки у Санты: вживую ----------
  await card.locator('.ds-btn', { hasText: 'Написать подопечному' }).click();
  await marksBecome(page, [SENT], 'подопечный ещё не открывал');
  const wardPage = await openApp(t, browser, z, z.ward);
  await wardPage.locator('#main .ds-btn', { hasText: 'Написать Санте' }).click();
  await marksBecome(wardPage, ['он'], 'у чужого сообщения галочек нет');
  await marksBecome(page, [READ], 'подопечный открыл — прочитано без повторного входа');

  // ---------- галочки у подопечного: не вживую ----------
  await wardPage.locator('.ds-sheet textarea').fill('Привет, Санта! Размер M');
  await wardPage.locator('.ds-sheet .ds-composer__send').click();
  await marksBecome(wardPage, ['он', SENT], 'отправлено');
  await marksBecome(page, [READ, 'он'], 'Санта получил опросом — переписка у него открыта');
  assert.equal(z.w.query('SELECT COUNT(*) AS n FROM messages WHERE read_at = 0')[0].n, 0, 'на сервере — прочитано');
  for (let i = 0; i < 20; i++) { await wardPage.clock.runFor(1000); await new Promise((r) => setTimeout(r, 10)); }
  assert.deepEqual(await marks(wardPage), ['он', SENT], 'вживую подопечный прочтения не видит');
  await wardPage.locator('.ds-sheet .ds-icon-btn[title="Закрыть"]').click();
  await wardPage.locator('#main .ds-btn', { hasText: 'Написать Санте' }).click();
  await marksBecome(wardPage, ['он', READ], 'при новом открытии — прочитано');
  await send(z.ward, 'santa', 'И синий цвет');
  await marksBecome(wardPage, ['он', READ, SENT], 'новое — не прочитано');
  await looksRight(wardPage, 'прочитанное и отправленное рядом');
  await snap(wardPage, '06-read-and-sent');
  await send(z.santa, 'ward', 'Понял!');
  await marksBecome(wardPage, ['он', READ, READ, 'он'], 'Санта ответил — прочитано всё до ответа');
  await marksBecome(page, [READ, 'он', 'он', READ], 'подопечный читает с открытой перепиской');
  await snap(page, '03-chat-santa');
  await snap(wardPage, '04-chat-ward');
  const dark = await openApp(t, browser, z, z.santa, { dark: true });
  await dark.locator('.ds-tab', { hasText: 'Подопечный' }).click();
  await dark.locator('#main .ds-btn', { hasText: 'Написать подопечному' }).click();
  await marksBecome(dark, [READ, 'он', 'он', READ]);
  await looksRight(dark, 'тёмная тема');
  await snap(dark, '05-chat-dark');

  // ---------- 320 px на каждом языке ----------
  for (const lang of LANGUAGES) {
    await z.w.api(z.santa, 'lang.set', { lang });
    const p = await openApp(t, browser, z, z.santa, { width: 320 });
    await p.locator('.ds-tab', { hasText: text(lang, 'app.event.tab.ward') }).click();
    const btn = p.locator('#main .ds-btn', { hasText: text(lang, 'app.event.chat.remind') });
    await btn.waitFor({ timeout: 5000 });
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${lang}: прокрутка вбок`);
    assert.ok(await btn.evaluate((el) => el.scrollWidth <= el.clientWidth), `${lang}: подпись помещается`);
    assert.deepEqual(p.errors, [], lang);
    await p.close();
  }
  await z.w.api(z.santa, 'lang.set', { lang: 'ru' });

  // ---------- завершено больше недели назад: кнопки нет, галочки остаются ----------
  await z.w.api(z.owner, 'admin.event.finish', { event: z.event });
  z.w.query('UPDATE events SET finished_at = finished_at - ? WHERE id = ?', 8 * 24 * 3600 * 1000, z.event);
  const old = await openApp(t, browser, z, z.santa);
  await old.locator('.ds-tab', { hasText: 'Подопечный' }).click();
  await old.locator('#main .ds-btn', { hasText: 'Переписка с подопечным' }).click();
  assert.equal(await old.locator('#main .ds-btn', { hasText: 'Напомнить' }).count(), 0);
  await marksBecome(old, [READ, 'он', 'он', READ]);
  for (const p of [page, wardPage, dark, old]) assert.deepEqual(p.errors, []);
});
