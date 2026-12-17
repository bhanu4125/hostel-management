import { describe, expect, it } from "vitest";
import manifest from "./manifest";

describe("web app manifest", () => {
  it("describes an installable standalone app with PNG icons", () => {
    const doc = manifest();
    expect(doc.name).toContain("Hostel Management");
    expect(doc.display).toBe("standalone");
    expect(doc.start_url).toBe("/dashboard");
    const icons = doc.icons ?? [];
    expect(icons.some((i) => i.sizes === "192x192" && i.type === "image/png")).toBe(true);
    expect(icons.some((i) => i.sizes === "512x512" && i.type === "image/png")).toBe(true);
    expect(icons.some((i) => i.purpose === "maskable")).toBe(true);
  });
});
