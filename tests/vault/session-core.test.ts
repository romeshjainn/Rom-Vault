import { describe, expect, it, vi } from "vitest";
import { createAttemptLimiter } from "@/lib/vault/backoff";
import type { DeviceKey, DeviceKeyStore } from "@/lib/vault/device-key-store";
import { isVaultSessionError, VaultSessionError } from "@/lib/vault/errors";
import {
  NEW_PASSWORD,
  PASSWORD,
  USER_ID,
  createMemoryCache,
  createMemoryRepo,
  decryptProbe,
  encryptProbe,
  makeCore,
  MemoryStorage,
  type MemoryRepo,
} from "./fixtures";

async function codeOf(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    if (isVaultSessionError(error)) return error.code;
    throw error;
  }
  return "resolved";
}

async function setUpVault() {
  const ctx = makeCore();
  await ctx.core.load();
  const { recoveryKey } = await ctx.core.setup(PASSWORD);
  return { ...ctx, recoveryKey };
}

async function freshCoreOn(repo: ReturnType<typeof createMemoryRepo>, storage = new MemoryStorage()) {
  const ctx = makeCore({ repo, storage });
  await ctx.core.load();
  return ctx.core;
}

describe("vault session core", () => {
  it("starts loading and reports needs-setup for a new account", async () => {
    const { core } = makeCore();
    expect(core.getState().status).toBe("loading");
    await core.load();
    expect(core.getState()).toMatchObject({ status: "needs-setup", userId: USER_ID, loadError: null });
    expect(() => core.getVaultKey()).toThrow(VaultSessionError);
  });

  it("sets up a vault, stores only ciphertext and unlocks with a non-extractable key", async () => {
    const { core, repo, recoveryKey } = await setUpVault();
    expect(core.getState().status).toBe("unlocked");
    expect(recoveryKey).toMatch(/^([0-9A-Z]{4}-){13}[0-9A-Z]{4}$/);
    const stored = JSON.stringify(repo.record);
    expect(stored).not.toContain(PASSWORD);
    expect(stored).not.toContain(recoveryKey);
    expect(repo.record?.wrappedKeyRecovery).not.toBeNull();
    expect(repo.record?.kdf.salt).toBeTruthy();
    const key = core.getVaultKey();
    expect(key.extractable).toBe(false);
    expect(key.usages).toEqual(expect.arrayContaining(["encrypt", "decrypt"]));
    expect(core.getState().hasRecoveryKey).toBe(true);
  });

  it("rejects weak master passwords before touching the server", async () => {
    const { core, repo } = makeCore();
    await core.load();
    expect(await codeOf(core.setup("short"))).toBe("weak_password");
    expect(await codeOf(core.setup("alllowercaseabc"))).toBe("weak_password");
    expect(repo.calls.create).toBe(0);
  });

  it("refuses a second setup and reloads when another device already created the keyring", async () => {
    const { repo } = await setUpVault();
    const other = makeCore({ repo: createMemoryRepo() });
    await other.core.load();
    other.repo.record = repo.record;
    expect(await codeOf(other.core.setup(PASSWORD))).toBe("already_setup");
    expect(other.core.getState().status).toBe("locked");
  });

  it("unlocks a fresh session with the correct password and decrypts data from the previous session", async () => {
    const { core, repo } = await setUpVault();
    const probe = await encryptProbe(core.getVaultKey());
    const next = await freshCoreOn(repo);
    expect(next.getState().status).toBe("locked");
    await next.unlock(PASSWORD);
    expect(next.getState().status).toBe("unlocked");
    expect(await decryptProbe(next.getVaultKey(), probe)).toBe("probe");
  });

  it("rejects a wrong password, stays locked and starts the backoff", async () => {
    const { repo } = await setUpVault();
    let now = 1_000_000;
    const storage = new MemoryStorage();
    const ctx = makeCore({ repo, storage, now: () => now });
    await ctx.core.load();
    const error = await ctx.core.unlock("Wrong-Password-99!").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(VaultSessionError);
    expect((error as VaultSessionError).code).toBe("wrong_password");
    expect((error as VaultSessionError).retryAfterMs).toBe(1000);
    expect(ctx.core.getState()).toMatchObject({ status: "locked", unlockRetryAt: now + 1000 });
    expect(() => ctx.core.getVaultKey()).toThrow(VaultSessionError);

    expect(await codeOf(ctx.core.unlock(PASSWORD))).toBe("rate_limited");
    now += 1000;
    expect(await codeOf(ctx.core.unlock("Wrong-Password-99!"))).toBe("wrong_password");
    expect(ctx.core.getState().unlockRetryAt).toBe(now + 2000);
    now += 2000;
    await ctx.core.unlock(PASSWORD);
    expect(ctx.core.getState()).toMatchObject({ status: "unlocked", unlockRetryAt: null });
    expect(storage.size).toBe(0);
  });

  it("keeps the backoff across reloads via device storage", async () => {
    const { repo } = await setUpVault();
    let now = 5_000_000;
    const storage = new MemoryStorage();
    const first = makeCore({ repo, storage, now: () => now });
    await first.core.load();
    await codeOf(first.core.unlock("Wrong-Password-99!"));
    await codeOf((now += 1000, first.core.unlock("Wrong-Password-99!")));
    const second = makeCore({ repo, storage, now: () => now });
    await second.core.load();
    expect(second.core.getState().unlockRetryAt).toBe(now + 2000);
    expect(await codeOf(second.core.unlock(PASSWORD))).toBe("rate_limited");
  });

  it("locks: clears the key, notifies subscribers and onLock listeners", async () => {
    const { core } = await setUpVault();
    const onState = vi.fn();
    const onLock = vi.fn();
    core.subscribe(onState);
    core.onLock(onLock);
    core.lock("idle");
    expect(core.getState().status).toBe("locked");
    expect(() => core.getVaultKey()).toThrow(VaultSessionError);
    await expect(core.deriveSubkey("x", { name: "HMAC", hash: "SHA-256", length: 256 }, ["sign"])).rejects.toThrow(
      VaultSessionError,
    );
    expect(onState).toHaveBeenCalled();
    expect(onLock).toHaveBeenCalledWith("idle");
    core.lock();
    expect(onLock).toHaveBeenCalledTimes(1);
  });

  it("discards an unlock that finishes after the session was locked", async () => {
    const { repo } = await setUpVault();
    const core = await freshCoreOn(repo);
    const pending = core.unlock(PASSWORD);
    core.lock("remote");
    await pending;
    expect(core.getState().status).toBe("locked");
    expect(() => core.getVaultKey()).toThrow(VaultSessionError);
  });

  it("dispose wipes the key and notifies onLock", async () => {
    const { core } = await setUpVault();
    const onLock = vi.fn();
    core.onLock(onLock);
    core.dispose();
    expect(onLock).toHaveBeenCalledWith("disposed");
    expect(() => core.getVaultKey()).toThrow(VaultSessionError);
  });

  it("validates master password changes", async () => {
    const { core, repo } = await setUpVault();
    const before = structuredClone(repo.record);
    expect(await codeOf(core.changeMasterPassword(PASSWORD, PASSWORD))).toBe("same_password");
    expect(await codeOf(core.changeMasterPassword(PASSWORD, "weak"))).toBe("weak_password");
    expect(await codeOf(core.changeMasterPassword("Wrong-Password-99!", NEW_PASSWORD))).toBe("wrong_password");
    expect(core.getState().status).toBe("unlocked");
    expect(repo.record).toEqual(before);
  });

  it("re-wraps the vault key on password change with a new salt", async () => {
    const { core, repo } = await setUpVault();
    const probe = await encryptProbe(core.getVaultKey());
    const before = structuredClone(repo.record!);
    await core.changeMasterPassword(PASSWORD, NEW_PASSWORD);
    expect(core.getState()).toMatchObject({ status: "locked", lockNotice: "password_changed" });
    expect(repo.record!.kdf.salt).not.toBe(before.kdf.salt);
    expect(repo.record!.wrappedKey).not.toEqual(before.wrappedKey);
    expect(repo.record!.wrappedKeyRecovery).toEqual(before.wrappedKeyRecovery);

    const next = await freshCoreOn(repo);
    expect(await codeOf(next.unlock(PASSWORD))).toBe("wrong_password");
    const other = await freshCoreOn(repo);
    await other.unlock(NEW_PASSWORD);
    expect(await decryptProbe(other.getVaultKey(), probe)).toBe("probe");
  });

  it("requires an unlocked session to change the password", async () => {
    const { core } = await setUpVault();
    core.lock();
    expect(await codeOf(core.changeMasterPassword(PASSWORD, NEW_PASSWORD))).toBe("locked");
    expect(await codeOf(core.regenerateRecoveryKey(PASSWORD))).toBe("locked");
  });

  it("detects concurrent keyring changes instead of overwriting them", async () => {
    const { core, repo } = await setUpVault();
    const otherDevice = await freshCoreOn(repo);
    await otherDevice.unlock(PASSWORD);
    await otherDevice.changeMasterPassword(PASSWORD, NEW_PASSWORD);
    const winner = structuredClone(repo.record);
    expect(await codeOf(core.changeMasterPassword(PASSWORD, "Third-Password-55#"))).toBe("conflict");
    expect(repo.record).toEqual(winner);
  });

  it("recovers with the recovery key, sets a new password and rotates the recovery key", async () => {
    const { core, repo, recoveryKey } = await setUpVault();
    const probe = await encryptProbe(core.getVaultKey());
    const locked = await freshCoreOn(repo);
    const lenient = recoveryKey.toLowerCase().replace(/-/g, " ");
    const result = await locked.unlockWithRecovery(lenient, NEW_PASSWORD);
    expect(locked.getState().status).toBe("unlocked");
    expect(result.recoveryKey).not.toBe(recoveryKey);
    expect(await decryptProbe(locked.getVaultKey(), probe)).toBe("probe");

    const oldKeyCore = await freshCoreOn(repo);
    expect(await codeOf(oldKeyCore.unlockWithRecovery(recoveryKey, "Fourth-Password-88$"))).toBe("wrong_recovery_key");
    expect(await codeOf(oldKeyCore.unlock(PASSWORD))).toBe("rate_limited");

    const viaNewPassword = await freshCoreOn(repo);
    await viaNewPassword.unlock(NEW_PASSWORD);
    expect(viaNewPassword.getState().status).toBe("unlocked");

    const viaNewRecovery = await freshCoreOn(repo);
    await viaNewRecovery.unlockWithRecovery(result.recoveryKey, "Fifth-Password-11%");
    expect(viaNewRecovery.getState().status).toBe("unlocked");
  });

  it("rejects malformed recovery keys without counting an attempt", async () => {
    const { repo, recoveryKey } = await setUpVault();
    const storage = new MemoryStorage();
    const core = await freshCoreOn(repo, storage);
    const typo = (recoveryKey[0] === "A" ? "B" : "A") + recoveryKey.slice(1);
    expect(await codeOf(core.unlockWithRecovery(typo, NEW_PASSWORD))).toBe("invalid_recovery_key");
    expect(await codeOf(core.unlockWithRecovery("not-a-key", NEW_PASSWORD))).toBe("invalid_recovery_key");
    expect(await codeOf(core.unlockWithRecovery(recoveryKey, "weak"))).toBe("weak_password");
    expect(storage.size).toBe(0);
    expect(core.getState().status).toBe("locked");
  });

  it("reports no_recovery when the keyring has no recovery wrap", async () => {
    const { repo, recoveryKey } = await setUpVault();
    repo.record = { ...repo.record!, wrappedKeyRecovery: null };
    const core = await freshCoreOn(repo);
    expect(core.getState().hasRecoveryKey).toBe(false);
    expect(await codeOf(core.unlockWithRecovery(recoveryKey, NEW_PASSWORD))).toBe("no_recovery");
  });

  it("regenerates the recovery key and invalidates the old one", async () => {
    const { core, repo, recoveryKey } = await setUpVault();
    expect(await codeOf(core.regenerateRecoveryKey("Wrong-Password-99!"))).toBe("wrong_password");
    const fresh = makeCore({ repo });
    await fresh.core.load();
    await fresh.core.unlock(PASSWORD);
    const before = structuredClone(repo.record!);
    const { recoveryKey: next } = await fresh.core.regenerateRecoveryKey(PASSWORD);
    expect(next).not.toBe(recoveryKey);
    expect(repo.record!.wrappedKey).toEqual(before.wrappedKey);
    expect(repo.record!.kdf).toEqual(before.kdf);

    const old = await freshCoreOn(repo);
    expect(await codeOf(old.unlockWithRecovery(recoveryKey, NEW_PASSWORD))).toBe("wrong_recovery_key");
    const ok = await freshCoreOn(repo);
    await ok.unlockWithRecovery(next, NEW_PASSWORD);
    expect(ok.getState().status).toBe("unlocked");
  });

  it("binds the keyring to the user id (AAD)", async () => {
    const { repo } = await setUpVault();
    const ctx = makeCore({ repo, userId: "11111111-2222-4333-8444-555555555555" });
    await ctx.core.load();
    expect(await codeOf(ctx.core.unlock(PASSWORD))).toBe("wrong_password");
  });

  it("refuses a keyring with weakened KDF parameters", async () => {
    const { repo } = await setUpVault();
    repo.record = { ...repo.record!, kdf: { ...repo.record!.kdf, memoryKiB: 1024 } };
    const ctx = makeCore({ repo, limiter: createAttemptLimiter() });
    await ctx.core.load();
    expect(ctx.core.getState()).toMatchObject({ status: "locked" });
    expect(await codeOf(ctx.core.unlock(PASSWORD))).toBe("corrupt_keyring");
  });

  it("derives stable, non-extractable subkeys from the vault key", async () => {
    const { core, repo } = await setUpVault();
    const alg = { name: "HMAC", hash: "SHA-256", length: 256 } as const;
    const a = await core.deriveSubkey("vault-backup-mac-v1", alg, ["sign", "verify"]);
    expect(a.extractable).toBe(false);
    const data = new TextEncoder().encode("body");
    const mac = await crypto.subtle.sign("HMAC", a, data);
    const other = await freshCoreOn(repo);
    await other.unlock(PASSWORD);
    const b = await other.deriveSubkey("vault-backup-mac-v1", alg, ["sign", "verify"]);
    expect(await crypto.subtle.verify("HMAC", b, mac, data)).toBe(true);
    const c = await other.deriveSubkey("another-purpose", alg, ["sign", "verify"]);
    expect(await crypto.subtle.verify("HMAC", c, mac, data)).toBe(false);
  });
});

describe("vault session core — offline keyring cache", () => {
  it("caches the keyring only when offline mode is enabled", async () => {
    const { repo } = await setUpVault();
    const cache = createMemoryCache();
    let enabled = false;
    const ctx = makeCore({ repo, cache, isOfflineEnabled: () => enabled });
    await ctx.core.load();
    expect(cache.map.size).toBe(0);
    enabled = true;
    await ctx.core.load();
    expect(cache.map.get(USER_ID)).toEqual(repo.record);
    enabled = false;
    await ctx.core.load();
    expect(cache.map.size).toBe(0);
  });

  it("unlocks offline from the cached keyring", async () => {
    const { repo } = await setUpVault();
    const cache = createMemoryCache();
    await cache.put(USER_ID, repo.record!);
    repo.offline = true;
    const ctx = makeCore({ repo, cache, isOfflineEnabled: () => true, isOffline: () => true });
    await ctx.core.load();
    expect(ctx.core.getState()).toMatchObject({ status: "locked", keyringSource: "cache" });
    await ctx.core.unlock(PASSWORD);
    expect(ctx.core.getState().status).toBe("unlocked");
    expect(await codeOf(ctx.core.changeMasterPassword(PASSWORD, NEW_PASSWORD))).toBe("offline");
  });

  it("opens from the cached keyring without asking the server while offline mode is on", async () => {
    const { repo } = await setUpVault();
    const cache = createMemoryCache();
    await cache.put(USER_ID, repo.record!);
    const loadsBefore = repo.calls.load;
    const ctx = makeCore({ repo, cache, isOfflineEnabled: () => true, isOffline: () => false });
    await ctx.core.load();
    expect(ctx.core.getState()).toMatchObject({ status: "locked", keyringSource: "cache" });
    await ctx.core.unlock(PASSWORD);
    expect(ctx.core.getState().status).toBe("unlocked");
    expect(repo.calls.load).toBe(loadsBefore);
    expect(await ctx.core.verifyKeyring()).toBe("current");
    expect(repo.calls.load).toBe(loadsBefore + 1);
  });

  it("ignores the cache when offline mode is disabled and reports the error", async () => {
    const { repo } = await setUpVault();
    const cache = createMemoryCache();
    await cache.put(USER_ID, repo.record!);
    repo.offline = true;
    const ctx = makeCore({ repo, cache, isOfflineEnabled: () => false, isOffline: () => true });
    await ctx.core.load();
    expect(ctx.core.getState()).toMatchObject({ status: "loading", loadError: "offline" });
    repo.offline = false;
    await ctx.core.load();
    expect(ctx.core.getState()).toMatchObject({ status: "locked", loadError: null, keyringSource: "server" });
  });

  it("reports network errors distinctly from offline", async () => {
    const repo = createMemoryRepo();
    repo.offline = true;
    const ctx = makeCore({ repo, isOffline: () => false });
    await ctx.core.load();
    expect(ctx.core.getState()).toMatchObject({ status: "loading", loadError: "network" });
  });

  it("refuses setup while offline", async () => {
    const ctx = makeCore({ isOffline: () => true });
    await ctx.core.load();
    expect(await codeOf(ctx.core.setup(PASSWORD))).toBe("offline");
  });
});


function createMemoryDeviceKeys(): DeviceKeyStore & { map: Map<string, DeviceKey> } {
  const map = new Map<string, DeviceKey>();
  return {
    map,
    async get(userId) {
      return map.get(userId) ?? null;
    },
    async put(userId, deviceKey) {
      map.set(userId, deviceKey);
    },
    async delete(userId) {
      map.delete(userId);
    },
  };
}

function holdLoads(repo: MemoryRepo) {
  const load = repo.load.bind(repo);
  const waiting: (() => void)[] = [];
  repo.load = (userId) => new Promise<void>((resolve) => waiting.push(resolve)).then(() => load(userId));
  return {
    release() {
      for (const resolve of waiting.splice(0)) resolve();
    },
  };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("vault session core — quick unlock", () => {
  async function trustedDevice() {
    const { repo } = await setUpVault();
    const deviceKeys = createMemoryDeviceKeys();
    const first = makeCore({ repo, deviceKeys, isStayUnlocked: () => true });
    await first.core.load();
    await first.core.unlock(PASSWORD);
    await settle();
    expect(deviceKeys.map.size).toBe(1);
    const probe = await encryptProbe(first.core.getVaultKey());
    first.core.dispose();
    return { repo, deviceKeys, probe };
  }

  it("reopens from the saved device key without waiting for the server", async () => {
    const { repo, deviceKeys, probe } = await trustedDevice();
    const held = holdLoads(repo);
    const ctx = makeCore({ repo, deviceKeys, isStayUnlocked: () => true });
    await ctx.core.load();
    expect(ctx.core.getState()).toMatchObject({ status: "unlocked", keyringSource: "cache" });
    expect(await decryptProbe(ctx.core.getVaultKey(), probe)).toBe("probe");
    held.release();
    await settle();
    expect(ctx.core.getState()).toMatchObject({ status: "unlocked", keyringSource: "server" });
  });

  it("stays unlocked after a restart when the recovery key was replaced on this device", async () => {
    const { repo, deviceKeys } = await trustedDevice();
    const device = makeCore({ repo, deviceKeys, isStayUnlocked: () => true });
    await device.core.load();
    await settle();
    await device.core.regenerateRecoveryKey(PASSWORD);
    device.core.dispose();
    const restarted = makeCore({ repo, deviceKeys, isStayUnlocked: () => true });
    await restarted.core.load();
    await settle();
    expect(restarted.core.getState()).toMatchObject({ status: "unlocked", keyringSource: "server" });

    const off = makeCore({ repo, deviceKeys: createMemoryDeviceKeys(), isStayUnlocked: () => false });
    await off.core.load();
    expect(off.core.getState().status).toBe("locked");
  });

  it("locks a reopened vault when the server shows the password changed elsewhere", async () => {
    const { repo, deviceKeys } = await trustedDevice();
    const other = await freshCoreOn(repo);
    await other.unlock(PASSWORD);
    await other.changeMasterPassword(PASSWORD, NEW_PASSWORD);
    const held = holdLoads(repo);
    const ctx = makeCore({ repo, deviceKeys, isStayUnlocked: () => true });
    await ctx.core.load();
    expect(ctx.core.getState().status).toBe("unlocked");
    held.release();
    await settle();
    expect(ctx.core.getState()).toMatchObject({ status: "locked", lockNotice: "password_changed_elsewhere" });
    expect(() => ctx.core.getVaultKey()).toThrow(VaultSessionError);
    expect(deviceKeys.map.size).toBe(0);
  });

  it("wipes a reopened vault when the server session has ended", async () => {
    const { repo, deviceKeys } = await trustedDevice();
    const held = holdLoads(repo);
    const ctx = makeCore({ repo, deviceKeys, isStayUnlocked: () => true });
    await ctx.core.load();
    repo.record = null;
    repo.sessionActive = false;
    held.release();
    await settle();
    expect(ctx.core.getState()).toMatchObject({ status: "loading", loadError: "signed_out" });
    expect(deviceKeys.map.size).toBe(0);
  });

  it("does not restore when stay unlocked is off", async () => {
    const { repo, deviceKeys } = await trustedDevice();
    const ctx = makeCore({ repo, deviceKeys, isStayUnlocked: () => false });
    await ctx.core.load();
    expect(ctx.core.getState().status).toBe("locked");
  });

  it("rejects the old password on a session still holding the old keyring", async () => {
    const { repo } = await setUpVault();
    const stale = await freshCoreOn(repo);
    const other = await freshCoreOn(repo);
    await other.unlock(PASSWORD);
    await other.changeMasterPassword(PASSWORD, NEW_PASSWORD);
    expect(await codeOf(stale.unlock(PASSWORD))).toBe("wrong_password");
  });

  it("unlocks with the new password on a session still holding the old keyring", async () => {
    const { repo } = await setUpVault();
    const stale = await freshCoreOn(repo);
    const other = await freshCoreOn(repo);
    await other.unlock(PASSWORD);
    await other.changeMasterPassword(PASSWORD, NEW_PASSWORD);
    await stale.unlock(NEW_PASSWORD);
    expect(stale.getState().status).toBe("unlocked");
  });
});
