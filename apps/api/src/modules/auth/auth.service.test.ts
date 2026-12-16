import { describe, expect, it } from "vitest";
import { AppError } from "../../common/errors.js";
import { InMemoryAuthRepository } from "./auth.repository.js";
import { AuthService } from "./auth.service.js";

const CONFIG = {
  jwtSecret: "test-secret-at-least-32-characters-long",
  accessExpiresIn: "15m",
  refreshExpiresInDays: 30,
};

const STUDENT = {
  fullName: "Asha Rao",
  email: "asha@example.com",
  password: "Str0ng!Pass99",
};

function buildService(): { service: AuthService; repository: InMemoryAuthRepository } {
  const repository = new InMemoryAuthRepository();
  return { service: new AuthService(repository, CONFIG), repository };
}

describe("AuthService.register", () => {
  it("creates a STUDENT account with a hashed password and a session", async () => {
    const { service, repository } = buildService();
    const result = await service.register(STUDENT);

    expect(result.user.role).toBe("STUDENT");
    expect(result.user.email).toBe("asha@example.com");
    expect(result.tokens.tokenType).toBe("Bearer");
    expect(result.tokens.expiresIn).toBe(900);
    expect(result.tokens.accessToken).toContain(".");
    expect(result.tokens.refreshToken.length).toBeGreaterThan(20);

    const stored = await repository.findUserByEmail("asha@example.com");
    expect(stored?.passwordHash).not.toContain("Str0ng!Pass99");
    expect(stored?.passwordHash.startsWith("scrypt$")).toBe(true);
  });

  it("rejects privileged self-registration and duplicate emails", async () => {
    const { service } = buildService();
    await expect(service.register({ ...STUDENT, role: "ADMIN" })).rejects.toMatchObject({
      statusCode: 403,
    });

    await service.register(STUDENT);
    await expect(service.register(STUDENT)).rejects.toMatchObject({
      statusCode: 409,
      code: "CONFLICT",
    });
  });
});

describe("AuthService.login", () => {
  it("issues a fresh session for correct credentials", async () => {
    const { service } = buildService();
    await service.register(STUDENT);
    const result = await service.login({
      email: STUDENT.email,
      password: STUDENT.password,
    });
    expect(result.user.email).toBe(STUDENT.email);
    if (!("tokens" in result)) throw new Error("expected a token session");
    expect(result.tokens.refreshToken).toBeTruthy();
  });

  it("fails generically for unknown email and wrong password alike", async () => {
    const { service } = buildService();
    await service.register(STUDENT);

    const wrongPassword = await service
      .login({ email: STUDENT.email, password: "Wr0ng!Pass99" })
      .catch((error: unknown) => error);
    const unknownEmail = await service
      .login({ email: "ghost@example.com", password: STUDENT.password })
      .catch((error: unknown) => error);

    expect(wrongPassword).toBeInstanceOf(AppError);
    expect(unknownEmail).toBeInstanceOf(AppError);
    expect((wrongPassword as AppError).message).toBe((unknownEmail as AppError).message);
    expect((wrongPassword as AppError).statusCode).toBe(401);
  });
});

describe("AuthService.refresh rotation", () => {
  it("rotates the refresh token on every use", async () => {
    const { service } = buildService();
    const registered = await service.register(STUDENT);
    const first = await service.refresh(registered.tokens.refreshToken);
    const second = await service.refresh(first.tokens.refreshToken);

    expect(first.tokens.refreshToken).not.toBe(registered.tokens.refreshToken);
    expect(second.tokens.refreshToken).not.toBe(first.tokens.refreshToken);
    expect(second.user.id).toBe(registered.user.id);
  });

  it("treats reuse of a rotated token as theft and revokes all sessions", async () => {
    const { service } = buildService();
    const registered = await service.register(STUDENT);
    const rotated = await service.refresh(registered.tokens.refreshToken);

    // Replaying the pre-rotation token must fail...
    await expect(service.refresh(registered.tokens.refreshToken)).rejects.toMatchObject({
      statusCode: 401,
    });
    // ...and the legitimately rotated token is now revoked too.
    await expect(service.refresh(rotated.tokens.refreshToken)).rejects.toMatchObject({
      statusCode: 401,
    });
  });

  it("rejects unknown and expired refresh tokens", async () => {
    const { service } = buildService();
    await expect(service.refresh("not-a-real-token")).rejects.toMatchObject({
      statusCode: 401,
    });

    // A zero-day refresh lifetime makes every issued token already expired.
    const expiringService = new AuthService(new InMemoryAuthRepository(), {
      ...CONFIG,
      refreshExpiresInDays: 0,
    });
    const registered = await expiringService.register(STUDENT);
    await expect(expiringService.refresh(registered.tokens.refreshToken)).rejects.toMatchObject({
      statusCode: 401,
    });
  });
});

describe("AuthService.logout", () => {
  it("revokes only the presented refresh token", async () => {
    const { service } = buildService();
    const registered = await service.register(STUDENT);
    const secondSession = await service.login({
      email: STUDENT.email,
      password: STUDENT.password,
    });

    await service.logout(registered.user.id, registered.tokens.refreshToken);
    await expect(service.refresh(registered.tokens.refreshToken)).rejects.toMatchObject({
      statusCode: 401,
    });
    // The other session survives a single-token logout.
    if (!("tokens" in secondSession)) throw new Error("expected a token session");
    const stillValid = await service.refresh(secondSession.tokens.refreshToken);
    expect(stillValid.user.id).toBe(registered.user.id);
  });

  it("revokes every session when no token is presented", async () => {
    const { service } = buildService();
    const registered = await service.register(STUDENT);
    await service.logout(registered.user.id);
    await expect(service.refresh(registered.tokens.refreshToken)).rejects.toMatchObject({
      statusCode: 401,
    });
  });

  it("ignores a refresh token belonging to another user", async () => {
    const { service } = buildService();
    const first = await service.register(STUDENT);
    const second = await service.register({
      ...STUDENT,
      email: "other@example.com",
    });
    await service.logout(first.user.id, second.tokens.refreshToken);
    const stillValid = await service.refresh(second.tokens.refreshToken);
    expect(stillValid.user.id).toBe(second.user.id);
  });
});
