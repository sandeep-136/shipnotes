# Shipnotes

Paste a `git log` and get release notes: conventional commits grouped into breaking changes, features, fixes and the rest, with a semver bump to match and a link per commit. Live at **https://sandeep-136.github.io/shipnotes/**

## What it does

- Reads three log shapes: the default multi-line `git log`, `git log --oneline`, and `git log --pretty=format:'%h|%an|%s'`.
- Classifies each subject by its conventional-commit prefix (`feat`, `fix`, `perf`, `refactor`, `docs`, `test`, `build`, `ci`, `chore`, `style`, `revert`), keeps the scope, and puts anything without a prefix under Other.
- Treats a `!` before the colon or a `BREAKING CHANGE:` footer as a breaking change, gives those their own section first, and lets them decide the bump.
- Suggests a semver bump with one rule: any breaking change is a major, otherwise any feature is a minor, otherwise a patch. `nextVersion` turns the current version and the bump into the next one.
- Skips merge commits and counts them, because "Merge branch 'main'" is not a change a reader wants.
- Renders markdown with commit links when a repository URL is given, an optional author line, a copy button and a `.md` download.

Everything runs in the page. The log is never sent anywhere; the only thing stored is the log, version and options in this browser's local storage.

## Tests

```
node --test test_notes.mjs
```

21 tests, no browser: the three log shapes, indented bodies and footers, merge skipping, a conventional subject giving type and scope, the two breaking-change rules, non-conventional subjects landing in Other, the bump for each kind of log, next-version arithmetic including a `v` prefix, section order with breaking first, the order inside a section, markdown links with and without a repository, authors, and empty input.

## What it cannot know

Whether the messages were written as conventional commits at all, what a breaking change actually breaks, which commits are already released, or whether two commits in the list belong to the same pull request. It reads the text you paste and nothing else.

A project by Sandeep Sagar
