import { describe, expect, it, vi } from "vitest";
import { runSetup, runSignIn, type OwnerLoginDeps } from "@/app/(auth)/_lib/owner-login";
import { AUTH_MESSAGES } from "@/lib/auth/messages";
import type { VaultOwner } from "@/lib/auth/owner";

const INITIAL = "Initial-Pass-1";
const CHOSEN = `Vk1${"a".repeat(43)}`;
const LOGIN_KDF = JSON.stringify({ alg: "argon2id", v: 19, memoryKiB: 65536, iterations: 3, parallelism: 1, salt: "AAAAAAAAAAAAAAAAAAAAAA" });

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

function setup(owner: Partial<VaultOwner> = {}, overrides: Partial<OwnerLoginDeps> = {}) {
  const state: VaultOwner = { loginEmail: "owner@vault.invalid", userId: null, passwordSetAt: null, ...owner };
  let stored: string | null = state.passwordSetAt ? CHOSEN : null;
  const deps: OwnerLoginDeps = {
    owner: async () => ({ ...state }),
    rateLimit: vi.fn(async () => "ok" as const),
    initialPassword: vi.fn(() => INITIAL),
    signIn: vi.fn(async (_owner, password) => (password === stored ? ("ok" as const) : ("wrong" as const))),
    setPassword: vi.fn(async (_owner, password) => {
      stored = password;
      state.userId = "user";
      state.passwordSetAt = "2026-11-30T00:00:00Z";
      return "ok" as const;
    }),
    ...overrides,
  };
  return deps;
}

const error = (message: string) => ({ type: "state", state: { status: "error", message } });
const setupForm = (password = CHOSEN) => form({ initialPassword: INITIAL, password, loginKdf: LOGIN_KDF, next: "/notes" });

describe("before a password exists", () => {
  it("accepts the initial password for setup only, never for a session", async () => {
    const deps = setup();
    expect(await runSignIn(deps, form({ password: INITIAL }))).toEqual({ type: "state", state: { status: "setup" } });
    expect(deps.signIn).not.toHaveBeenCalled();
  });

  it("rejects anything else with the same message as a wrong password", async () => {
    expect(await runSignIn(setup(), form({ password: "nope" }))).toEqual(error(AUTH_MESSAGES.wrongPassword));
  });

  it("refuses to work without a configured initial password", async () => {
    const deps = setup({}, { initialPassword: () => null });
    expect(await runSignIn(deps, form({ password: "" }))).toMatchObject({ state: { fieldErrors: { password: "Enter your password." } } });
    expect(await runSignIn(deps, form({ password: "x" }))).toEqual(error(AUTH_MESSAGES.notConfigured));
    expect(await runSetup(deps, setupForm())).toEqual(error(AUTH_MESSAGES.notConfigured));
  });

  it("saves the chosen password and signs in with it", async () => {
    const deps = setup();
    expect(await runSetup(deps, setupForm())).toEqual({ type: "signed-in", next: "/notes" });
    expect(await runSignIn(deps, form({ password: CHOSEN }))).toMatchObject({ type: "signed-in" });
    expect(await runSignIn(deps, form({ password: INITIAL }))).toEqual(error(AUTH_MESSAGES.wrongPassword));
  });

  it("re-checks the initial password during setup", async () => {
    const deps = setup();
    const result = await runSetup(deps, form({ initialPassword: "guess", password: CHOSEN, loginKdf: LOGIN_KDF }));
    expect(result).toEqual(error(AUTH_MESSAGES.wrongPassword));
    expect(deps.setPassword).not.toHaveBeenCalled();
  });

  it("reports weak, concurrent and failed saves", async () => {
    expect(await runSetup(setup({}, { setPassword: async () => "weak" }), setupForm())).toMatchObject({
      state: { fieldErrors: { password: AUTH_MESSAGES.weakPassword } },
    });
    expect(await runSetup(setup({}, { setPassword: async () => "already_set" }), setupForm())).toEqual(error(AUTH_MESSAGES.alreadySet));
    expect(await runSetup(setup({}, { setPassword: async () => "unavailable" }), setupForm())).toEqual(error(AUTH_MESSAGES.unavailable));
  });

  it("asks to sign in again when the password was saved but the session could not start", async () => {
    expect(await runSetup(setup({}, { signIn: async () => "unavailable" }), setupForm())).toEqual({ type: "sign-in-again" });
  });
});

describe("after a password exists", () => {
  const owner = { userId: "user", passwordSetAt: "2026-11-01T00:00:00Z" };

  it("never consults the initial password again", async () => {
    const deps = setup(owner);
    expect(await runSignIn(deps, form({ password: INITIAL }))).toEqual(error(AUTH_MESSAGES.wrongPassword));
    expect(await runSetup(deps, setupForm(`Vk1${"b".repeat(43)}`))).toEqual(error(AUTH_MESSAGES.alreadySet));
    expect(deps.initialPassword).not.toHaveBeenCalled();
    expect(deps.setPassword).not.toHaveBeenCalled();
  });

  it("signs in with the stored password", async () => {
    expect(await runSignIn(setup(owner), form({ password: CHOSEN, next: "/cards" }))).toEqual({ type: "signed-in", next: "/cards" });
  });

  it("maps auth server limits and outages", async () => {
    expect(await runSignIn(setup(owner, { signIn: async () => "rate_limited" }), form({ password: "x" }))).toEqual(error(AUTH_MESSAGES.rateLimited));
    expect(await runSignIn(setup(owner, { signIn: async () => "unavailable" }), form({ password: "x" }))).toEqual(error(AUTH_MESSAGES.unavailable));
  });
});

describe("guards", () => {
  it.each([
    ["limited", AUTH_MESSAGES.rateLimited],
    ["unavailable", AUTH_MESSAGES.unavailable],
  ] as const)("stops before checking any password when the limiter says %s", async (outcome, message) => {
    const deps = setup({}, { rateLimit: async () => outcome });
    expect(await runSignIn(deps, form({ password: INITIAL }))).toEqual(error(message));
    expect(await runSetup(deps, setupForm())).toEqual(error(message));
    expect(deps.initialPassword).not.toHaveBeenCalled();
  });

  it("fails closed when the database is unreachable", async () => {
    const deps = setup({}, { owner: async () => { throw new Error("secret detail"); } });
    expect(await runSignIn(deps, form({ password: INITIAL }))).toEqual(error(AUTH_MESSAGES.unavailable));
  });
});

describe("remote recovery doorway", () => {
  const signedUp = { userId: "user", passwordSetAt: "2026-11-30T00:00:00Z" };

  it("opens recovery only after a wrong password matches the doorway", async () => {
    const openRecovery = vi.fn(async (_owner: VaultOwner, secret: string) => secret === "door");
    const deps = setup(signedUp, { openRecovery });
    expect(await runSignIn(deps, form({ password: "door" }))).toEqual({ type: "recover" });
    expect(await runSignIn(deps, form({ password: "nope" }))).toEqual(error(AUTH_MESSAGES.wrongPassword));
    expect(await runSignIn(deps, form({ password: CHOSEN }))).toMatchObject({ type: "signed-in" });
    expect(openRecovery).toHaveBeenCalledTimes(2);
  });

  it("treats a failing doorway check as a wrong password", async () => {
    const deps = setup(signedUp, { openRecovery: vi.fn(async () => Promise.reject(new Error("down"))) });
    expect(await runSignIn(deps, form({ password: "door" }))).toEqual(error(AUTH_MESSAGES.wrongPassword));
  });

  it("never checks the doorway when sign-in is rate limited", async () => {
    const openRecovery = vi.fn(async () => true);
    const deps = setup(signedUp, { openRecovery, rateLimit: vi.fn(async () => "limited" as const) });
    expect(await runSignIn(deps, form({ password: "door" }))).toEqual(error(AUTH_MESSAGES.rateLimited));
    expect(openRecovery).not.toHaveBeenCalled();
  });
});
