import { describe, expect, it } from "vitest";
import { isPrimaryShortcut } from "./shortcuts";

describe("isPrimaryShortcut", () => {
  it("matches Ctrl+K and Cmd+K", () => {
    expect(isPrimaryShortcut({ key: "k", ctrlKey: true }, "k")).toBe(true);
    expect(isPrimaryShortcut({ key: "K", metaKey: true }, "k")).toBe(true);
    expect(isPrimaryShortcut({ key: "k" }, "k")).toBe(false);
  });
});
