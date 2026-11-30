# Выкат 067: конкурс

Миграция `0025` только добавляет таблицы: прежний код с ней работает, откат кода безопасен (таблицы остаются).

## Первый (закрытый) бот — @SantaFamilyBot

```powershell
npx wrangler deployments list                       # запомнить Version ID — точка отката
npx wrangler d1 migrations list secret-santa-db --remote
npx wrangler d1 export secret-santa-db --remote --output "backup-secret-santa-db-$(Get-Date -Format yyyy-MM-dd-HHmm).sql"
npx wrangler d1 migrations apply secret-santa-db --remote
npx wrangler d1 execute secret-santa-db --remote --command "SELECT value FROM settings WHERE key = 'schema'"   # 25
npm run deploy
```

После выката — `/app` отвечает 200. Проверка на iPhone: «Управление» → «Конкурс» → «Создать конкурс», три роли,
«Раздать роли» → сообщение бота → «Инфо»: блок наверху, касание открывает роль; в «Участниках» метка «не знает свою
роль» пропадает.

## Второй бот — позже

Перед `npm run deploy:second` — `npx wrangler d1 migrations apply secret-santa-db-2 --env second --remote` (код 067
требует схему 25).

## Откат

`npx wrangler rollback <Version ID> -m "откат"`; база не меняется.
