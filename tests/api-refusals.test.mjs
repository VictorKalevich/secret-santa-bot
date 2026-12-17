// Эталон отказов API (019, FR-1910, SC-1902): коды и тексты ответов без прав, на несуществующем событии, без события и
// на завершённом событии — те же, что до перехода на таблицу действий. Эталон — tests/fixtures/api-refusals.json
// (снят tests/fixtures/make-api-refusals.mjs на прежнем коде, не пересоздаётся).
// Намеренные изменения эталона — только точечно, по решениям владельца, со списком:
//   025 (specs/025-behavior-fixes/research.md, R5): служебный просмотр владельцу без слова ОТКРЫТЬ — 6 ответов
//   (owner, finished-owner, finished-old-owner × vault.person, vault.pairs) → 400 «Для служебного просмотра введи слово
//   ОТКРЫТЬ.»; admin.request.decide без approve на завершённых событиях — 4 ответа (finished-owner, finished-admin,
//   finished-old-owner, finished-old-admin) → 400 «Заявка не найдена.» (отклонение разрешено); новые случаи extra
//   vault.pairs-word, vault.person-word-wrong, vault.pairs-word-admin, request.decide-approve-finished.
//   034 (specs/034-small-consistency/spec.md, FR-001): один текст с ботом и приложением — 1 ответ (finished-old-member
//   support.close) → 400 «Событие завершено больше недели назад — обращения только для чтения.»
//   035 (specs/035-self-service/research.md, R7): новые действия name.set и event.leave — прежние ответы те же, новые
//   ключи «035 <ситуация> <действие>» (18 ситуаций × 2) и «035 extra …» (слово, завершённое событие, после жеребьёвки,
//   имя из пробелов и длиннее 40 символов).
//   038 (specs/038-emoji-postcards/research.md, R7): действие card.set — прежние ответы те же, новые
//   ключи «038 <ситуация> <действие>» и «038 extra …» (значок и открытка не из набора, открытка в завершённом событии).
//   040 (specs/040-santa-mask/research.md, R7): новое действие mask.set — прежние ответы те же, новые ключи «040 <ситуация>
//   mask.set» и «040 extra …» (маска не из набора, в завершённом событии, без подопечного, успех, после раскрытия).
//   048 (specs/048-owner-ward-swap/contracts/draw-swap.md): действия admin.draw.swap.check и admin.draw.swap — прежние
//   ответы те же, новые ключи «048 <ситуация> <действие>» и «048 extra …» (один человек дважды, не в жеребьёвке, без
//   жеребьёвки, «сам себе», устаревшая версия, админу).
//   051 (specs/051-companies/plan.md, «Точечные изменения»): действия company.label.set и bot.* — прежние ответы те же
//   (admin.owner.transfer и admin.transfer с прежними телами отвечают прежними текстами), новые ключи «051 <ситуация>
//   <действие>» и «051 extra …» (названия, повтор создания, слово, «есть события», владелец, имя человека двух компаний).
//   052 (specs/052-open-bot/contracts/open-bot.md, раздел 2): действия company.create и company.delete — прежние ответы те
//   же (в сценарии события создаются в компании 1 явно — та же, что раньше), новые ключи «052 <ситуация> <действие>»,
//   «052 extra …» (закрытый бот: не владелец бота, слово, «есть события») и «052 open …» (открытый бот: название, повтор,
//   лимит двух, общее название, удаление — слово, чужая, не владелец, есть события, своя).
//   059 (specs/059-room-wording/research.md, R6): «комната» вместо «компании» — коды и ключи прежние, тексты 53 ответов:
//   «Компания не найдена.» (28) → «Комната не найдена.»; «Выбери компанию.» (1) → «Выбери комнату.»; «Название компании
//   — от 1 до 40 символов.» (16) → «Название комнаты — …»; «Компания с таким названием только что создана.» (2) →
//   «Комната с таким …»; «В компании есть события — сначала удали их.» (3) → «В комнате есть события — …»; «Вести можно
//   не больше двух своих компаний — …» (1) → «… своих комнат — …»; «Удалить компанию может только владелец бота.» (1) и
//   «… только её владелец.» (1) → «Удалить комнату может только …».
//   061 (specs/061-i18n-languages/contracts/language.md, раздел 3): действие lang.set — прежние ответы те же, новые ключи
//   «061 <ситуация> lang.set» и «061 extra …» (код не из списка, заглавными, имя свойства объекта, язык, «как в Telegram»).
//   062 (specs/062-remove-masks-families/contracts/removal.md): действий admin.families, admin.family.save,
//   admin.family.delete и mask.set больше нет — из «actions» удалены три действия семей (прежних — 56), из ответов —
//   все ключи «<ситуация> <действие семей>» и «040 …»; остальные ответы те же (номера событий сценария сдвинулись, тексты
//   отказов их не содержат).
//   063 (specs/063-events-without-rooms/contracts/events-without-rooms.md): комнат нет — из «actions» удалены
//   admin.events.create и admin.users (прежних — 54, порядок — как в ACTIONS: admin.audit и действия ролей стоят среди
//   действий события), из ответов — все ключи действий комнат (company.label.set,
//   company.create, company.delete, bot.company.*), admin.events.create, admin.users, «051 extra» комнат и «052 …»
//   (173 ответа, теперь 1364); администратор — свой у каждого события (в сценарии — строкой event_admins без участия, как прежний
//   администратор комнаты). Изменены 61 ответ: события сценария теперь у владельца (создатель), поэтому «… только
//   владелец бота» → «… только владелец» у admin.role.grant, admin.role.revoke, admin.insert, admin.fixed.*,
//   admin.draw.cancel.force, admin.event.delete, admin.vault.*, admin.reset.full, admin.draw.swap*;
//   admin.owner.transfer — «Передать владение событием может только владелец.» и «Передать владение можно только
//   участнику или администратору события.»; admin.role.grant — «Назначить можно только участника события.»;
//   admin.role.grant/revoke/owner.transfer без события или с несуществующим — 404 «Событие не найдено.» (действия
//   события); admin.audit без события или с event 0 — 404 (журнал бота — bot.audit); admin.rename не владельцу бота —
//   403 «Переименовать человека может только владелец бота.» (решение владельца 5). Новые ключи «063 <ситуация>
//   <действие>» (event.create, bot.events, bot.people, bot.creator.set), «063 extra …» (разрешение, название, образец,
//   назначение и снятие администратора, передача владения, переименование, разрешения владельца бота, журнал без
//   события) и «063 open …» (открытый бот: название, десять созданий, лимит — дата в тексте заменена на «…»,
//   разрешение в открытом боте, bot.people не владельцу бота).
//   064 (specs/064-texts-cleanup/contracts/texts.md): адреса, отметок подарка, посылки и напоминания Сантам нет — из
//   «actions» удалены delivery.save, ward.gift, ward.received, admin.remind.santas (прежних — 50), из ответов — все ключи
//   «<ситуация> <действие>» этих четырёх, «042 …» (ward.shipment) и «extra delivery-finished»; остальные ответы те же.
//   067 (specs/067-party-contest/contracts/contest-api.md): действия конкурса contest.seen и admin.contest.* — прежние
//   ответы те же, новые ключи «067 <ситуация> <действие>» (18 ситуаций × 8) и «067 extra …» (повтор создания, пределы
//   ролей и обращения, нет играющих, мало ролей, все «Не учитывать», устаревшая версия, нет роли, устаревшая раздача,
//   «Показать роль» участнику, удаление дважды).
//   073 (specs/073-admin-pages/plan.md, R1): черновики писем — в каждом событии, режима нет — 2 ответа («041 member
//   wishlist.draft», «041 member wishlist.publish» без текста) → 400 «Передай текст письма.» вместо «Черновики выключены…».
//   078 (specs/078-party-menu/contracts/menu-api.md): действия меню menu.get, menu.add, menu.claim, menu.delete — прежние
//   ответы те же, новые ключи «078 <ситуация> <действие>» (18 ситуаций × 4) и «078 extra …» (пустое и длинное название,
//   повтор названия, удалённое блюдо, чужое блюдо, блюдо с чужой отметкой — владельцу и администратору, своё, несуществующее).
//   080 (specs/080-dish-menu-filter/contracts/dish-menu.md): удаляет любой человек события — 1 ответ («078 extra
//   delete-foreign» — чужое блюдо с чужой отметкой): 403 «Удалить блюдо может только тот, кто его добавил…» → 400 «Это блюдо
//   уже отметили другие…»; menu.rename — новые ключи «080 <ситуация> menu.rename» (18 ситуаций) и «080 extra …» (пустое,
//   длинное, повтор названия, удалённое блюдо, чужое блюдо, удаление чужого без отметок).
//   081 (specs/081-chat-remind-receipts/contracts/chat.md): chat.remind — прежние ответы те же, новые ключи «081 <ситуация>
//   chat.remind» (18 ситуаций) и «081 extra …» (до жеребьёвки, нет сообщений, проверка, успех, повтор, подопечный ответил).
//   082 (specs/082-remind-after-reply/spec.md): ответ подопечного напоминанию не мешает — 1 ответ («081 extra answered»):
//   400 «Подопечный уже ответил — ответ в переписке.» → 400 «Напоминание уже отправлено — повторить можно раз в час.»
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  runRefusals, NEW_ACTIONS, NEW_ACTIONS_038, NEW_ACTIONS_041, NEW_ACTIONS_048, NEW_ACTIONS_051,
  NEW_ACTIONS_061, NEW_ACTIONS_063, NEW_ACTIONS_067, NEW_ACTIONS_078, NEW_ACTIONS_080, NEW_ACTIONS_081,
} from './support/refusals-scenario.mjs';
import { restoreFetch } from './support/world.mjs';
import { ACTIONS } from '../src/api.js';

after(restoreFetch);

const golden = JSON.parse(readFileSync(new URL('./fixtures/api-refusals.json', import.meta.url), 'utf8'));

test('отказы API: каждый код и текст — как в эталоне', async () => {
  const now = await runRefusals();
  assert.deepEqual(now.actions, golden.actions);
  const names = Object.keys(ACTIONS);
  const later = [
    ...NEW_ACTIONS, ...NEW_ACTIONS_038, ...NEW_ACTIONS_041, ...NEW_ACTIONS_048, ...NEW_ACTIONS_051,
    ...NEW_ACTIONS_061, ...NEW_ACTIONS_063, ...NEW_ACTIONS_067, ...NEW_ACTIONS_078, ...NEW_ACTIONS_080, ...NEW_ACTIONS_081,
  ];
  assert.deepEqual(names.filter((a) => !later.includes(a)), golden.actions, 'таблица действий — прежние 50 действий в прежнем порядке');
  assert.deepEqual(names.filter((a) => later.includes(a)).sort(), [...later].sort(), 'новые действия (035, 038, 041, 048, 051, 061, 063, 067, 078, 080, 081) — в таблице');
  const diff = [];
  for (const key of new Set([...Object.keys(golden.cases), ...Object.keys(now.cases)])) {
    const a = JSON.stringify(golden.cases[key]);
    const b = JSON.stringify(now.cases[key]);
    if (a !== b) diff.push(`${key}: было ${a}, стало ${b}`);
  }
  assert.deepEqual(diff, []);
});
