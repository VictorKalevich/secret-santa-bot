# Задачи 085: «Опубликовать» — на месте, внизу письма

- [x] T001 Дизайн-система 1.26.0: без `ds-btn--letter-publish`, `scroll-padding-bottom` черновика и `--ds-letter-sticky-bottom` — `components.css`, `tokens.css`, `README.md`
- [x] T002 `src/app/05-event.js.txt` (`letterDraftEditor`): кнопка без своего класса, без `ResizeObserver`
- [x] T003 Тесты: `letter-typing` (ничего липкого в карточке черновика, кнопка — последняя, «от противного»), `letter-typing.ui.mjs` (место кнопки при прокрутке, строка курсора), `letter-stamp.ui.mjs`
- [x] T004 Контракт 069, `CLAUDE.md`; `npm run test:all`, Chrome; слияние, push

## Выкат

2026-12-17 — оба бота, без миграций (схема 28): второй — `ac60d912` (откат — `8664579b`, 084), первый — `06ec638f` (откат —
`87cb24af`, 084).
