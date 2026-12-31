# J-Network

A Facebook-like web app, built one small step at a time to learn backend development and deployment.

## What is in this repository

| Path        | What it is                                          |
| ----------- | --------------------------------------------------- |
| `apps/api/` | The API server (NestJS)                             |
| `apps/web/` | The web app (React). Added in a later pull request. |

## What you need

- Node.js 24 or newer
- pnpm, through Corepack, which comes with Node.js 24. Turn it on once:

```bash
corepack enable
```

Corepack reads the exact pnpm version from `package.json`, so everyone uses the same one.

## Run it

```bash
pnpm install
```

Copy the example settings. The server refuses to start without them:

```bash
cp apps/api/.env.example apps/api/.env
```

```bash
pnpm dev
```

Then open <http://localhost:3000/api/health/live>. It answers `{"status":"ok"}`.

## Commands

Run these from the top folder. Each one covers every app.

| Command             | What it does                                       |
| ------------------- | -------------------------------------------------- |
| `pnpm install`      | Installs the dependencies                          |
| `pnpm dev`          | Starts the API and restarts it when a file changes |
| `pnpm build`        | Builds every app                                   |
| `pnpm typecheck`    | Checks the TypeScript types                        |
| `pnpm test`         | Runs the tests                                     |
| `pnpm lint`         | Looks for likely bugs                              |
| `pnpm format`       | Formats every file                                 |
| `pnpm format:check` | Checks the formatting, changes no files            |

## Reading the comments

- `BEST PRACTICE:` says what the practice is and what problem it prevents.
- `TRADE-OFF:` marks a simpler choice, and says what a larger app would do.
