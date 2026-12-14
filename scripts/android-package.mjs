import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const PACKAGE = "com.vault.personal";

export function fingerprint(value) {
  const hex = (value ?? "").replace(/[:\s]/g, "").toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(hex)) throw new Error("ANDROID_CERT_SHA256 must be a SHA-256 certificate fingerprint (64 hex characters, colons allowed).");
  return hex;
}

export function apkSigners(output) {
  return [...output.matchAll(/^(?!Source Stamp).*certificate SHA-256 digest: ([0-9a-f]{64})\s*$/gim)].map((match) => match[1].toLowerCase());
}

export function bundleSigners(output) {
  return [...output.matchAll(/^\s*SHA256: ([0-9A-F:]{95})\s*$/gim)].map((match) => match[1].replaceAll(":", "").toLowerCase());
}

export function checkSigners(signers, expected, file) {
  if (signers.length === 0) throw new Error(`${file} is not signed.`);
  if (signers.some((signer) => signer !== expected)) {
    throw new Error(`${file} is signed with a different key than ANDROID_CERT_SHA256. Installed phones would refuse it, so nothing was published.`);
  }
}

export function apkInfo(badging) {
  const line = /^package: (.*)$/m.exec(badging)?.[1] ?? "";
  const read = (key) => new RegExp(`(?:^| )${key}='([^']*)'`).exec(line)?.[1] ?? "";
  return { name: read("name"), versionCode: Number(read("versionCode")), versionName: read("versionName"), debuggable: /^application-debuggable/m.test(badging) };
}

export function checkApk(info, versionCode) {
  if (info.name !== PACKAGE) throw new Error(`Unexpected package name ${info.name}.`);
  if (info.debuggable) throw new Error("This is a debug build.");
  if (!Number.isInteger(versionCode) || info.versionCode !== versionCode) throw new Error(`The APK has version code ${info.versionCode}, expected ${versionCode}.`);
  if (!/^\d+\.\d+\.\d+$/.test(info.versionName)) throw new Error(`Unexpected version name ${info.versionName}.`);
}

export function writeReleaseFiles(apk, { versionCode, versionName }, directory) {
  const sha256 = createHash("sha256").update(readFileSync(apk)).digest("hex");
  mkdirSync(directory, { recursive: true });
  copyFileSync(apk, join(directory, "rom-vault.apk"));
  writeFileSync(join(directory, "rom-vault.json"), JSON.stringify({ versionCode, versionName, sha256 }, null, 2) + "\n");
}

function main() {
  const [apk, bundle, directory] = process.argv.slice(2);
  const { BUILD_TOOLS, ANDROID_CERT_SHA256, VERSION_CODE, GITHUB_OUTPUT } = process.env;
  const run = (command, ...args) => execFileSync(command, args, { encoding: "utf8" });
  const expected = fingerprint(ANDROID_CERT_SHA256);

  checkSigners(apkSigners(run(join(BUILD_TOOLS, "apksigner"), "verify", "--print-certs", apk)), expected, "The APK");
  checkSigners(bundleSigners(run("keytool", "-J-Duser.language=en", "-printcert", "-jarfile", bundle)), expected, "The AAB");
  const info = apkInfo(run(join(BUILD_TOOLS, "aapt2"), "dump", "badging", apk));
  checkApk(info, Number(VERSION_CODE));

  writeReleaseFiles(apk, info, directory);
  console.log(`Verified ${info.versionName} (${info.versionCode}), signed with the expected key.`);
  if (GITHUB_OUTPUT) appendFileSync(GITHUB_OUTPUT, `version_name=${info.versionName}\n`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
