import assert from "node:assert/strict";
import { test } from "node:test";
import { localDate, parseTranscript, yesterday } from "./recap.mjs";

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
