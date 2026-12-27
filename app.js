/* Shipnotes' page: everything runs here, the log never leaves the tab. */

import { nextVersion, renderMarkdown, summarise } from "./notes.js";

const view = document.getElementById("view");
const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const today = () => new Date().toISOString().slice(0, 10);

const SAMPLE = `commit 3f2a1b9c8d7e6f5a4b3c2d1e0f9a8b7c6d5e4f3a
Author: Sandeep Sagar <sandeep@example.com>
Date:   Sat Dec 27 10:12:00 2026 +0530

    feat(notes): group breaking changes into their own section

    The breaking section is always first, so a reader sees what will hurt
    before the features they want.

    BREAKING CHANGE: the parser now returns sections instead of a flat list

commit a1b2c3d4e5f60718293a4b5c6d7e8f9012345678
Author: Sandeep Sagar <sandeep@example.com>
Date:   Sat Dec 27 09:40:00 2026 +0530

    fix(log): stop treating an indented body line as a new commit

commit b9c8d7e6f5a4b3c2d1e0f9a8b7c6d5e4f3a2b1c0
Author: Sandeep Sagar <sandeep@example.com>
Date:   Fri Dec 26 18:02:00 2026 +0530

    chore: bump the linter

commit c0ffee1234567890abcdef1234567890abcdef12
Author: Sandeep Sagar <sandeep@example.com>
Date:   Fri Dec 26 17:55:00 2026 +0530

    Merge branch 'main' into release
`;

const saved = JSON.parse(localStorage.getItem("shipnotes") || "{}");
const state = {
  log: saved.log || "",
  repo: saved.repo || "",
  version: saved.version || "v1.0.0",
  date: saved.date || today(),
  authors: Boolean(saved.authors),
  copied: false,
};

function persist() {
  localStorage.setItem("shipnotes", JSON.stringify({
    log: state.log, repo: state.repo, version: state.version, date: state.date, authors: state.authors,
  }));
}

function compute() {
  const summary = summarise(state.log);
  const suggested = nextVersion(state.version, summary.bump);
  const markdown = renderMarkdown(summary, {
    version: state.version, date: state.date, repo: state.repo.trim(), includeAuthors: state.authors,
  });
  return { summary, suggested, markdown };
}

function notesView() {
  const { summary, suggested, markdown } = compute();
  const kept = summary.commits.length;
  return `<h1>Release notes from a git log</h1>
    <p class="lede">Paste <code class="mono">git log</code> from a repository. Conventional commit subjects are grouped into breaking changes, features, fixes and the rest, with a semver bump to match and a link per commit.</p>

    <label for="log">The log</label>
    <textarea id="log" spellcheck="false" placeholder="git log --pretty=format:'%H %s' or plain git log">${esc(state.log)}</textarea>
    <div class="actions">
      <button id="example" class="ghost">Load an example</button>
      <button id="clear" class="ghost">Clear</button>
    </div>

    <div class="row3" style="margin-top:6px">
      <div><label for="version">Version</label><input id="version" value="${esc(state.version)}" placeholder="v1.5.0"></div>
      <div><label for="date">Date</label><input id="date" value="${esc(state.date)}" placeholder="2026-12-27"></div>
    </div>
    <label for="repo">Repository URL (optional, for commit links)</label>
    <input id="repo" value="${esc(state.repo)}" placeholder="https://github.com/sandeep-136/shipnotes">
    <label class="check"><input type="checkbox" id="authors" ${state.authors ? "checked" : ""}> Include the author on each line</label>

    <div class="grid">
      <div class="stat"><b>${kept}</b><span>commits kept</span></div>
      <div class="stat"><b>${summary.skippedMerges}</b><span>merges skipped</span></div>
      <div class="stat"><b><span class="pill ${summary.bump}">${summary.bump}</span></b><span>semver bump</span></div>
      <div class="stat"><b>${suggested ? esc(suggested) : "—"}</b><span>next version</span></div>
    </div>
    <p class="note" id="empty-note" ${kept === 0 ? "" : "hidden"}>Nothing parsed yet. Paste a log, or load the example to see the shape.</p>

    <h2>The notes</h2>
    <div class="actions">
      <button id="copy">Copy markdown</button>
      <button id="download" class="ghost">Download .md</button>
      <span class="stamp" id="copy-msg">${state.copied ? "Copied." : ""}</span>
    </div>
    <pre class="out" id="out">${esc(markdown)}</pre>
    <p class="stamp" style="margin-top:18px"><a href="#/rules">the rules, and what this cannot know</a></p>`;
}

function rulesView() {
  return `<a class="back" href="#/">&larr; back to the notes</a>
    <h1>The rules, and what this cannot know</h1>
    <div class="method">
    <ul>
      <li><b>Log shapes</b>: the default multi-line <code>git log</code>, <code>git log --oneline</code>, and <code>git log --pretty=format:'%h|%an|%s'</code>. A commit starts at a line that begins with a 7 to 40 character SHA, or at a piped line.</li>
      <li><b>Classification</b> is by the subject's conventional-commit prefix: <code>feat</code>, <code>fix</code>, <code>perf</code>, <code>refactor</code>, <code>docs</code>, <code>test</code>, <code>build</code>, <code>ci</code>, <code>chore</code>, <code>style</code>, <code>revert</code>. A scope in brackets is shown in bold. Anything without a prefix goes under Other with its subject unchanged.</li>
      <li><b>Breaking changes</b>: a <code>!</code> before the colon, or a <code>BREAKING CHANGE:</code> footer in the body. They get their own section, first, and they decide the bump.</li>
      <li><b>The semver bump</b> follows one rule: any breaking change is a major, otherwise any feature is a minor, otherwise a patch. A revert or a chore never bumps a minor on its own.</li>
      <li><b>Merge commits</b> are skipped and counted, because "Merge branch 'main'" is not a change a reader wants in the notes.</li>
      <li><b>What it cannot know</b>: whether the commit messages were written as conventional commits in the first place (a repository that writes "fixed the bug" will fill Other), what a breaking change actually breaks, which commits are already released, or whether two commits in the list belong to the same pull request. It reads the text you paste and nothing else.</li>
      <li><b>Nothing leaves the tab</b>: there is no server, and the only thing stored is your log, version and options in this browser's local storage.</li>
    </ul>
    <p>21 tests run the parser, the classifier, the semver rule and the markdown with no browser: three log shapes, indented bodies and footers, merge skipping, the breaking-change rules, the bump for each kind of log, next-version arithmetic, section order, the order inside a section, links with and without a repository, authors, and empty input.</p>
    </div>`;
}

function paint() {
  const hash = location.hash.replace(/^#/, "") || "/";
  if (hash === "/rules") {
    document.title = "The rules · Shipnotes";
    view.innerHTML = rulesView();
  } else {
    document.title = "Shipnotes · release notes from a git log";
    view.innerHTML = notesView();
    wire();
  }
  window.scrollTo(0, 0);
}

function refreshPreview() {
  const { markdown, summary, suggested } = compute();
  const out = document.getElementById("out");
  if (out) out.textContent = markdown;
  const note = document.getElementById("empty-note");
  if (note) note.hidden = summary.commits.length > 0;
  const stats = document.querySelectorAll(".stat b");
  if (stats.length === 4) {
    stats[0].textContent = summary.commits.length;
    stats[1].textContent = summary.skippedMerges;
    stats[2].innerHTML = `<span class="pill ${summary.bump}">${summary.bump}</span>`;
    stats[3].textContent = suggested || "—";
  }
  persist();
}

function wire() {
  const log = document.getElementById("log");
  log.addEventListener("input", () => { state.log = log.value; refreshPreview(); });
  const version = document.getElementById("version");
  version.addEventListener("input", () => { state.version = version.value.trim(); refreshPreview(); });
  const date = document.getElementById("date");
  date.addEventListener("input", () => { state.date = date.value.trim(); refreshPreview(); });
  const repo = document.getElementById("repo");
  repo.addEventListener("input", () => { state.repo = repo.value.trim(); refreshPreview(); });
  const authors = document.getElementById("authors");
  authors.addEventListener("change", () => { state.authors = authors.checked; refreshPreview(); });

  document.getElementById("example").addEventListener("click", () => {
    state.log = SAMPLE;
    document.getElementById("log").value = SAMPLE;
    refreshPreview();
  });
  document.getElementById("clear").addEventListener("click", () => {
    state.log = "";
    document.getElementById("log").value = "";
    refreshPreview();
  });
  document.getElementById("copy").addEventListener("click", async () => {
    const { markdown } = compute();
    try {
      await navigator.clipboard.writeText(markdown);
      document.getElementById("copy-msg").textContent = "Copied.";
    } catch (error) {
      document.getElementById("copy-msg").textContent = "Copy failed; select the text instead.";
    }
  });
  document.getElementById("download").addEventListener("click", () => {
    const { markdown } = compute();
    const blob = new Blob([markdown + "\n"], { type: "text/markdown" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `release-notes-${state.version || "notes"}.md`.replace(/[^\w.-]/g, "-");
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 4000);
  });
}

window.addEventListener("hashchange", paint);
paint();
