import { describe, expect, it } from "vitest";
import { InMemoryAuthRepository } from "./auth.repository.js";
import { generateTotpSecret, totpCode, verifyTotp } from "./auth.security.js";
import { AuthService } from "./auth.service.js";

const CONFIG = {
  jwtSecret: "mfa-test-secret-at-least-32-characters",
  accessExpiresIn: "15m",
  refreshExpiresInDays: 30,
};
const STUDENT = { fullName: "Stu Dent", email: "stu@example.com", password: "Str0ng!Pass99" };

async function setup() {
  const repository = new InMemoryAuthRepository();
  const service = new AuthService(repository, CONFIG);
  const registered = await service.register(STUDENT);
  return { service, repository, registered };
}

describe("TOTP primitives", () => {
  it("generates verifiable codes within the skew window and rejects others", () => {
    const secret = generateTotpSecret();
    expect(secret).toMatch(/^[A-Z2-7]+$/);
    const now = Date.now();
    expect(verifyTotp(secret, totpCode(secret, now), now)).toBe(true);
    expect(verifyTotp(secret, totpCode(secret, now - 30_000), now)).toBe(true);
    expect(verifyTotp(secret, "000000", now)).toBe(totpCode(secret, now) === "000000");
    expect(verifyTotp(secret, "12345", now)).toBe(false);
  });
});

describe("MFA lifecycle", () => {
  it("enables MFA, challenges login, and completes with a valid code", async () => {
    const { service, registered } = await setup();
    const setupResult = await service.setupMfa(registered.user.id);
    expect(setupResult.otpauthUrl).toContain("otpauth://totp/");
    expect(setupResult.secret).toBeTruthy();

    await service.enableMfa(registered.user.id, totpCode(setupResult.secret));

    const challenged = await service.login({ email: STUDENT.email, password: STUDENT.password });
    if (!("requiresSecondFactor" in challenged)) throw new Error("expected MFA challenge");
    expect(challenged.requiresSecondFactor).toBe(true);
    expect(challenged.mfaToken).toBeTruthy();

    await expect(service.loginWithMfa(challenged.mfaToken, "000000")).rejects.toMatchObject({
      statusCode: 401,
    });

    const session = await service.loginWithMfa(challenged.mfaToken, totpCode(setupResult.secret));
    expect(session.tokens.accessToken).toBeTruthy();
  });

  it("disables MFA with password + code", async () => {
    const { service, registered } = await setup();
    const { secret } = await service.setupMfa(registered.user.id);
    await service.enableMfa(registered.user.id, totpCode(secret));

    await expect(
      service.disableMfa(registered.user.id, { password: "Wr0ng!Pass99", code: totpCode(secret) }),
    ).rejects.toMatchObject({ statusCode: 401 });

    await service.disableMfa(registered.user.id, {
      password: STUDENT.password,
      code: totpCode(secret),
    });
    const plain = await service.login({ email: STUDENT.email, password: STUDENT.password });
    if (!("tokens" in plain)) throw new Error("expected plain token session after disabling MFA");
    expect(plain.tokens.accessToken).toBeTruthy();
  });
});

describe("changePassword", () => {
  it("rotates the password and revokes existing sessions", async () => {
    const { service, registered } = await setup();
    await expect(
      service.changePassword(registered.user.id, {
        currentPassword: "Wr0ng!Pass99",
        newPassword: "N3w!Passw0rd99",
      }),
    ).rejects.toMatchObject({ statusCode: 401 });

    await service.changePassword(registered.user.id, {
      currentPassword: STUDENT.password,
      newPassword: "N3w!Passw0rd99",
    });

    // Old refresh token no longer works; old password rejected; new password works.
    await expect(service.refresh(registered.tokens.refreshToken)).rejects.toMatchObject({
      statusCode: 401,
    });
    await expect(
      service.login({ email: STUDENT.email, password: STUDENT.password }),
    ).rejects.toMatchObject({ statusCode: 401 });
    const relogin = await service.login({ email: STUDENT.email, password: "N3w!Passw0rd99" });
    if (!("tokens" in relogin)) throw new Error("expected token session");
    expect(relogin.tokens.accessToken).toBeTruthy();
  });
});
