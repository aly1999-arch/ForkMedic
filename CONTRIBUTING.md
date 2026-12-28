# Contributing to ForkMedic

Keep the default workflow usable offline, without accounts or dependencies.

## Verify changes

1. Run `npm test` with Node 22+ and Git installed.
2. Run `npm run demo` and inspect reports/report.html and reports/report.md.
3. Run `npm run build` and open reports/ForkMedic.html. Compare two forks, filter by name and load sample.json.
4. For network changes, test a public repo with a small request limit. Never include private reports in an issue.

The test suite creates a temporary Git history from scratch. It compares a cherry-pick, a reverted change, a competing edit and an already integrated file while verifying that HEAD and the worktree stay unchanged. It also covers pagination, error responses, filtered diffs, malformed reports and the dashboard with a DOM double. HTTP tests replay representative responses offline, including selected metadata from the README example.

## Design

- core.js handles path checks, fingerprints, scoring and imports.
- github.js uses the public REST API and an optional CLI-only token.
- local.mjs runs Git in an existing trusted directory. Never execute downloaded code or add automatic installation.
- report.js, ui.js and index.html present evidence. Escape all imported text. Construct GitHub links from validated names and revision identifiers.
- Snapshots have version 1, base, mode, query, file, warnings and rows. See sample.json for a small example. Add regression tests when changing this format.

Useful improvements include more precise rename support, better language-specific search terms and additional Git history fixtures. Explain any scoring change with a before-and-after example.
