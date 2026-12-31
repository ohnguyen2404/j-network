# J-Network

A Facebook-like web app, built one small step at a time to learn backend development and deployment.

## What is in this repository

| Path        | What it is                                          |
| ----------- | --------------------------------------------------- |
| `apps/api/` | The API server (NestJS). Added in the next commit.  |
| `apps/web/` | The web app (React). Added in a later pull request. |

## What you need

- Node.js 24 or newer
- pnpm, through Corepack, which comes with Node.js 24. Turn it on once:

```bash
corepack enable
```

Corepack reads the exact pnpm version from `package.json`, so everyone uses the same one.

## Commands

Run these from the top folder. Each one covers every app.

| Command             | What it does                            |
| ------------------- | --------------------------------------- |
| `pnpm install`      | Installs the dependencies               |
| `pnpm build`        | Builds every app                        |
| `pnpm typecheck`    | Checks the TypeScript types             |
| `pnpm lint`         | Looks for likely bugs                   |
| `pnpm format`       | Formats every file                      |
| `pnpm format:check` | Checks the formatting, changes no files |

## Reading the comments

- `BEST PRACTICE:` says what the practice is and what problem it prevents.
- `TRADE-OFF:` marks a simpler choice, and says what a larger app would do.
