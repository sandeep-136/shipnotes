/* Tests for Shipnotes' parser, classifier, semver rule and markdown. */
import test from "node:test";
import assert from "node:assert/strict";
import { classify, nextVersion, parseLog, renderMarkdown, semverBump, summarise } from "./notes.js";

const DEFAULT_LOG = `commit 3f2a1b9c8d7e6f5a4b3c2d1e0f9a8b7c6d5e4f3a
Author: Ann <ann@example.com>
Date:   Mon Dec 22 10:00:00 2025 +0530

    feat(api): add rate limiting

    BREAKING CHANGE: the token endpoint moved to /v2/token

commit a1b2c3d4e5f60718293a4b5c6d7e8f9012345678
Author: Bob <bob@example.com>
Date:   Sun Dec 21 09:00:00 2025 +0530

    fix: stop the retry loop from sleeping twice
`;

const ONELINE_LOG = `3f2a1b9 feat(api): add rate limiting
a1b2c3d fix: stop the retry loop from sleeping twice
b9c8d7e chore: bump the linter
`;

const PIPED_LOG = `3f2a1b9|Ann|feat(api): add rate limiting
a1b2c3d|Bob|fix: stop the retry loop from sleeping twice
`;

test("parses the default multi-line log", () => {
  const commits = parseLog(DEFAULT_LOG);
  assert.equal(commits.length, 2);
  assert.equal(commits[0].sha, "3f2a1b9c8d7e6f5a4b3c2d1e0f9a8b7c6d5e4f3a");
  assert.equal(commits[0].subject, "feat(api): add rate limiting");
  assert.match(commits[0].body.join(" "), /BREAKING CHANGE: the token endpoint/);
});

test("parses a one-line log", () => {
  const commits = parseLog(ONELINE_LOG);
  assert.equal(commits.length, 3);
  assert.equal(commits[1].sha, "a1b2c3d");
  assert.equal(commits[1].subject, "fix: stop the retry loop from sleeping twice");
});

test("parses a piped log and keeps the author", () => {
  const commits = parseLog(PIPED_LOG);
  assert.equal(commits.length, 2);
  assert.equal(commits[0].author, "Ann");
  assert.equal(commits[1].subject, "fix: stop the retry loop from sleeping twice");
});

test("an empty log parses to nothing", () => {
  assert.deepEqual(parseLog(""), []);
  assert.deepEqual(parseLog("   \n\n").length, 0);
});

test("a conventional subject gives type, scope and description", () => {
  const result = classify({ subject: "feat(api): add rate limiting" });
  assert.equal(result.type, "feat");
  assert.equal(result.scope, "api");
  assert.equal(result.description, "add rate limiting");
  assert.equal(result.section, "Features");
  assert.equal(result.breaking, false);
});

test("a bang marks a breaking change", () => {
  assert.equal(classify({ subject: "feat(api)!: drop v1" }).breaking, true);
});

test("a BREAKING CHANGE footer marks a breaking change", () => {
  assert.equal(classify({ subject: "fix: tidy", body: ["BREAKING CHANGE: renamed the flag"] }).breaking, true);
});

test("a subject that is not conventional lands in Other", () => {
  const result = classify({ subject: "Updated the README again" });
  assert.equal(result.type, "other");
  assert.equal(result.section, "Other");
  assert.equal(result.description, "Updated the README again");
});

test("merge commits are recognised", () => {
  assert.equal(classify({ subject: "Merge branch 'main' into release" }).merge, true);
});

test("merge commits are skipped but counted", () => {
  const summary = summarise(`${ONELINE_LOG}b000000 Merge branch 'main'\n`);
  assert.equal(summary.skippedMerges, 1);
  assert.equal(summary.commits.length, 3);
});

test("a breaking change makes the bump major", () => {
  assert.equal(summarise(DEFAULT_LOG).bump, "major");
});

test("a feature with no breaking change makes the bump minor", () => {
  assert.equal(summarise(ONELINE_LOG).bump, "minor");
});

test("fixes and chores alone make the bump a patch", () => {
  assert.equal(semverBump([{ type: "fix" }, { type: "chore" }]), "patch");
  assert.equal(semverBump([{ type: "revert" }, { type: "other" }]), "patch");
});

test("an empty log is a patch with no sections", () => {
  const summary = summarise("");
  assert.equal(summary.sections.length, 0);
  assert.equal(summary.bump, "patch");
});

test("breaking changes get their own section, first", () => {
  const summary = summarise(DEFAULT_LOG);
  assert.deepEqual(summary.sections.map((section) => section.name), ["Breaking changes", "Fixes"]);
});

test("sections keep the log's own order inside them", () => {
  const log = `1111111 fix: first\n2222222 fix: second\n3333333 feat: third\n`;
  const summary = summarise(log);
  const fixes = summary.sections.find((section) => section.name === "Fixes");
  assert.deepEqual(fixes.commits.map((commit) => commit.description), ["first", "second"]);
});

test("nextVersion applies each bump", () => {
  assert.equal(nextVersion("1.4.2", "major"), "2.0.0");
  assert.equal(nextVersion("1.4.2", "minor"), "1.5.0");
  assert.equal(nextVersion("1.4.2", "patch"), "1.4.3");
  assert.equal(nextVersion("v0.9.9", "patch"), "0.9.10");
  assert.equal(nextVersion("", "patch"), "");
});

test("markdown links the short sha when a repo is given", () => {
  const summary = summarise(ONELINE_LOG);
  const md = renderMarkdown(summary, { version: "v1.5.0", repo: "https://github.com/sandeep-136/demo" });
  assert.match(md, /^## v1\.5\.0/m);
  assert.match(md, /\(https:\/\/github\.com\/sandeep-136\/demo\/commit\/3f2a1b9\)/);
  assert.match(md, /### Features/);
});

test("markdown leaves the sha bare without a repo", () => {
  const md = renderMarkdown(summarise(ONELINE_LOG), { version: "v1.5.0" });
  assert.match(md, /\(3f2a1b9\)/);
  assert.doesNotMatch(md, /github\.com/);
});

test("markdown can include authors", () => {
  const md = renderMarkdown(summarise(PIPED_LOG), { version: "v1.0.1", includeAuthors: true });
  assert.match(md, /— Ann/);
});

test("an empty summary says so in markdown", () => {
  assert.match(renderMarkdown(summarise(""), {}), /No commits matched/);
});
