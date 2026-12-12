import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { localDate, parseTranscript, projectSlug, projectsRoot, transcriptDirs, yesterday } from "./recap.mjs";

const at = (h) => new Date(2026, 11, 12, h, 0).toISOString();
const line = (o) => JSON.stringify(o);

test("keeps owner and agent text on the date, drops noise and other days", () => {
  const jsonl = [
    line({ type: "custom-title", customTitle: "Fix grid" }),
    line({ type: "user", timestamp: at(9), message: { content: "why does the grid drift?" } }),
    line({ type: "user", timestamp: at(9), message: { content: [{ type: "tool_result", content: "x" }] } }),
    line({ type: "user", timestamp: at(9), message: { content: "<system-reminder>hi</system-reminder>" } }),
    line({ type: "assistant", timestamp: at(10), message: { content: [{ type: "text", text: "Found it: rounding." }, { type: "tool_use" }] } }),
    line({ type: "assistant", timestamp: at(10), isSidechain: true, message: { content: [{ type: "text", text: "subagent" }] } }),
    line({ type: "user", timestamp: new Date(2026, 11, 13, 9).toISOString(), message: { content: "next day" } }),
    "not json",
  ].join("\n");
  const { title, turns } = parseTranscript(jsonl, "2026-12-12");
  assert.equal(title, "Fix grid");
  assert.deepEqual(
    turns.map((t) => [t.who, t.text]),
    [
      ["owner", "why does the grid drift?"],
      ["agent", "Found it: rounding."],
    ],
  );
});

test("clips long text", () => {
  const jsonl = line({ type: "user", timestamp: at(9), message: { content: "a".repeat(5000) } });
  assert.match(parseTranscript(jsonl, "2026-12-12").turns[0].text, /…\[cut\]$/);
});

test("yesterday crosses month boundaries in local time", () => {
  assert.equal(yesterday(new Date(2026, 11, 1, 6)), "2026-11-30");
  assert.equal(localDate(new Date(2026, 0, 5)), "2026-01-05");
});

test("scans only transcript folders of Canon checkouts", () => {
  const root = mkdtempSync(join(tmpdir(), "recap-"));
  for (const name of [
    "-Volumes-APF-Canon",
    "-Volumes-APF-Canon--claude-worktrees-fix-grid",
    "-Volumes-APF-CodexWorktrees-byol",
    "-Volumes-APF-Canon-other-repo",
    "-workspace-canonical-icons",
  ]) mkdirSync(join(root, name));
  const found = transcriptDirs(["/Volumes/APF/Canon", "/Volumes/APF/CodexWorktrees/byol"], root)
    .map((d) => d.slice(root.length + 1))
    .sort();
  assert.deepEqual(found, ["-Volumes-APF-Canon", "-Volumes-APF-Canon--claude-worktrees-fix-grid", "-Volumes-APF-CodexWorktrees-byol"]);
  assert.equal(projectSlug("/Volumes/APF/Canon-can.50"), "-Volumes-APF-Canon-can-50");
});

test("reads transcripts from CLAUDE_CONFIG_DIR when set", () => {
  assert.equal(projectsRoot({ CLAUDE_CONFIG_DIR: "/custom/claude" }), "/custom/claude/projects");
  assert.match(projectsRoot({}), /\.claude\/projects$/);
});
