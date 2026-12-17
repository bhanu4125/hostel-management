import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PwaRegister } from "./PwaRegister";

describe("PwaRegister", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("does not register the service worker outside production", () => {
    const register = vi.fn(async () => ({}));
    Object.defineProperty(window.navigator, "serviceWorker", {
      value: { register },
      configurable: true,
    });
    render(<PwaRegister />);
    expect(register).not.toHaveBeenCalled();
  });

  it("registers /sw.js in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    const register = vi.fn(async () => ({}));
    Object.defineProperty(window.navigator, "serviceWorker", {
      value: { register },
      configurable: true,
    });
    render(<PwaRegister />);
    expect(register).toHaveBeenCalledWith("/sw.js");
  });
});
