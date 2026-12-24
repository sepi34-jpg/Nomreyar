import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";

const root = process.cwd();
const api = readFileSync(join(root, "api.js"), "utf8");
const server = readFileSync(join(root, "server.js"), "utf8");
const html = readFileSync(join(root, "public/index.html"), "utf8");
const temp = mkdtempSync(join(tmpdir(), "nomreyar-check-"));

function syntaxCheck(name, source) {
  const file = join(temp, name);
  writeFileSync(file, source, "utf8");
  const result = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
  if (result.status !== 0) {
    process.stderr.write(result.stderr || result.stdout || name + " syntax check failed\n");
    process.exitCode = 1;
  } else {
    process.stdout.write("PASS syntax: " + name + "\n");
  }
}

try {
  syntaxCheck("api.mjs", api);
  syntaxCheck("server.mjs", server);

  const scripts = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)]
    .map(match => match[1])
    .filter(source => source.trim());
  assert.ok(scripts.length > 0, "The page must contain its application script.");
  scripts.forEach((source, index) => syntaxCheck("browser-" + index + ".mjs", source));

  const requiredIds = ["loginbox", "app", "class-orbit", "orbit-stage", "orbit-world", "orbit-cards", "orbit-prev", "orbit-next", "orbit-enter", "page-title", "page-actions", "page", "modalroot"];
  for (const id of requiredIds) {
    assert.ok(html.includes('id="' + id + '"') || html.includes("id='" + id + "'"), "Missing required UI element: #" + id);
  }
  for (const name of ["renderStudents", "renderGrades", "renderAnalytics", "renderReportCard", "renderAIAnalyzer", "initClassOrbit"]) {
    assert.ok(html.includes("function " + name + "("), "Missing UI handler: " + name);
  }
  for (const route of ['"login"', '"students"', '"grades"', '"ai/analyze"', '"teachers"']) {
    assert.ok(api.includes(route), "Missing API route: " + route);
  }
  assert.ok(html.includes("data-class-index"), "Class picker must render selectable class cards.");
  assert.ok(html.includes("function initClassOrbit("), "Class picker must initialize its 3D orbit.");
  assert.ok(html.includes("data-class-index"), "Class orbit must render selectable class cards.");
  assert.ok(html.includes('$("#orbit-next")') && html.includes('$("#orbit-prev")'), "Class orbit must provide previous/next controls.");
  process.stdout.write("PASS smoke: required pages, routes, and class picker hooks\n");
} catch (error) {
  console.error("FAIL validation:", error.message);
  process.exitCode = 1;
} finally {
  rmSync(temp, { recursive: true, force: true });
}
