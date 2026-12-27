/* Shipnotes: turn a git log into release notes.
 *
 * The parsing and the semver decision are here as pure functions with no DOM,
 * so they can be tested without a browser. Three log shapes are understood:
 * the default multi-line format, `--oneline`, and `%h|%an|%s`.
 */

const COMMIT_HEADER = /^commit\s+([0-9a-f]{7,40})\s*$/i;
const ONELINE = /^([0-9a-f]{7,40})\s+(\S.*)$/;
const PIPED = /^([0-9a-f]{7,40})\|([^|]*)\|(.*)$/;
const CONVENTIONAL = /^([a-zA-Z]+)(?:\(([^)]+)\))?(!)?:\s*(.+)$/;

export const TYPES = {
  feat: "Features",
  fix: "Fixes",
  perf: "Performance",
  refactor: "Refactoring",
  docs: "Docs",
  test: "Tests",
  build: "Build",
  ci: "CI",
  chore: "Chores",
  style: "Style",
  revert: "Reverts",
};

export const SECTION_ORDER = [
  "Breaking changes", "Features", "Fixes", "Performance", "Refactoring",
  "Docs", "Tests", "Build", "CI", "Chores", "Style", "Reverts", "Other",
];

export function parseLog(text) {
  const lines = String(text || "").split(/\r?\n/);
  const commits = [];
  let current = null;
  let inBody = false;

  const start = (sha, author = "", subject = "") => {
    current = { sha: sha.toLowerCase(), author, subject, body: [] };
    commits.push(current);
    inBody = false;
  };

  for (const line of lines) {
    const header = line.match(COMMIT_HEADER);
    if (header) {
      start(header[1]);
      continue;
    }
    const piped = line.match(PIPED);
    if (piped) {
      start(piped[1], piped[2].trim(), piped[3].trim());
      inBody = true;
      continue;
    }
    const oneline = line.match(ONELINE);
    if (oneline && !/^[0-9a-f]{7,40}\s*$/.test(line)) {
      // A one-line log has no headers, so every match starts a commit.
      start(oneline[1], "", oneline[2].trim());
      inBody = true;
      continue;
    }
    if (!current) continue;
    if (/^(Author|Date|Merge):/i.test(line) || /^\s*$/.test(line)) {
      if (current.subject) inBody = true;
      continue;
    }
    const cleaned = line.replace(/^\s{1,8}/, "").trim();
    if (!cleaned) continue;
    if (!current.subject) current.subject = cleaned;
    else if (inBody || current.body.length || /^[A-Z][A-Z -]+:/.test(cleaned)) {
      current.body.push(cleaned);
      inBody = true;
    } else {
      current.subject = `${current.subject} ${cleaned}`.trim();
    }
  }
  return commits;
}

export function classify(commit) {
  const subject = (commit.subject || "").trim();
  const body = (commit.body || []).join("\n");
  const breakingFooter = /^BREAKING[ -]CHANGE:/m.test(body);
  const merge = /^Merge\b/i.test(subject);
  const match = subject.match(CONVENTIONAL);
  if (!match) {
    return {
      type: "other", section: "Other", scope: "", description: subject,
      breaking: breakingFooter, merge,
    };
  }
  const [, rawType, scope = "", bang = "", description] = match;
  const type = rawType.toLowerCase();
  return {
    type,
    section: TYPES[type] || "Other",
    scope,
    description: description.trim(),
    breaking: Boolean(bang) || breakingFooter,
    merge,
  };
}

export function summarise(text) {
  const commits = parseLog(text).map((commit) => ({ ...commit, ...classify(commit) }));
  const skippedMerges = commits.filter((commit) => commit.merge).length;
  const kept = commits.filter((commit) => !commit.merge);
  const breaking = kept.filter((commit) => commit.breaking);
  const sections = new Map();
  for (const commit of kept) {
    const name = commit.breaking ? "Breaking changes" : commit.section;
    if (!sections.has(name)) sections.set(name, []);
    sections.get(name).push(commit);
  }
  const ordered = SECTION_ORDER.filter((name) => sections.has(name))
    .map((name) => ({ name, commits: sections.get(name) }));
  return { commits: kept, sections: ordered, breaking, skippedMerges, bump: semverBump(kept) };
}

export function semverBump(commits) {
  if (commits.some((commit) => commit.breaking)) return "major";
  if (commits.some((commit) => commit.type === "feat")) return "minor";
  return "patch";
}

export function nextVersion(current, bump) {
  const match = String(current || "").trim().match(/^v?(\d+)\.(\d+)\.(\d+)/);
  if (!match) return "";
  const [major, minor, patch] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (bump === "major") return `${major + 1}.0.0`;
  if (bump === "minor") return `${major}.${minor + 1}.0`;
  return `${major}.${minor}.${patch + 1}`;
}

export function renderMarkdown(summary, options = {}) {
  const { version = "", date = "", repo = "", includeAuthors = false } = options;
  const heading = version ? `## ${version}${date ? ` — ${date}` : ""}` : `## Release${date ? ` — ${date}` : ""}`;
  const lines = [heading, ""];
  if (!summary.sections.length) {
    lines.push("No commits matched.");
    return lines.join("\n");
  }
  for (const section of summary.sections) {
    lines.push(`### ${section.name}`, "");
    for (const commit of section.commits) {
      const sha = commit.sha.slice(0, 7);
      const link = repo ? `[${sha}](${repo.replace(/\/$/, "")}/commit/${commit.sha})` : sha;
      const scope = commit.scope ? `**${commit.scope}:** ` : "";
      const author = includeAuthors && commit.author ? ` — ${commit.author}` : "";
      lines.push(`- ${scope}${commit.description} (${link})${author}`);
    }
    lines.push("");
  }
  return lines.join("\n").trimEnd();
}
