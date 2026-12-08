# PainSignal AI

Have a bug and want to know if someone has already reported it? PainSignal AI helps you find related GitHub issues. Paste a public repository link, describe the problem in your own words, and open the original reports that look relevant.

[**Try the live app**](https://pain-signal-ai-jet.vercel.app)

## Try it in three steps

### 1. Save issues from a GitHub repository

Paste `https://github.com/jdan/98.css` into **GitHub repository URL** and click **Analyze repository**. The app saves up to 20 issues from a sample of recent GitHub activity. On a later visit, use **Load saved issues** to see what was already imported.

![PainSignal AI analyzing the 98.css repository and confirming that 20 issues were saved](docs/screenshots/01-import-issues.jpg)

### 2. Describe the problem in your own words

In **Search saved issues**, enter `window buttons do not render SVG icons`, choose **Similarity**, and click **Search**. In this example, the first match is **#226**, a report about missing window button icons.

![Similarity search for window buttons that do not render SVG icons, with issue 226 ranked first](docs/screenshots/02-similarity-search.jpg)

### 3. Open the original issue

Click **View on GitHub** to read the full report and its comments. If you already know the issue number, enter `#226` in the search box to open just that saved result. This works with either search mode selected.

![Searching for issue number 226 returns one result with a View on GitHub link](docs/screenshots/03-exact-issue-lookup.jpg)

## Which search should I use?

| What you know | What to do |
| --- | --- |
| A word or phrase from the report | Choose **Keyword** and try a word like `button`. |
| A description of the problem | Choose **Similarity** and describe what happened. |
| The issue number | Enter the number with a `#`, such as `#226`. |

Searches use the saved sample. Run **Analyze repository** again to refresh it. Similarity suggests reports to read, and the originals help you decide whether they describe the same bug.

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
