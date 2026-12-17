# Контракт 069: черновик и набор письма (мини-приложение)

> **С 085** («Опубликовать» не липнет, плашка — с 071) раздел «Место под липкими элементами черновика» не действует: токенов,
> `scroll-padding` и `ResizeObserver` нет. Расписание черновика и `autosize` — прежние.

Сервер, API, база и тексты не меняются. Дополняет `specs/058-poll-drafts/contracts/app-requests.md` («Черновик письма»)
и `specs/041-letter-drafts/`.

## Расписание черновика (`05-event`, `letterDraftEditor`)

```text
DRAFT_GAP = 5000   // мс: от правки, запланировавшей сохранение, до сохранения
```

- Правка: копия в `localStorage`, `pending`; если сохранение не запланировано, не идёт и нет ошибки — таймер на
  `DRAFT_GAP`. Новая правка запланированное не откладывает и второго таймера не ставит.
- После ответа сохранения, если набрано ещё, — снова таймер на `DRAFT_GAP` (или сразу, если просили `saveNow`).
- Сразу: `saveNow()` (скрытие приложения, `mayLeave`), «Повторить сохранение», публикация — как в 058.
- Таймер сохранения в `letterDraftEditor` — только `setTimeout(…, urgent ? 0 : DRAFT_GAP)`; `DRAFT_PAUSE` и `draftDelay`
  нет (тест `poll-drafts`).

## Подстройка высоты поля (`02-core`, `autosize`)

- `fit()`: запомнить `scrollTop` каждого предка поля, у которого он не 0 (до `<html>` включительно); `height = 'auto'`;
  `height = scrollHeight + 2px`; вернуть запомненные `scrollTop`. Всё — в одном задании.
- Вызов — как раньше: на `input` и в `requestAnimationFrame` после создания.

## Место под липкими элементами черновика

- Токены (`tokens.css`): `--ds-letter-sticky-top`, `--ds-letter-sticky-bottom` — `0px`.
- Правило (`components.css`):

  ```css
  :root:has(.ds-card--draft) {
    scroll-padding-top: calc(var(--ds-letter-sticky-top) + var(--ds-space-2));
    scroll-padding-bottom: calc(var(--ds-letter-sticky-bottom) + var(--ds-safe-bottom) + var(--ds-space-2));
  }
  ```

- Значения пишет только `letterDraftEditor`: `ResizeObserver` плашки статуса (`ds-notice--letter`) и кнопки публикации
  (`ds-btn--letter-publish`) → `document.documentElement.style.setProperty('--ds-letter-sticky-top' |
  '--ds-letter-sticky-bottom', offsetHeight + 'px')`. Кнопка скрыта (только чтение) — 0. Плашка отцеплена (редактор
  сменился) — наблюдатель отключается, значения не пишет.
- Без черновика на экране правило не действует (прежние значения переменных ни на что не влияют).

## Проверки

- `tests/letter-typing.test.mjs` (по склейке и CSS): `autosize` из склейки на поддельных узлах — прокрутка предков,
  которую сжатие прижало, возвращается, высота — `scrollHeight + 2px`; правило `:root:has(.ds-card--draft)` с обоими
  отступами и токенами; переменные пишет только `letterDraftEditor` по `status` и `publish`; «от противного».
- `tests/poll-drafts.test.mjs`: `DRAFT_GAP` из склейки = 5000, таймер черновика — только по `DRAFT_GAP`; «от противного» —
  таймер на 450 мс и `draftDelay`.
- Chrome — `tests/letter-typing.ui.mjs`: окно 360 × 640, письмо в 40 абзацев — набор в конце (символы, Enter), в
  середине, ниже и выше видимой части: строка курсора между низом плашки и верхом кнопки; `input` без набора
  («Восстановить» и программный) — прокрутка прежняя; прежний редактор без черновиков — прокрутка прежняя; одна правка —
  сохранение не раньше 5 с; `tests/poll-drafts.ui.mjs` — набор 20 с — 3–4 сохранения.
