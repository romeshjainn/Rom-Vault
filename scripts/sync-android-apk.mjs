import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { writeReleaseFiles } from "./android-package.mjs";

const root = process.cwd();
const apkDir = join(root, "android", "app", "build", "outputs", "apk", "release");
const metaPath = join(apkDir, "output-metadata.json");
const outJson = join(root, "lib", "android-release.json");

if (existsSync(metaPath)) {
  const meta = JSON.parse(readFileSync(metaPath, "utf8"));
  const element = meta.elements[0];
  const apkPath = join(apkDir, element.outputFile);
  const stat = statSync(apkPath);

  mkdirSync(join(root, "public", "downloads"), { recursive: true });
  copyFileSync(apkPath, join(root, "public", "downloads", "rom-vault.apk"));

  writeFileSync(
    outJson,
    JSON.stringify(
      {
        version: element.versionName,
        build: element.versionCode,
        updatedAt: stat.mtime.toISOString(),
        sizeBytes: stat.size,
      },
      null,
      2,
    ) + "\n",
  );

  if (!element.outputFile.includes("unsigned")) {
    writeReleaseFiles(apkPath, element, join(root, "android", "app", "build", "outputs", "github-release"));
  }
}
