// node --test tests/letter-drafts.ui.mjs (Chrome или CHROME_PATH); Worker и D1 из локального тестового мира.
// 041: редактор черновика на телефоне; 073: черновики всегда — без галочки, публикация без черновика (wishlist.save,
// прежняя страница) оставляет черновик для восстановления.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { startWorld, restoreFetch } from './support/world.mjs';
import { initData } from './support/auth.mjs';

test('041, 073: редактор черновика на телефоне — сразу, без переключения режима; восстановление и повтор сохранения', async (t) => {
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' });
  t.after(() => browser.close());
  const w = await startWorld();
  t.after(restoreFetch);
  const owner = { id: 101, name: 'Олег' };
  await w.say(owner, '/start ' + (await w.setup()).adminCode);
  await w.say(owner, owner.name);
  const event = (await w.api(owner, 'event.create', { participate: false, title: 'Семья' })).event.id;
  await w.api(owner, 'admin.participate', { event, on: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 640 }, isMobile: true, hasTouch: true });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', async (route) => {
    const req = route.request(), url = new URL(req.url());
    if (url.host !== 'w.test') return route.abort();
    const res = await w.request(url.pathname, { method: req.method(), headers: req.headers(), body: req.postData() });
    await route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: await res.text() });
  });
  await page.goto('https://w.test/app?event=' + event + '#tgWebAppData=' + encodeURIComponent(initData(owner)));
  const btn = name => page.getByRole('button', { name, exact: true });
  const management = page.getByRole('button', { name: /🛠 Управление/ });
  const field = page.getByLabel('Текст письма'), status = page.getByRole('status');
  await field.waitFor();
  await status.getByText('Письмо пока пустое', { exact: true }).waitFor();
  assert.equal(await btn('Сохранить').count(), 0, 'обычного редактора нет');
  await page.setViewportSize({ width: 320, height: 640 });
  await page.getByRole('button', { name: /ℹ️ Инфо/ }).click();
  const info = page.locator('.ds-info-grid');
  assert.equal(await info.getByText('Владелец', { exact: true }).locator('xpath=following-sibling::dd[1]').textContent(), owner.name);
  assert.equal(await info.getByText('Администраторы', { exact: true }).count(), 0);
  assert.ok(await management.locator('.ds-tab__label').evaluate((label) => label.scrollWidth <= label.clientWidth));
  await management.click();
  await page.locator('.ds-section-title', { hasText: 'Параметры' }).waitFor();
  assert.equal(await page.getByLabel('Черновики писем').count(), 0, 'галочки «Черновики писем» нет');
  await page.setViewportSize({ width: 390, height: 640 });
  await page.getByRole('button', { name: /✉️ Письмо/ }).click();
  await field.fill('Хочу чай');
  await page.reload();
  await field.waitFor();
  assert.equal(await field.inputValue(), 'Хочу чай');
  await btn('Опубликовать письмо').click();
  await status.getByText('✅ Опубликовано', { exact: true }).waitFor();
  const long = 'Строчка письма\n'.repeat(75);
  const saved = page.waitForResponse(r => r.url().endsWith('/api/wishlist.draft'));
  await field.fill(long);
  await saved;
  await btn('Посмотреть опубликованное').click();
  await page.getByText('Хочу чай', { exact: true }).waitFor();
  await page.getByTitle('Закрыть', { exact: true }).click();
  // Публикация без черновика (страница прежней версии): письмо новое, черновик — для восстановления
  await w.api(owner, 'wishlist.save', { event, text: 'Теперь кофе' });
  await page.reload();
  await field.waitFor();
  assert.equal(await field.inputValue(), 'Теперь кофе');
  await btn('Восстановить прежний черновик').click();
  assert.equal(await field.inputValue(), long);
  await status.getByText('📝 Черновик изменений').waitFor();
  // Ошибка автосохранения оставляет введённый текст и прежнюю публикацию.
  await page.route('**/api/wishlist.draft', route => route.abort(), { times: 1 });
  await field.fill('Идея без связи');
  await status.getByText(/Черновик не сохранён/).waitFor();
  const retried = page.waitForResponse(r => r.url().endsWith('/api/wishlist.draft') && r.ok());
  await btn('Повторить сохранение').click();
  await retried;
  const member = (await w.api(owner, 'event.get', { event })).member;
  assert.equal(member.draft.text, 'Идея без связи');
  assert.equal(member.wishlist, 'Теперь кофе');
  assert.deepEqual(errors, []);
});
