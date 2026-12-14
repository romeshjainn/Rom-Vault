import { execFileSync } from "node:child_process";
import { appendFileSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

// The last build installed by hand, from before releases were published on GitHub.
const LAST_MANUAL_BUILD = 4;
const TAG = /^v\d+\.\d+\.(\d+)$/;
const LOCK = "package-lock.json";

const tagCode = (tag) => Number(TAG.exec(tag)?.[1] ?? 0);

const isNative = (path) => path === "capacitor.config.ts" || path.startsWith("android/") || path.startsWith("native-shell/");
const isPipeline = (path) => path === ".github/workflows/android.yml" || /^scripts\/(android-.*|sync-android-apk)\.mjs$/.test(path);
const isJavaTest = (path) => /^android\/app\/src\/(test|androidTest)\//.test(path);
const isIgnored = (path) => /\.md$/i.test(path) || path.endsWith("/.gitignore") || path === "android/app/version.properties";

export function nativePackages(lock) {
  const found = {};
  for (const [path, entry] of Object.entries(JSON.parse(lock).packages ?? {})) {
    const name = path.split("node_modules/").pop();
    if (!path || name === "@capacitor/cli") continue;
    const linked = { ...entry.dependencies, ...entry.peerDependencies };
    const native = /capacitor|cordova/i.test(name) || "@capacitor/core" in linked || "@capacitor/android" in linked;
    if (native) found[path] = `${entry.version} ${entry.integrity ?? entry.resolved ?? ""}`;
  }
  return found;
}

export function changedPackages(before, after) {
  const old = nativePackages(before);
  const now = nativePackages(after);
  return [...new Set([...Object.keys(old), ...Object.keys(now)])].filter((path) => old[path] !== now[path]).sort();
}

export function classify(files, packages = []) {
  const relevant = files.filter((path) => !isIgnored(path));
  const shipped = [...relevant.filter((path) => isNative(path) && !isJavaTest(path)), ...packages];
  const checked = relevant.filter((path) => isPipeline(path) || isJavaTest(path));
  return { release: shipped.length > 0, build: shipped.length + checked.length > 0, reasons: [...shipped, ...checked] };
}

export function latestRelease(releases) {
  const usable = releases.filter((release) => {
    const assets = release.assets.map((asset) => asset.name);
    return !release.draft && !release.prerelease && tagCode(release.tag_name) > 0 && assets.includes("rom-vault.apk") && assets.includes("rom-vault.json");
  });
  return usable.sort((a, b) => tagCode(b.tag_name) - tagCode(a.tag_name))[0]?.tag_name ?? null;
}

export function nextVersionCode(tags, versionProperties) {
  const local = Number(/^VERSION_CODE=(\d+)\s*$/m.exec(versionProperties)?.[1] ?? 0);
  return Math.max(LAST_MANUAL_BUILD, local, ...tags.map(tagCode)) + 1;
}

const git = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });

function compare(range, base) {
  const files = git("diff", "--name-only", "--no-renames", "-z", ...range).split("\0").filter(Boolean);
  const packages = files.includes(LOCK) ? changedPackages(git("show", `${base}:${LOCK}`), readFileSync(LOCK, "utf8")) : [];
  return classify(files, packages);
}

function isAncestor(tag) {
  try {
    git("merge-base", "--is-ancestor", `refs/tags/${tag}`, "HEAD");
    return true;
  } catch {
    return false;
  }
}

function main() {
  const { PR_BASE, RELEASES_FILE, CAN_RELEASE, FORCE_RELEASE, GITHUB_OUTPUT, GITHUB_STEP_SUMMARY } = process.env;
  const releases = RELEASES_FILE ? JSON.parse(readFileSync(RELEASES_FILE, "utf8")) : [];
  const published = [...releases.map((release) => release.tag_name), ...git("tag", "--list").split(/\r?\n/)];
  const tag = latestRelease(releases);

  let plan;
  if (PR_BASE) {
    const base = git("merge-base", PR_BASE, "HEAD").trim();
    plan = compare([base, "HEAD"], base);
  } else if (tag) {
    plan = compare([`refs/tags/${tag}`, "HEAD"], `refs/tags/${tag}`);
  } else {
    plan = { build: true, release: true, reasons: ["no Android release has been published yet"] };
  }
  if (FORCE_RELEASE === "true") plan = { build: true, release: true, reasons: ["started by hand", ...plan.reasons] };

  const release = plan.release && CAN_RELEASE === "true" && !PR_BASE;
  if (release && tag && !isAncestor(tag)) {
    throw new Error(`This commit doesn't contain the published release ${tag}. Run the workflow again from the latest main.`);
  }

  const versionCode = release ? nextVersionCode(published, readFileSync("android/app/version.properties", "utf8")) : "";
  const result = { build: plan.build, release, version_code: versionCode };
  const lines = Object.entries(result).map(([key, value]) => `${key}=${value}`);
  console.log([`Compared with: ${PR_BASE ? "the pull request base" : (tag ?? "nothing")}`, ...lines, "Reasons:", ...plan.reasons.map((reason) => `- ${reason}`)].join("\n"));
  if (GITHUB_OUTPUT) appendFileSync(GITHUB_OUTPUT, lines.join("\n") + "\n");
  if (GITHUB_STEP_SUMMARY) {
    const heading = release ? `New APK needed: version code ${versionCode}` : plan.build ? "Native code will be compiled, nothing will be released" : "No native changes";
    appendFileSync(GITHUB_STEP_SUMMARY, `### Android\n${heading}\n`);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
