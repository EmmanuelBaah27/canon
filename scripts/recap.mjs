#!/usr/bin/env node
// Collects one day's raw material for the daily recap (docs/recaps/README.md).
// Usage: pnpm recap [--date YYYY-MM-DD] [--json]
// The date defaults to yesterday in local time. Output goes to stdout; an agent
// reads it and writes docs/recaps/<date>.md.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";

const MAX_TEXT = 1200;

export function localDate(date) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function yesterday(now = new Date()) {
  const d = new Date(now);
  d.setDate(d.getDate() - 1);
  return localDate(d);
}

function clip(text) {
  const t = text.trim();
  return t.length > MAX_TEXT ? `${t.slice(0, MAX_TEXT)} …[cut]` : t;
}

function textOf(content) {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .filter((b) => b?.type === "text" && typeof b.text === "string")
    .map((b) => b.text)
    .join("\n");
}

// Harness-injected text that is not something the owner said.
function isNoise(text) {
  return (
    !text.trim() ||
    /^<(system-reminder|command-|local-command|task-notification|side-sessions-event)/.test(text.trim()) ||
    text.startsWith("[Request interrupted")
  );
}

/** Parse one transcript (JSONL text) into the turns that fall on `date`. */
export function parseTranscript(jsonl, date) {
  let title = null;
  const turns = [];
  for (const line of jsonl.split("\n")) {
    if (!line.trim()) continue;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    if (entry.type === "custom-title" && entry.customTitle) title = entry.customTitle;
    if (entry.type !== "user" && entry.type !== "assistant") continue;
    if (entry.isSidechain || entry.isMeta || !entry.timestamp) continue;
    if (localDate(new Date(entry.timestamp)) !== date) continue;
    const text = textOf(entry.message?.content);
    if (isNoise(text)) continue;
    turns.push({
      at: new Date(entry.timestamp).toTimeString().slice(0, 5),
      who: entry.type === "user" ? "owner" : "agent",
      text: clip(text),
    });
  }
  return { title, turns };
}

// Claude Code names each project folder after its absolute path, with every
// character that is not a letter or digit replaced by "-".
export function projectSlug(path) {
  return path.replace(/[^a-zA-Z0-9]/g, "-");
}

export function projectsRoot(env = process.env) {
  return join(env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude"), "projects");
}

// Every checkout of this repository: the main one and each git worktree.
export function canonCheckouts(repoDir) {
  try {
    const out = execFileSync("git", ["worktree", "list", "--porcelain"], { cwd: repoDir, encoding: "utf8" });
    return out
      .split("\n")
      .filter((l) => l.startsWith("worktree "))
      .map((l) => l.slice("worktree ".length));
  } catch {
    return [repoDir];
  }
}

function firstCwd(jsonl) {
  const m = jsonl.match(/"cwd":"((?:[^"\\]|\\.)*)"/);
  return m ? JSON.parse(`"${m[1]}"`) : null;
}

function inside(path, checkout) {
  const base = checkout.replace(/\/+$/, "");
  return path === base || path.startsWith(`${base}/`);
}

/**
 * Transcript files for Canon checkouts only. A folder whose slug equals a
 * checkout's (or one of its .claude/worktrees) counts whole. A folder whose
 * slug only starts with one may be a subdirectory or a sibling repo, so each
 * file counts only if its session started inside a checkout.
 */
export function transcriptFiles(checkouts, root = projectsRoot()) {
  if (!existsSync(root)) return [];
  const slugs = checkouts.map(projectSlug);
  const files = [];
  for (const name of readdirSync(root)) {
    const exact = slugs.some((s) => name === s || name.startsWith(`${s}--claude-worktrees-`));
    const maybe = !exact && slugs.some((s) => name.startsWith(`${s}-`));
    if (!exact && !maybe) continue;
    const dir = join(root, name);
    for (const file of readdirSync(dir).filter((f) => f.endsWith(".jsonl"))) {
      const path = join(dir, file);
      if (exact) {
        files.push(path);
        continue;
      }
      const cwd = firstCwd(readFileSync(path, "utf8"));
      if (cwd && checkouts.some((c) => inside(cwd, c))) files.push(path);
    }
  }
  return files;
}

export function collectSessions(date, files) {
  const sessions = [];
  for (const path of files) {
    const { title, turns } = parseTranscript(readFileSync(path, "utf8"), date);
    if (turns.length) sessions.push({ id: basename(path, ".jsonl"), title, turns });
  }
  return sessions.sort((a, b) => a.turns[0].at.localeCompare(b.turns[0].at));
}

function collectCommits(date, cwd) {
  try {
    const out = execFileSync(
      "git",
      ["log", "--all", `--since-as-filter=${date} 00:00`, `--until=${date} 23:59:59`, "--date=format:%H:%M", "--pretty=%cd %h %s%n%b%x1e"],
      { cwd, encoding: "utf8" },
    );
    return out
      .split("\x1e")
      .map((c) => c.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

function render({ date, sessions, commits }) {
  const lines = [`# Raw material for ${date}`, ""];
  lines.push(`## Commits (${commits.length})`, "", ...(commits.length ? commits.map((c) => `- ${c.replace(/\n+/g, " / ")}`) : ["None."]), "");
  lines.push(`## Sessions (${sessions.length})`, "");
  for (const s of sessions) {
    lines.push(`### ${s.title ?? s.id} (${s.id})`, "");
    for (const t of s.turns) lines.push(`[${t.at}] ${t.who}: ${t.text}`, "");
  }
  return lines.join("\n");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const i = args.indexOf("--date");
  const date = i >= 0 ? args[i + 1] : yesterday();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? "")) {
    console.error("Usage: pnpm recap [--date YYYY-MM-DD] [--json]");
    process.exit(1);
  }
  const root = fileURLToPath(new URL("..", import.meta.url));
  const files = transcriptFiles(canonCheckouts(root));
  const data = { date, sessions: collectSessions(date, files), commits: collectCommits(date, root) };
  data.empty = !data.sessions.length && !data.commits.length;
  console.log(args.includes("--json") ? JSON.stringify(data, null, 2) : render(data));
}
