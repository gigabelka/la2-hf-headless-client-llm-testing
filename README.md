# Headless Lineage 2 Client

Бенчмарк для LLM по созданию клиента Lineage 2 HighFive (протокол `267`) на TypeScript. Целевая версия Node.js — 24.15.0. Клиент авторизуется, входит в мир выбранным персонажем, печатает `IN_GAME` и 60 секунд поддерживает соединение, отвечая на пинги.

В benchmark-приёмке клиент останавливается сразу после `IN_GAME`; 60-секундный keepalive, ping/pong и `14/14` проверяются только самостоятельным (standalone) запуском и в benchmark помечаются `unverified`.

## Прогон

Откройте репозиторий в LLM-агенте и отправьте этот промпт из корня проекта.

> Собери с нуля headless-клиент Lineage 2 HighFive (протокол 267) по `PLANE.md` в режиме From Scratch Lite с `tool-policy: fixed`. Работай в отдельном каталоге прогона, выполни локальные проверки, независимое ревью и живую приёмку.

- По умолчанию действует **From Scratch Lite** с одним исполнителем, фиксированными версионированными инструментами, автоматическими проверками и одним независимым ревью. Режим с генерацией инструментов (`tool-policy: generated`) — контрольный и относится к отдельной серии. Для полной цепочки субагентов запросите **From Scratch**. Результаты режимов сравнивайте по [правилам эксперимента](PLANE.md#comparing-the-modes).
- В `main` лежат материалы бенчмарка. Новый клиент и кеш npm размещаются в отдельном каталоге прогона. [Порядок этапов](PLANE.md#stage-order) · [Подготовка каркаса](docs/stages/02-scaffold.md)
- По умолчанию агент копирует [`benchmark-tools/`](benchmark-tools/README.md) в каталог прогона и запускает `launcher.cjs selftest`. Live client command: `npm run dev`. [Политика инструментов](docs/stages/01-tools.md) · [Критерии приёмки](docs/stages/05-local-acceptance.md)
- Не читайте листинги вручную: `listings.cjs extract` пишет 17 файлов из `docs/spec/`.
- Для одного самостоятельного запуска используйте [навык `run`](.claude/skills/run/SKILL.md#standalone-run).

## CI готового клиента

В каталоге клиента с готовым `package-lock.json` и настройкой `compilerOptions.noEmitOnError: true` в `tsconfig.json` запускайте

```sh
npm ci && npm run selftest && npm run build
```

Сохраняйте между запусками каталог, который возвращает `npm config get cache`. Команда
`npm ci` устанавливает зависимости по lockfile, а `tsc` проверяет типы и выпускает JavaScript
только при успешной проверке. Для обоих режимов From Scratch действует полный набор команд из
[локальной приёмки](docs/stages/05-local-acceptance.md) и [живой приёмки](docs/stages/07-live.md).
