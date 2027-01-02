# J-Network

A Facebook-like web app, built one small step at a time to learn backend development and deployment.

## What is in this repository

| Path        | What it is              |
| ----------- | ----------------------- |
| `apps/api/` | The API server (NestJS) |
| `apps/web/` | The web app (React)     |

## What you need

- Node.js 24 or newer
- pnpm, through Corepack, which comes with Node.js 24. Turn it on once:

```bash
corepack enable
```

- Docker with Docker Compose, for example Docker Desktop. It must be running.

Corepack reads the exact pnpm version from `package.json`, so everyone uses the same one.

## Run it

```bash
pnpm install
```

Copy the example settings. The server refuses to start without them:

```bash
cp apps/api/.env.example apps/api/.env
```

Start PostgreSQL and Mailpit in the background:

```bash
pnpm services:up
```

Bring the database up to date:

```bash
pnpm db:migrate
```

```bash
pnpm dev
```

Then open the web app at <http://localhost:5173>.

The API runs beside it. <http://localhost:3000/api/health/live> answers `{"status":"ok"}`, and
<http://localhost:3000/api/health/ready> also checks the database.

Read about every endpoint, and try it in the browser, at <http://localhost:3000/api/docs>.

To sign in with Google, create a free client as `apps/api/.env.example` describes and restart the
API. Everything else works without it.

Emails that the API sends in development are caught by Mailpit. Read them at <http://localhost:8025>.

## Commands

Run these from the top folder. Each one covers every app.

| Command              | What it does                                                                              |
| -------------------- | ----------------------------------------------------------------------------------------- |
| `pnpm install`       | Installs the dependencies                                                                 |
| `pnpm dev`           | Starts the API and the web app, and follows changes                                       |
| `pnpm services:up`   | Starts PostgreSQL and Mailpit                                                             |
| `pnpm services:down` | Stops them and keeps the database's data                                                  |
| `pnpm db:generate`   | Writes a migration after you change `schema.ts`                                           |
| `pnpm db:migrate`    | Runs the migrations that the database doesn't have yet                                    |
| `pnpm build`         | Builds every app                                                                          |
| `pnpm typecheck`     | Checks the TypeScript types                                                               |
| `pnpm test`          | Runs the unit tests, which need nothing else                                              |
| `pnpm test:api`      | Runs the API tests. They need `pnpm services:up` first                                    |
| `pnpm test:e2e`      | Builds both apps and runs the browser test. It needs `pnpm services:up` and Google Chrome |
| `pnpm lint`          | Looks for likely bugs                                                                     |
| `pnpm format`        | Formats every file                                                                        |
| `pnpm format:check`  | Checks the formatting, changes no files                                                   |

GitHub Actions runs the formatting check, the linter, the type check, all tests and the build for
every pull request. The steps are in `.github/workflows/ci.yml`.

## Errors

Every error has the same shape. Try <http://localhost:3000/api/health/ready?timeoutMs=abc>:

```json
{
  "statusCode": 400,
  "code": "VALIDATION_FAILED",
  "message": "Some fields are not valid",
  "details": [{ "field": "timeoutMs", "message": "Invalid input: expected number, received NaN" }]
}
```

## Reading the comments

- `BEST PRACTICE:` says what the practice is and what problem it prevents.
- `TRADE-OFF:` marks a simpler choice, and says what a larger app would do.
