import { describe, expect, it } from "vitest";
import { safeJsonParse } from "./safe-json.js";

describe("safeJsonParse", () => {
  it("parses valid JSON and falls back on invalid JSON", () => {
    expect(safeJsonParse('{"ok":true}', { ok: false })).toEqual({ ok: true });
    expect(safeJsonParse("{bad", { ok: false })).toEqual({ ok: false });
  });
});
