# PainSignal AI

PainSignal AI helps maintainers find potentially related reports in a public GitHub repository. It saves a sample of issues to PostgreSQL and lets you search by phrase, description, or issue number.

[**Open the live demo**](https://pain-signal-ai-jet.vercel.app)

## Try it with 98.css

1. Paste `https://github.com/jdan/98.css` into **GitHub repository URL**.
2. Click **Analyze repository** to fetch and save issues. If this repository has already been imported, **Load saved issues** shows the stored results.
3. Enter `the close button icon is missing`, select **Similarity**, and click **Search**.
4. Click **View on GitHub** to read the original report. You can also search for `#226` to retrieve that issue directly if it was included in the import.

## How search works

| Input | What the app does |
| --- | --- |
| **Keyword**, such as `button` | Finds the literal phrase in saved issue titles and descriptions, ignoring case. |
| **Similarity**, such as `the close button icon is missing` | Uses MiniLM embeddings to rank up to 20 recent saved issues and returns up to five matches. |
| **Issue number**, such as `#226` | Looks up that exact number in the selected repository's saved issues, whichever search mode is selected. |

Each import checks at most three GitHub API pages and saves up to 20 issues. Pull requests are filtered out. Searches use stored data, so run another import if you need newer reports. Similarity scores suggest related reports. Read the originals before deciding whether two reports describe the same bug.

## Run locally

Use Node.js 24, npm, and a PostgreSQL database. The deployed app uses Neon Postgres.

```sh
git clone https://github.com/BhargavPanchal09/PainSignal_Ai.git
cd PainSignal_Ai/web
npm ci
```

Create `web/.env.local` with these two variables. For Neon, use the pooled connection string for `DATABASE_URL` and the direct connection string for `DATABASE_URL_UNPOOLED`. Keep both credentials in your local environment.

```dotenv
DATABASE_URL=your_pooled_connection_string
DATABASE_URL_UNPOOLED=your_direct_connection_string
```

From `web`, apply the database migration and start Next.js.

```sh
node --env-file=.env.local scripts/migrate.mjs
npm run dev
```

Open [localhost:3000](http://localhost:3000). The first similarity search downloads the model weights and can take longer than later searches.

## Development checks

Run these commands from `web`.

```sh
npm test
npm run lint
npm run build
```

## Stack and deployment

The app uses Next.js, TypeScript, Tailwind CSS, Neon Postgres, Transformers.js, and Vitest. The public deployment runs on Vercel with `web` as its project root and `DATABASE_URL` set in Production. The Vercel install command is `ONNXRUNTIME_NODE_INSTALL=skip npm ci` so the build uses the bundled CPU runtime without downloading optional CUDA files.

<details>
<summary>Dependency audit history from November 2026</summary>

Checked on November 14, 2026:

- `npm audit` reported seven moderate findings tracing to
  minimatch in the development linting dependency chain.
- `npm audit --omit=dev` reported zero vulnerabilities.
- The latest checked TypeScript ESLint release still required
  minimatch 10.x. No dependency override was applied.
- Recheck this advisory when updating dependencies:
  https://github.com/advisories/GHSA-g3hv-75wg-m249

Audit results do not guarantee that the application is secure.

### Follow-up — November 15, 2026

- After shadcn setup and Zod installation, npm audit reported
  12 findings: 2 low and 10 moderate.
- The report included deepmerge and minimatch in tooling dependencies.
- shadcn was moved to devDependencies without changing its version.
  This classification change does not fix the advisories.
- No forced downgrade or dependency override was applied.
- Lint and the production build passed after the change.

### Testing setup — November 18, 2026

- Added Vitest and aligned @types/node with Node.js 24.
- Three automated tests passed: GitHub refusal, simulated timeout,
  and failure after an earlier batch succeeds.
- Lint and the production build passed.
- npm audit reported 22 findings: 7 moderate and 15 high.
- npm audit --omit=dev reported zero findings.
- Tooling advisories remain unresolved. No forced downgrade was applied.
- Tests and builds passing do not resolve security advisories.

</details>
