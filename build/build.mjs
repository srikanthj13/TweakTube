#!/usr/bin/env node
// Builds Chrome and Firefox MV3 distributions into dist/.
// package.json is the single source of truth for the extension version.

import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "src");
const DIST = join(ROOT, "dist");
const PLACEHOLDER = "__VERSION__";
const TARGETS = [
  { name: "chrome", ext: "zip" },
  { name: "firefox", ext: "xpi" },
];

const SHARED_DIRS = [
  "background",
  "content",
  "icons",
  "popup",
  "shared",
  "styles",
];

const STAMPED_FILES = [
  "shared/config.js",
  "popup/popup.html",
  "popup/error.html",
];

function fail(message) {
  console.error(`\nBuild failed: ${message}`);
  process.exit(1);
}

function readVersion() {
  const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
  if (!/^\d+\.\d+\.\d+$/.test(pkg.version)) {
    fail(`invalid version "${pkg.version}"`);
  }
  return pkg.version;
}

function formatReleaseVersion(version) {
  return version.replace(/^(\d+\.\d+)\.0$/, "$1");
}

function countPlaceholders(text) {
  return text.split(PLACEHOLDER).length - 1;
}

function buildTarget({ name: target, ext }, version, releaseVersion) {
  const outDir = join(DIST, target);
  mkdirSync(outDir, { recursive: true });

  for (const dir of SHARED_DIRS) {
    const sourceDir = join(SRC, dir);
    if (!existsSync(sourceDir)) {
      fail(`missing required source directory: src/${dir}`);
    }
    cpSync(sourceDir, join(outDir, dir), {
      recursive: true,
      filter: (src) => !/(^|\/)(\.DS_Store|__MACOSX)$/.test(src),
    });
  }

  const manifestTemplate = readFileSync(
    join(ROOT, `build/manifest.${target}.json`),
    "utf8",
  );
  if (countPlaceholders(manifestTemplate) !== 1) {
    fail(`expected exactly one ${PLACEHOLDER} in manifest.${target}.json`);
  }
  writeFileSync(
    join(outDir, "manifest.json"),
    manifestTemplate.replace(PLACEHOLDER, version),
  );

  for (const relPath of STAMPED_FILES) {
    const fullPath = join(outDir, relPath);
    const content = readFileSync(fullPath, "utf8");
    const count = countPlaceholders(content);
    if (count < 1) {
      fail(`expected at least one ${PLACEHOLDER} in src/${relPath}`);
    }
    const stampValue = relPath.endsWith(".html") ? releaseVersion : version;
    writeFileSync(fullPath, content.replaceAll(PLACEHOLDER, stampValue));
  }

  const packagePath = join(DIST, `tweaktube-${target}-v${releaseVersion}.${ext}`);
  execFileSync("zip", ["-X", "-r", "-q", packagePath, "."], { cwd: outDir });
  return { outDir, packagePath };
}

const version = readVersion();
const releaseVersion = formatReleaseVersion(version);
if (existsSync(DIST)) {
  rmSync(DIST, { recursive: true, force: true });
}

console.log(`Building TweakTube v${releaseVersion} (manifest ${version})`);
for (const target of TARGETS) {
  const { outDir, packagePath } = buildTarget(target, version, releaseVersion);
  console.log(`  ${target.name}: ${outDir}`);
  console.log(`  package: ${packagePath}`);
}
