import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ApiReference, groupEndpoints, type OpenApiDoc } from "./ApiReference";

const SPEC: OpenApiDoc = {
  openapi: "3.1.0",
  info: { title: "Hostel Management System API", version: "1.0.0", description: "Hostel API" },
  tags: [{ name: "Auth" }, { name: "Complaints" }],
  paths: {
    "/auth/login": { post: { summary: "Password login", tags: ["Auth"] } },
    "/complaints": {
      get: { summary: "List complaints", tags: ["Complaints"] },
      post: { summary: "File a complaint", tags: ["Complaints"] },
    },
    "/health": { get: { summary: "Liveness probe" } },
  },
};

describe("ApiReference", () => {
  it("renders title, tag groups and method badges", () => {
    render(<ApiReference spec={SPEC} />);
    expect(screen.getByRole("heading", { name: "Hostel Management System API" })).toBeTruthy();
    expect(screen.getByText("/auth/login")).toBeTruthy();
    expect(screen.getByText("Password login")).toBeTruthy();
    expect(screen.getByText("/health")).toBeTruthy();
    expect(screen.getByText("Other")).toBeTruthy();
    expect(screen.getAllByText("GET").length).toBeGreaterThanOrEqual(2);
  });

  it("filters endpoints by path or summary and shows the empty state", () => {
    render(<ApiReference spec={SPEC} />);
    const input = screen.getByLabelText("Filter endpoints");
    fireEvent.change(input, { target: { value: "complaint" } });
    expect(screen.getAllByText("/complaints")).toHaveLength(2);
    expect(screen.queryByText("/auth/login")).toBeNull();

    fireEvent.change(input, { target: { value: "zzz-no-match" } });
    expect(screen.getByText(/No endpoints match/)).toBeTruthy();
  });

  it("shows a loading state before the spec arrives", () => {
    render(<ApiReference spec={null} isLoading />);
    expect(screen.getByText(/Loading API reference/)).toBeTruthy();
  });

  it("groupEndpoints preserves declared tag order then alphabetical", () => {
    const groups = groupEndpoints(SPEC);
    expect(groups.map((g) => g.tag)).toEqual(["Auth", "Complaints", "Other"]);
    expect(groups[1]?.endpoints.map((e) => e.method)).toEqual(["GET", "POST"]);
  });
});
