<!-- Source: PLANE.md appendix, lines 157-1872 (index). PLANE.md is authoritative. -->

# Спецификация клиента HighFive (нарезка appendix из PLANE.md)

Этот каталог механически собран из appendix `PLANE.md` (plan revision 4; исходная ревизия
`275a53b`). Содержимое файлов
скопировано дословно по указанным диапазонам строк. В начале каждого файла есть комментарий с
исходным диапазоном.

**`PLANE.md` — авторитетный источник.** При любом расхождении или сомнении сверяйтесь с `PLANE.md`,
а не с этим каталогом. Здесь нет переформулировок, только копии текста.

**Листинги не копируются вручную.** 17 verbatim-листингов извлекаются детерминированным
экстрактором `benchmark-tools/listings.cjs` (манифест `benchmark-tools/listings.json`) из файлов
этого каталога (`docs/spec/setup.md`, `docs/spec/opcodes.md`, `docs/spec/listings.md`). Не
переписывайте и не переносите код из листингов руками — используйте экстрактор.

## Файлы

| Файл | Строки PLANE.md | Содержание |
| --- | --- | --- |
| `setup.md` | 157–411 | Полный текст промпта: роль, жёсткие ограничения, структура проекта, `package.json`, `tsconfig.json`, `.env.example`, требования к `index.ts`. |
| `opcodes.md` | 412–510 | Карта опкодов HighFive (login и game), расширенные опкоды `0xD0`/`0xFE`, verbatim-листинг `src/game/Opcodes.ts`. |
| `listings.md` | 511–1455 | Блок «REUSABLE CODE — COPY VERBATIM»: `types.ts`, `PacketReader`, `PacketWriter`, `Connection`, `Blowfish`, `NewCrypt`, `ScrambledRsaKey`, `RsaCrypt`, `LoginCrypt`, `GameCrypt`, `DebugTools`, `selfTests`, `selftest`, формат отчёта. |
| `contracts.md` | 1456–1487 | Контракты модулей: точный экспортируемый интерфейс каждого модуля и правило импортов/типов. |
| `pipeline.md` | 1488–1537 | Единый конвейер пакетов: приём/отправка, таблица расшифровки по стадиям, инварианты (длина, смещения, порядок расшифровки). |
| `timeouts.md` | 1538–1576 | Бюджеты ожиданий и liveness: connect, per-state, `WAIT_GG_AUTH`, watchdog, keepalive, правила завершения стадий. |
| `protocol-login.md` | 1577–1674 | Field-by-field логин-сервера: FSM, `Init`, `RequestGGAuth`, `GGAuth`, `RequestAuthLogin`, `LoginOk`, `ServerList`, `PlayOk`, перенос session id в игру. |
| `protocol-game.md` | 1675–1777 | Field-by-field игрового сервера: FSM, unknown-packet бюджет, `ProtocolVersion`, `CryptInit`, `AuthRequest`, выбор персонажа, enter-world, `UserInfo`, ping/pong. |
| `troubleshooting.md` | 1778–1848 | Типовые сбои и их причины: форматы модулей, `tsc`/TS1484, крипта, опкоды, паддинги, смещения, таймеры, отчёты. |
| `fixtures.md` | 1849–1864 | Синтетические Init-фикстуры для socket-free тестов логин-диспетчера. |
| `deliverable.md` | 1865–1872 | Финальный результат: чистое `typecheck`, сквозной `npm run dev`, `IN_GAME`, keepalive 60 s, один отчёт, корректный exit code. |

## Напоминания

- Источник истины — `PLANE.md`; эти файлы лишь дословная нарезка appendix.
- Каждый файл начинается с `<!-- Source: PLANE.md appendix, lines START-END. PLANE.md is authoritative. -->`.
- Листинги кода извлекаются `benchmark-tools/listings.cjs`, а не копируются вручную.
