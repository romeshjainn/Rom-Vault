import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { apkInfo, apkSigners, bundleSigners, checkApk, checkSigners, fingerprint, writeReleaseFiles } from "../../scripts/android-package.mjs";
import { changedPackages, classify, latestRelease, nextVersionCode } from "../../scripts/android-plan.mjs";

const KEY = "ab".repeat(32);
const OTHER = "cd".repeat(32);
const lock = (packages: Record<string, unknown>) => JSON.stringify({ packages: { "": { name: "vault" }, ...packages } });
const release = (tag: string, extra = {}) => ({
  tag_name: tag,
  draft: false,
  prerelease: false,
  assets: [{ name: "rom-vault.apk" }, { name: "rom-vault.json" }],
  ...extra,
});

describe("native changes", () => {
  it.each([
    "android/app/src/main/java/com/vault/personal/MainActivity.java",
    "android/app/src/main/AndroidManifest.xml",
    "android/variables.gradle",
    "android/gradle/wrapper/gradle-wrapper.properties",
    "capacitor.config.ts",
    "native-shell/index.html",
  ])("needs a new APK for %s", (path) => {
    expect(classify([path])).toEqual({ release: true, build: true, reasons: [path] });
  });

  it.each(["android/README.md", "android/.gitignore", "android/app/version.properties", "lib/android-release.json", "public/downloads/rom-vault.apk", "app/page.tsx", "package.json"])(
    "ignores %s",
    (path) => {
      expect(classify([path])).toEqual({ release: false, build: false, reasons: [] });
    },
  );

  it.each(["android/app/src/test/java/com/vault/personal/AppUpdateRulesTest.java", ".github/workflows/android.yml", "scripts/android-plan.mjs"])(
    "compiles without a release for %s",
    (path) => {
      expect(classify([path])).toMatchObject({ release: false, build: true });
    },
  );

  it("looks only at native packages in the lock file", () => {
    const before = lock({
      "node_modules/@capacitor/android": { version: "9.0.0" },
      "node_modules/@capacitor/cli": { version: "9.0.0", dependencies: { "@capacitor/core": "9" } },
      "node_modules/some-plugin": { version: "1.0.0", peerDependencies: { "@capacitor/core": ">=9" } },
      "node_modules/next": { version: "16.0.0" },
    });
    const after = lock({
      "node_modules/@capacitor/android": { version: "9.0.1" },
      "node_modules/@capacitor/cli": { version: "9.1.0", dependencies: { "@capacitor/core": "9" } },
      "node_modules/@capacitor/camera": { version: "9.0.0" },
      "node_modules/next": { version: "16.1.0" },
    });
    expect(changedPackages(before, before)).toEqual([]);
    expect(changedPackages(before, after)).toEqual(["node_modules/@capacitor/android", "node_modules/@capacitor/camera", "node_modules/some-plugin"]);
    expect(classify([], changedPackages(before, after)).release).toBe(true);
  });
});

describe("versions", () => {
  it("is always higher than every release, the local build and build 4", () => {
    expect(nextVersionCode([], "")).toBe(5);
    expect(nextVersionCode([], "#date\r\nVERSION_CODE=4\r\n")).toBe(5);
    expect(nextVersionCode([], "VERSION_CODE=7\n")).toBe(8);
    expect(nextVersionCode(["v1.0.9", "v1.0.10", "backup-99", ""], "VERSION_CODE=7\n")).toBe(11);
  });

  it("compares with the newest release phones can install", () => {
    expect(latestRelease([])).toBeNull();
    expect(
      latestRelease([
        release("v1.0.9"),
        release("v1.0.10"),
        release("v1.0.11", { draft: true }),
        release("v1.0.12", { prerelease: true }),
        release("v1.0.13", { assets: [{ name: "rom-vault.apk" }] }),
        release("web"),
      ]),
    ).toBe("v1.0.10");
  });
});

describe("package checks", () => {
  it("reads every signer and refuses another key", () => {
    const output = `Signer #1 certificate DN: CN=Test\nSigner #1 certificate SHA-256 digest: ${KEY}\nSigner #1 certificate SHA-1 digest: 00\nSource Stamp Signer certificate SHA-256 digest: ${OTHER}\n`;
    expect(apkSigners(output)).toEqual([KEY]);
    expect(apkSigners(`Signer (minSdkVersion=33, maxSdkVersion=2147483647) certificate SHA-256 digest: ${OTHER}\r\n`)).toEqual([OTHER]);
    expect(() => checkSigners([KEY], KEY, "The APK")).not.toThrow();
    expect(() => checkSigners([], KEY, "The APK")).toThrow("not signed");
    expect(() => checkSigners([OTHER], KEY, "The APK")).toThrow("different key");
    expect(() => checkSigners([KEY, OTHER], KEY, "The APK")).toThrow("different key");
  });

  it("reads keytool output and fingerprints with or without colons", () => {
    const colons = KEY.toUpperCase().match(/../g)!.join(":");
    expect(bundleSigners(`Certificate fingerprints:\n\t SHA1: 00:11\n\t SHA256: ${colons}\n`)).toEqual([KEY]);
    expect(bundleSigners("Not a signed jar file\n")).toEqual([]);
    expect(fingerprint(` ${colons}\n`)).toBe(KEY);
    expect(() => fingerprint("")).toThrow("ANDROID_CERT_SHA256");
    expect(() => fingerprint("ab:cd")).toThrow("ANDROID_CERT_SHA256");
  });

  it("refuses a debug build, another app or an unexpected version", () => {
    const badging = "package: name='com.vault.personal' versionCode='5' versionName='1.0.5' platformBuildVersionName='17'\nsdkVersion:'26'\n";
    const info = apkInfo(badging);
    expect(info).toEqual({ name: "com.vault.personal", versionCode: 5, versionName: "1.0.5", debuggable: false });
    expect(() => checkApk(info, 5)).not.toThrow();
    expect(() => checkApk(info, 6)).toThrow("expected 6");
    expect(() => checkApk(info, Number.NaN)).toThrow("version code");
    expect(() => checkApk({ ...info, name: "com.other" }, 5)).toThrow("package name");
    expect(() => checkApk(apkInfo(`${badging}application-debuggable\n`), 5)).toThrow("debug build");
  });
});

describe("in a repository", () => {
  const root = mkdtempSync(join(tmpdir(), "android-plan-"));
  const releases = join(root, "..", `${root.split(/[\\/]/).pop()}.json`);
  const write = (path: string, text: string) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };
  const git = (...args: string[]) =>
    execFileSync("git", ["-c", "user.name=test", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false", ...args], { cwd: root, encoding: "utf8", stdio: "pipe" }).trim();
  const commit = () => {
    git("add", "-A");
    git("commit", "-qm", "change");
    return git("rev-parse", "HEAD");
  };
  const plan = (env: Record<string, string>) => {
    const run = spawnSync(process.execPath, [resolve("scripts/android-plan.mjs")], {
      cwd: root,
      encoding: "utf8",
      env: { ...process.env, GITHUB_OUTPUT: "", GITHUB_STEP_SUMMARY: "", PR_BASE: "", FORCE_RELEASE: "", CAN_RELEASE: "true", RELEASES_FILE: releases, ...env },
    });
    const value = (key: string) => new RegExp(`^${key}=(.*)$`, "m").exec(run.stdout)?.[1];
    return { status: run.status, stderr: run.stderr, build: value("build"), release: value("release"), versionCode: value("version_code") };
  };

  beforeAll(() => {
    git("init", "-q");
    write("android/app/version.properties", "VERSION_CODE=4\n");
    write("package-lock.json", lock({ "node_modules/@capacitor/app": { version: "9.0.0" } }));
    commit();
    git("tag", "v1.0.5");
    writeFileSync(releases, JSON.stringify([release("v1.0.5")]));
  });
  afterAll(() => {
    rmSync(root, { recursive: true, force: true });
    rmSync(releases, { force: true });
  });

  it("plans web changes, plugin updates, pull requests, manual runs and stale commits", () => {
    write("app/page.tsx", "web");
    const web = commit();
    expect(plan({})).toMatchObject({ status: 0, build: "false", release: "false", versionCode: "" });
    expect(plan({ FORCE_RELEASE: "true" })).toMatchObject({ build: "true", release: "true", versionCode: "6" });

    write("package-lock.json", lock({ "node_modules/@capacitor/app": { version: "9.0.1" } }));
    commit();
    expect(plan({})).toMatchObject({ build: "true", release: "true", versionCode: "6" });
    expect(plan({ CAN_RELEASE: "false" })).toMatchObject({ build: "true", release: "false" });
    expect(plan({ PR_BASE: web })).toMatchObject({ build: "true", release: "false", versionCode: "" });

    git("tag", "v1.0.6");
    git("checkout", "-q", web);
    writeFileSync(releases, JSON.stringify([release("v1.0.6"), release("v1.0.5")]));
    const stale = plan({});
    expect(stale.status).not.toBe(0);
    expect(stale.stderr).toContain("doesn't contain the published release v1.0.6");
  });

  it("writes the two files the updater reads", () => {
    write("signed.apk", "apk bytes");
    const directory = join(root, "out");
    writeReleaseFiles(join(root, "signed.apk"), { versionCode: 6, versionName: "1.0.6" }, directory);
    expect(readFileSync(join(directory, "rom-vault.apk"), "utf8")).toBe("apk bytes");
    expect(JSON.parse(readFileSync(join(directory, "rom-vault.json"), "utf8"))).toEqual({
      versionCode: 6,
      versionName: "1.0.6",
      sha256: createHash("sha256").update("apk bytes").digest("hex"),
    });
  });
});
