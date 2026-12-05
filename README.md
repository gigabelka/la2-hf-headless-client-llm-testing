# Headless Lineage 2 Client

A benchmark for LLMs building a Lineage 2 HighFive client (protocol `267`) in TypeScript. The target Node.js version is 24.15.0. The client authenticates, enters the world with the selected character, prints `IN_GAME`, and stays connected for 10 seconds, answering pings.

In benchmark acceptance, the client must stay connected for 10 seconds after `IN_GAME` (the live entry dwell), after which the launcher stops the process and confirms cleanup. The standalone smoke check lasts the same 10 seconds after entry. If you need to **log in and keep the character online**, use the [persistent server session](PLANE.md#persistent-server-session): this mode does not stop the client on a timer and requires `--stay-online` support in the selected build.

## Run

Open the repository in an LLM agent and send this prompt from the project root.

> Build a headless Lineage 2 HighFive client from scratch following `PLANE.md` in From Scratch Lite mode with `tool-policy: fixed`. Work in a separate run directory, complete the local checks, obtain the independent review, and connect live to the server.

- **From Scratch Lite** is the default: one executor, fixed versioned tools, automated checks, and one independent review. The mode with generated tools (`tool-policy: generated`) is a control and belongs to a separate series. For the full chain of subagents, request **From Scratch**. Compare the results of the modes by the [experiment rules](PLANE.md#comparing-the-modes).
- `main` holds the benchmark materials. The new client and the npm cache are placed in a separate run directory. [Stage order](PLANE.md#stage-order) · [Scaffold stage](docs/stages/02-scaffold.md)
- By default the agent copies [`benchmark-tools/`](benchmark-tools/README.md) into the run directory and runs `launcher.cjs selftest`. A new client requires live acceptance of the built `dist/index.js`: `launcher.cjs live <run> --mode dist` must print `IN_GAME` and hold the connection for 10 seconds. [Tool policy](docs/stages/01-tools.md) · [Acceptance criteria](docs/stages/05-local-acceptance.md)
- Do not read the listings by hand: `listings.cjs extract` writes 17 files from `docs/spec/`.
- To log in and keep the session, use the [persistent server session](.claude/skills/run/SKILL.md#persistent-server-session); for a 10-second check, use the [standalone run](.claude/skills/run/SKILL.md#standalone-run).

## CI for a finished client

In the client directory, with a ready `package-lock.json` and `compilerOptions.noEmitOnError: true` set in `tsconfig.json`, run

```sh
npm ci && npm run selftest && npm run build
```

Keep the directory returned by `npm config get cache` between runs. The `npm ci` command installs
the dependencies from the lockfile, and `tsc` checks the types and emits JavaScript only when the
check passes. Both From Scratch modes use the full command set from
[local acceptance](docs/stages/05-local-acceptance.md) and [live acceptance](docs/stages/07-live.md).
