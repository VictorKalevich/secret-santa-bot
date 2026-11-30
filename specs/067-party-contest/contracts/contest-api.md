# Контракт 067: API конкурса

Все действия — с полем `event`; общий конвейер проверок прежний (`docs/api.md`, «Порядок проверок»). Тексты — ключи
словаря `contest.*` (сервер) и `app.admin.contest.*`, `app.event.contest.*` (приложение), 11 языков.

## Вид конкурса (ответ `admin.contest.*`)

```
contest: null | {
  address, items: [строка], version, token, drawn_at,
  people: [{ id, name, username, skip, role: bool, seen: bool }]  // зарегистрированные участники по имени
}
```

## Действия

| Действие | Кто | В завершённом | Запрос | Ответ | Журнал |
|---|---|---|---|---|---|
| `admin.contest.get` | админ | да | — | вид | — |
| `admin.contest.create` | админ | «Событие завершено…» | — | вид | `contest.create` |
| `admin.contest.save` | админ | отказ | `address`, `items` | вид | `contest.save` «ролей: N» — при изменении |
| `admin.contest.skip` | админ | отказ | `ids` | вид | `contest.skip` «не учитываются: N» — при изменении |
| `admin.contest.draw` | админ | отказ | `address`, `items`, `version` | вид + `count` | `contest.draw` «роли получили: N» |
| `admin.contest.delete` | админ | отказ | — | пустой | `contest.delete` |
| `admin.contest.role` | админ | да | `id` | `name`, `role` | — |
| `contest.seen` | участник | да | `token` | пустой | — |

Отказы (400): конкурса нет; конкурс уже создан; конкурс только что изменили (захват версии проигран, у `draw` — и версия
запроса не та); роль длиннее 100 символов; ролей больше 200; обращение длиннее 1000; некому раздавать роли; ролей
меньше, чем играющих; у участника нет роли; роли раздали заново (`contest.seen` со старым `token`).

## Атомарность (`atomic`, `src/claim.js`)

- `create` — по прежнему состоянию: журнал перед вставкой, условие «конкурса нет, событие идёт».
- `save`, `skip` — «захват мой»: `UPDATE contests SET version = <новая> WHERE version = <прочитанная>` первым, остальное —
  при новой версии; проигравший перечитывает: состояние уже такое, как просили, — успех без записи, иначе отказ.
- `draw` — то же, захват ставит обращение, роли, `token`, `drawn_at`; роли и сообщения — только тем, кто ещё участник.
- `delete` — по прежнему состоянию, строка конкурса — последней.

## Участник

`event.get` → `contest` (только у получившего роль): `{ address, role, seen, token }`.

## Панель

`admin.state` → `contest: null | { drawn_at, roles, unseen }`, `users[].contest_seen`: `null` (роли нет), `false`, `true`.

## Сообщение и ссылка

Получившему роль — `contest.drawn` (первая раздача) или `contest.redrawn` (повторная), кнопка `contest.button` →
`/app?event=<id>&tab=info` (параметр `tab` — новая вкладка открытия: `info`).
