<!-- Retained specification snapshot (plan revision 4, commit 275a53b). PLANE.md is authoritative on conflicts. -->

# Спецификация клиента HighFive (сохраняемый снимок)

Этот каталог — сохраняемая нормативная спецификация клиента: протокольные байты, интерфейсы
модулей, листинги и формат отчёта. Снимок соответствует plan revision 4 (исходная ревизия
`275a53b`); текущая ревизия указана в [PLANE.md](../../PLANE.md). Каталог не регенерируется
автоматически при каждой ревизии плана.

**`PLANE.md` — авторитетный источник.** При любом расхождении по workflow, приёмке, серии или
политике действует `PLANE.md`; этот каталог дополняет его протокольной спецификацией. Если
протокольный текст и `PLANE.md` расходятся, побеждает `PLANE.md`.

**Листинги не копируются вручную.** 17 verbatim-листингов извлекаются детерминированным
экстрактором `benchmark-tools/listings.cjs` (манифест `benchmark-tools/listings.json`) из файлов
этого каталога (`docs/spec/setup.md`, `docs/spec/opcodes.md`, `docs/spec/listings.md`). Не
переписывайте и не переносите код из листингов руками — используйте экстрактор.

## Файлы

| Файл | Содержание |
| --- | --- |
| `setup.md` | Полный текст промпта: роль, жёсткие ограничения, структура проекта, `package.json`, `tsconfig.json`, `.env.example`, требования к `index.ts`. |
| `opcodes.md` | Карта опкодов HighFive (login и game), расширенные опкоды `0xD0`/`0xFE`, verbatim-листинг `src/game/Opcodes.ts`. |
| `listings.md` | Блок «REUSABLE CODE — COPY VERBATIM»: `types.ts`, `PacketReader`, `PacketWriter`, `Connection`, `Blowfish`, `NewCrypt`, `ScrambledRsaKey`, `RsaCrypt`, `LoginCrypt`, `GameCrypt`, `DebugTools`, `selfTests`, `selftest`, формат отчёта. |
| `contracts.md` | Контракты модулей: точный экспортируемый интерфейс каждого модуля и правило импортов/типов. |
| `pipeline.md` | Единый конвейер пакетов: приём/отправка, таблица расшифровки по стадиям, инварианты (длина, смещения, порядок расшифровки). |
| `timeouts.md` | Бюджеты ожиданий и liveness: connect, per-state, `WAIT_GG_AUTH`, watchdog, keepalive, правила завершения стадий. |
| `protocol-login.md` | Field-by-field логин-сервера: FSM, `Init`, `RequestGGAuth`, `GGAuth`, `RequestAuthLogin`, `LoginOk`, `ServerList`, `PlayOk`, перенос session id в игру. |
| `protocol-game.md` | Field-by-field игрового сервера: FSM, unknown-packet бюджет, `ProtocolVersion`, `CryptInit`, `AuthRequest`, выбор персонажа, enter-world, `UserInfo`, ping/pong. |
| `troubleshooting.md` | Типовые сбои и их причины: форматы модулей, `tsc`/TS1484, крипта, опкоды, паддинги, смещения, таймеры, отчёты. |
| `deliverable.md` | Финальный результат standalone-клиента: чистое `typecheck`, сквозной `npm run dev`, `IN_GAME`, keepalive 60 s, один отчёт, корректный exit code. |

## Область приёмки

Benchmark-прогон останавливается на `IN_GAME`. 60-секундный keepalive, ping/pong и `14/14` —
контракт самостоятельного (standalone) запуска; в benchmark они помечаются `unverified`, а не
`failed`. Синтетические фикстуры и socket-free dispatch в этом репозитории не используются.

## Обновление снимка

После правки текста проверьте листинги командой `node benchmark-tools/listings.cjs verify .`
из корня репозитория. Пересчитывайте `benchmark-tools/listings.json` только при изменении
листингов; тогда повысьте `planRevision`/`toolsRevision` и начните новую серию.
Не создавайте синтетические Init-фикстуры или socket-free dispatch.

## Напоминания

- Источник истины по workflow и приёмке — `PLANE.md`; каталог — сохраняемый протокольный снимок.
- Каждый файл начинается с комментария `<!-- Retained specification snapshot ... -->`.
- Листинги кода извлекаются `benchmark-tools/listings.cjs`, а не копируются вручную.
