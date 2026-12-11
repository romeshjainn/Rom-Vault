import { describe, expect, it } from "vitest";
import { keyringAad } from "@/lib/crypto/aad";
import { toBase64Url } from "@/lib/crypto/encoding";
import { deriveRecoveryWrappingKey, generateRecoveryKey, generateVaultKey, wrapKey } from "@/lib/crypto/keys";
import { randomBytes } from "@/lib/crypto/random";
import {
  answerVerifier,
  deriveAnswerSecret,
  normalizeAnswer,
  rewrapUnderPassword,
  unwrapWithAnswers,
  unwrapWithRecoveryKey,
  vaultProof,
  wrapUnderAnswers,
} from "@/lib/recovery/remote-crypto";
import { deriveMasterKey } from "@/lib/crypto/kdf";
import { unwrapKey } from "@/lib/crypto/keys";
import { minimumKdfParams } from "../crypto/fixtures";

const USER = "user-1";
const SHARE = toBase64Url(randomBytes(32));
const ANSWERS = ["Bubu Ji", "1234 5678 9012", "14-02-2000"];

describe("answers", () => {
  it("ignores case, spaces and punctuation", () => {
    expect(normalizeAnswer("  Bubu   JI ")).toBe("bubuji");
    expect(normalizeAnswer("1234 5678-9012")).toBe("123456789012");
  });

  it("requires every answer", async () => {
    await expect(deriveAnswerSecret(["a", "", "c"], minimumKdfParams())).rejects.toThrow();
  });

  it("gives the same verifier for the same answers and a different one otherwise", async () => {
    const kdf = minimumKdfParams();
    const a = await answerVerifier(await deriveAnswerSecret(ANSWERS, kdf));
    const b = await answerVerifier(await deriveAnswerSecret(["bubu ji", "123456789012", "14022000"], kdf));
    const c = await answerVerifier(await deriveAnswerSecret(["bubu", "123456789012", "14022000"], kdf));
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });

  it("unwraps the vault key only with the right answers and server share", async () => {
    const kdf = minimumKdfParams();
    const vaultKey = await generateVaultKey();
    const secret = await deriveAnswerSecret(ANSWERS, kdf);
    const wrapped = await wrapUnderAnswers(vaultKey, secret, SHARE, USER);
    const opened = await unwrapWithAnswers(wrapped, await deriveAnswerSecret(ANSWERS, kdf), SHARE, USER);
    expect(await vaultProof(opened)).toBe(await vaultProof(vaultKey));
    await expect(unwrapWithAnswers(wrapped, secret, toBase64Url(randomBytes(32)), USER)).rejects.toThrow();
    await expect(unwrapWithAnswers(wrapped, await deriveAnswerSecret(["x", "y", "z"], kdf), SHARE, USER)).rejects.toThrow();
  });
});

describe("recovery key and new password", () => {
  it("opens the vault with the recovery key and rewraps it under a new password", async () => {
    const vaultKey = await generateVaultKey();
    const recovery = generateRecoveryKey();
    const wrapped = await wrapKey(vaultKey, await deriveRecoveryWrappingKey(recovery.bytes), keyringAad(USER, "recovery"));
    const opened = await unwrapWithRecoveryKey(wrapped, recovery.display, USER);
    expect(await vaultProof(opened)).toBe(await vaultProof(vaultKey));

    const kdf = minimumKdfParams();
    const rewrapped = await rewrapUnderPassword(opened, "a brand new password", kdf, USER);
    const reopened = await unwrapKey(rewrapped, await deriveMasterKey("a brand new password", kdf), keyringAad(USER, "master"), { extractable: true });
    expect(await vaultProof(reopened)).toBe(await vaultProof(vaultKey));
  });
});
