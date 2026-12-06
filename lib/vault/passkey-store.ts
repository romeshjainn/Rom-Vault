import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import { fromBase64Url, toBase64Url, utf8Encode } from "@/lib/crypto/encoding";
import { BiometricError, type BiometricStore } from "./biometric-store";
import { parseKeyringRecord } from "./keyring";

const DB_NAME = "vault-passkey";
const STORE = "passkeys";
const TIMEOUT_MS = 60_000;
const HKDF_INFO = utf8Encode("vault:passkey-unlock:v1");

type StoredPasskey = {
  credentialId: string;
  salt: string;
  iv: string;
  ciphertext: string;
  meta: string;
};

interface PasskeySchema extends DBSchema {
  passkeys: { key: string; value: StoredPasskey };
}

let dbPromise: Promise<IDBPDatabase<PasskeySchema>> | null = null;

function db() {
  if (!dbPromise) {
    dbPromise = openDB<PasskeySchema>(DB_NAME, 1, {
      upgrade(database) {
        if (!database.objectStoreNames.contains(STORE)) database.createObjectStore(STORE);
      },
    });
    dbPromise.catch(() => {
      dbPromise = null;
    });
  }
  return dbPromise;
}

type PrfResults = { prf?: { enabled?: boolean; results?: { first?: ArrayBuffer } } };

function toError(error: unknown): BiometricError {
  if (error instanceof BiometricError) return error;
  const name = (error as { name?: string } | null)?.name;
  if (name === "NotAllowedError" || name === "AbortError") return new BiometricError("cancelled");
  if (name === "NotSupportedError" || name === "SecurityError") return new BiometricError("unavailable");
  return new BiometricError("failed");
}

async function sealingKey(prfOutput: ArrayBuffer, userId: string): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey("raw", prfOutput, "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: utf8Encode(userId), info: HKDF_INFO },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

async function evaluatePrf(credentialId: Uint8Array<ArrayBuffer>, salt: Uint8Array<ArrayBuffer>): Promise<ArrayBuffer> {
  const credential = (await navigator.credentials.get({
    publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      rpId: location.hostname,
      allowCredentials: [{ type: "public-key", id: credentialId }],
      userVerification: "required",
      timeout: TIMEOUT_MS,
      extensions: { prf: { eval: { first: salt } } } as AuthenticationExtensionsClientInputs,
    },
  })) as PublicKeyCredential | null;
  const first = (credential?.getClientExtensionResults() as PrfResults | undefined)?.prf?.results?.first;
  if (!first) throw new BiometricError("unavailable");
  return first;
}

export function createPasskeyBiometricStore(): BiometricStore | null {
  if (typeof window === "undefined" || !window.isSecureContext || typeof PublicKeyCredential === "undefined") return null;
  if (!navigator.credentials?.create || !navigator.credentials.get) return null;

  const read = async (userId: string) => (await (await db()).get(STORE, userId)) ?? null;

  return {
    async isAvailable() {
      try {
        return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
      } catch {
        return false;
      }
    },
    async isEnrolled(userId) {
      try {
        return (await read(userId)) !== null;
      } catch {
        return false;
      }
    },
    async enroll(userId, secret, keyring) {
      try {
        const salt = crypto.getRandomValues(new Uint8Array(32));
        const created = (await navigator.credentials.create({
          publicKey: {
            challenge: crypto.getRandomValues(new Uint8Array(32)),
            rp: { id: location.hostname, name: "Vault" },
            user: { id: utf8Encode(userId).slice(0, 64), name: "Vault", displayName: "Vault" },
            pubKeyCredParams: [
              { type: "public-key", alg: -7 },
              { type: "public-key", alg: -257 },
            ],
            authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "preferred" },
            timeout: TIMEOUT_MS,
            extensions: { prf: {} } as AuthenticationExtensionsClientInputs,
          },
        })) as PublicKeyCredential | null;
        if (!created) throw new BiometricError("failed");
        if ((created.getClientExtensionResults() as PrfResults).prf?.enabled !== true) throw new BiometricError("unavailable");
        const credentialId = new Uint8Array(created.rawId);
        const key = await sealingKey(await evaluatePrf(credentialId, salt), userId);
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const ciphertext = await crypto.subtle.encrypt(
          { name: "AES-GCM", iv, additionalData: utf8Encode(userId) },
          key,
          secret as Uint8Array<ArrayBuffer>,
        );
        await (
          await db()
        ).put(
          STORE,
          {
            credentialId: toBase64Url(credentialId),
            salt: toBase64Url(salt),
            iv: toBase64Url(iv),
            ciphertext: toBase64Url(new Uint8Array(ciphertext)),
            meta: JSON.stringify(keyring),
          },
          userId,
        );
      } catch (error) {
        throw toError(error);
      }
    },
    async readKeyring(userId) {
      try {
        const saved = await read(userId);
        return saved ? parseKeyringRecord(JSON.parse(saved.meta)) : null;
      } catch {
        return null;
      }
    },
    async unlock(userId) {
      let saved: StoredPasskey | null;
      try {
        saved = await read(userId);
      } catch {
        throw new BiometricError("failed");
      }
      if (!saved) throw new BiometricError("not_enrolled");
      try {
        const key = await sealingKey(await evaluatePrf(fromBase64Url(saved.credentialId), fromBase64Url(saved.salt)), userId);
        const plain = await crypto.subtle
          .decrypt({ name: "AES-GCM", iv: fromBase64Url(saved.iv), additionalData: utf8Encode(userId) }, key, fromBase64Url(saved.ciphertext))
          .catch(() => null);
        if (!plain) {
          await (await db()).delete(STORE, userId);
          throw new BiometricError("invalidated");
        }
        return new Uint8Array(plain);
      } catch (error) {
        throw toError(error);
      }
    },
    async clear(userId) {
      try {
        await (await db()).delete(STORE, userId);
      } catch {}
    },
  };
}
