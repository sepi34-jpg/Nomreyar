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

  const app = readFileSync(join(root, "public/app.js"), "utf8");
  const fx3d = readFileSync(join(root, "public/fx3d.js"), "utf8");
  syntaxCheck("app.mjs", app);
  syntaxCheck("fx3d.mjs", fx3d);

  const requiredIds = ["loginbox", "app", "studentloginform", "student-code", "bg-canvas", "page-title", "page-actions", "page", "modalroot", "nav"];
  for (const id of requiredIds) {
    assert.ok(html.includes('id="' + id + '"') || html.includes("id='" + id + "'"), "Missing required UI element: #" + id);
  }
  for (const name of ["startStudent", "renderStudents", "renderGrades", "renderAnalytics", "renderReportCard", "renderTeachers"]) {
    assert.ok(app.includes("function " + name + "(") || app.includes("async function " + name + "("), "Missing UI handler: " + name);
  }
  for (const route of ['"login"', '"student/login"', '"student/dashboard"', '"students"', '"grades"', '"teachers"']) {
    assert.ok(app.includes("api(" + route), "Missing frontend API call: " + route);
  }
  assert.ok(html.includes('src="app.js"') && html.includes('src="fx3d.js"'), "The page must load the app and 3D module.");
  assert.ok(html.includes('id="bg-canvas"'), "The 3D background canvas must exist.");
  assert.ok(app.includes("class-card") && fx3d.includes("spiral-canvas"), "The 3D class cards must be wired.");
  process.stdout.write("PASS smoke: required pages, routes, and class picker hooks\n");
} catch (error) {
  console.error("FAIL validation:", error.message);
  process.exitCode = 1;
} finally {
  rmSync(temp, { recursive: true, force: true });
}
