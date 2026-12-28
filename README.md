![ForkMedic — a grafted pear branch bound with twine](graft.webp)

**Has someone already fixed your bug in a fork?** Give ForkMedic an issue, a pull request, a filename or a symptom. It shows you which forks changed the relevant code, how far behind they are and where the same edit turns up twice.

[Source ZIP](https://github.com/aly1999-arch/ForkMedic/archive/refs/heads/main.zip) · [Recorded example](sample.json) · [How to contribute](CONTRIBUTING.md) · [MIT license](LICENSE)

## Try it without an account

1. Extract the ZIP and open **index.html** in a current browser. Keep the other files in the same directory.
2. The demo uses invented forks. Check the first two rows to compare the same reference edit in two branches. Look at how many upstream commits each lacks and which one changes build files.
3. Use **Open snapshot** and select **sample.json** for a real example. Choose **Fill real example** and then **Compare forks** to repeat against public GitHub. The results can change.
4. Search for your issue. Use a GitHub issue URL to extract terms from its title, a pull request URL to compare reference edits, or an owner/repository with terms or an exact relative path.
5. Inspect the evidence. Check two boxes to compare candidates. Export an HTML report, Markdown, or JSON that another contributor can open in the dashboard.

No build step or API key is required. The browser sends requests to api.github.com. Local Git analysis and authenticated access use the CLI. If the browser blocks local file requests or Web Crypto, run the CLI and open the resulting snapshot.

## Real example

Which of five popular forks changed `README-zh-tw.md` relative to its shared ancestor with [jlevy/the-art-of-command-line](https://github.com/jlevy/the-art-of-command-line)?

| Sampled fork owner | Commits ahead | Commits behind | Requested path in diff |
| --- | ---: | ---: | --- |
| chusiang | 6 | 610 | Yes |
| japanihon | 0 | 10 | No |
| bermanto | 0 | 803 | No |
| Ungsik-Yun | 0 | 807 | No |
| csvoss | 0 | 1,157 | No |

[Inspect the exact 11-file comparison](https://github.com/jlevy/the-art-of-command-line/compare/6b50745d2e788add2e8f1ed29010e72659a9a074...chusiang:daf95b31cdf2d18422df81f8aeafc852285ae644). The translation appears in the fork’s changes. A branch that far behind needs careful review. This demonstrates path discovery, not a recommendation to replace the project. The sample contains selected historical API metadata, without the document contents.

## Command line

Use [Node.js 22+](https://nodejs.org/). The optional local mode also requires modern Git. Run these commands from the extracted directory. No dependencies to install.

```sh
npm test
npm run demo
node cli.mjs --input sample.json --out reports
node cli.mjs jlevy/the-art-of-command-line --file README-zh-tw.md --limit 5 --out reports
```

Replace the placeholders in these patterns with your own project.

```sh
node cli.mjs owner/repo --query "timezone midnight" --sort newest --limit 15
node cli.mjs https://github.com/owner/repo/issues/123 --file src/date.js
node cli.mjs https://github.com/owner/repo/pull/456 --out reports
node cli.mjs owner/repo --file src/date.js --forks alice/repo,bob/repo
```

**Inspect a local repository** with the branches you already have. This also works offline. Use a trusted clone with enough history to find a common ancestor. The tool does not fetch, checkout, merge, apply patches, install packages or run the candidate project.

```sh
node cli.mjs --local ../my-project --base main --refs forkA/main,forkB/main --file src/date.js --out reports
node cli.mjs --local ../my-project --base main --refs alternative,old-fix --reference proposed-fix
```

Reference mode compares the net edits from the common ancestor of the base and reference. Choose a reference branch with an independent change. A reference already contained in the base has no such diff.

| Argument | Meaning |
| --- | --- |
| --file | Exact repository-relative path. Forks without a matching path in the comparison score zero. |
| --query | Up to 400 characters. Overrides the issue or PR title. |
| --forks | Comma-separated full names. Uses each fork’s default branch and checks the upstream network. |
| --limit | Default 12, max 500 in CLI or 100 in browser. |
| --sort | stargazers, newest, oldest or watchers. Controls sampling only. |
| --budget | Maximum API calls. Default 40. Up to 1,500 in CLI or 200 in browser. |
| --local / --base / --refs | Trusted Git directory, base ref (default HEAD), and up to 100 comma-separated local refs. |
| --reference | Optional local ref whose edits you want to find. |
| --out | Write or replace report.md, report.html and snapshot.json in the chosen directory. |
| --input | Reopen an exported snapshot without contacting GitHub. |
| npm run build | Generate a portable dashboard in reports/ForkMedic.html. |

Exit 0 means the requested sample completed. Exit 2 indicates invalid input, an error, or partial coverage. A partial scan can still produce reports. Empty results do not prove no fork has a fix.

![A gardener picking pears in a hillside orchard](orchard.webp)

## How to read the results

1. **Sample.** GitHub returns forks by your chosen order. The tool compares each default branch with upstream. Selecting specific forks is useful if you already have candidates. Local mode compares the refs you specify.
2. **Review the net diff.** Only edits since the common ancestor count. A reverted change with no remaining file differences scores zero. A matching commit message can outlive its change. Follow links to inspect the diff.
3. **Match references.** Text fingerprints use SHA-256 over the path and ordered added and deleted lines. Context and hunk offsets are ignored. Indentation matters. Identical hashes can miss context differences and are not proof of semantic equivalence. Binary, truncated and ambiguous newline patches do not earn an exact match. Extra files in a fork do not invalidate a reference match.
4. **Compare families.** A family requires the same set of fingerprints for all examined paths. A file filter narrows that comparison to the requested path. Always inspect other changes too.
5. **Check divergence.** Exact-path searches compare the current upstream and candidate Git blobs when available. Already-identical files score zero. Missing upstream paths, removals, renames or unavailable metadata may prevent this check. The general search does not prove an edit is absent upstream.

The ranking gives priority to matching all reference files, then the number matched, evidence score and fewer commits behind. A full reference contributes 85 points, a partial reference 50, an exact path 30, matching terms in changed lines or paths up to 45 and in commit subjects up to 20. Scores cap at 100. Up to 12 distinct nontrivial query terms are matched as case-insensitive substrings. Scores describe evidence strength, never likelihood of correctness. Stars do not enter the score. Last push describes the repository, while local dates describe the branch tip.

## Limitations and responsible use

- GitHub’s [compare endpoint](https://docs.github.com/en/rest/commits/commits#compare-two-commits) limits returned files and commits. Recheck capped results locally. PR reference scans stop before 300 files. Only default branches are sampled remotely. GitHub can reject large comparisons, renamed forks and branches with unusual names.
- Local analysis inspects at most 100 file patches and 250 commit subjects per ref. Large patches may lack fingerprints. Each Git subprocess has a 30-second timeout and 16 MiB output cap. Path comparisons treat renames as separate deletions and additions in local mode.
- Up to 60 relevant files and five matching commit subjects are displayed per candidate. The report includes filenames, revisions, search terms and selected subjects. Review before sharing. Never treat imported JSON as an authenticated finding.
- Anonymous GitHub API requests have [hourly limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api). Try a smaller sample or wait for the reset. For private access, supply GH_TOKEN or GITHUB_TOKEN through your shell's credential manager with read-only contents, issues, pull requests and metadata access as needed. Do not paste tokens into the dashboard. Redirects are rejected. Use current repository names.
- Review changes, license terms, dependencies, build configuration, release history and compatibility before adopting a fork. Reproduce the bug and test any proposed change in isolation. This tool does not certify code or maintainers.
