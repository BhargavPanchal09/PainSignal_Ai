# PainSignal AI

Turn messy GitHub issues into clear, actionable insights.

## Project goal

Help maintainers discover potentially related GitHub issues
and inspect the original reports.

Similar reports do not necessarily share the same root cause.

## Live demo

[Open PainSignal AI](https://pain-signal-ai-jet.vercel.app) to explore potentially related issues from a public GitHub repository.

1. Paste `https://github.com/jdan/98.css` into **GitHub repository URL**.
2. Click **Analyze repository** to fetch and save a sample of recent issues, or **Load saved issues** to reuse an existing import.
3. In **Search saved issues**, enter `the close button icon is missing`, select **Similarity**, and click **Search**.
4. Try `#226` for an exact lookup of the window button icon report, if it was included in the saved sample. Use **View on GitHub** to read the original report.

Keyword search matches text in saved titles and descriptions. Similarity search ranks a sample of saved issues by how closely they match your description.

## Dependency audit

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