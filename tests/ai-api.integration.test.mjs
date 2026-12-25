import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { spawn } from "node:child_process";
import { webcrypto } from "node:crypto";
import { REFUSAL_MESSAGE } from "../ai/config.js";

const rec = (n) => "rec" + String(n).padStart(14, "0");
const b64 = (bytes) =>
  Buffer.from(bytes)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");

async function hashPassword(password) {
  const salt = webcrypto.getRandomValues(new Uint8Array(16));
  const key = await webcrypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await webcrypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 210000, hash: "SHA-256" }, key, 256);
  return b64(salt) + "$" + b64(new Uint8Array(bits));
}

const students = [
  { code: "10001", id: rec(1), name: "علی احمدی", className: "خیام" },
  { code: "10002", id: rec(2), name: "رضا رضایی", className: "خیام" },
  { code: "10003", id: rec(3), name: "سارا کریمی", className: "خیام" },
  { code: "10004", id: rec(4), name: "مریم مرادی", className: "خیام" },
  { code: "20001", id: rec(5), name: "حسین حسینی", className: "فارسی" },
  { code: "20002", id: rec(6), name: "زهرا زارعی", className: "فارسی" },
];

const gradesRaw = [
  ["10001", "علی احمدی", "خیام", "ریاضی", "میان‌ترم", "2026-10-01", 18, 1],
  ["10001", "علی احمدی", "خیام", "ریاضی", "پایانی", "2026-11-01", 16, 1],
  ["10001", "علی احمدی", "خیام", "علوم تجربی", "میان‌ترم", "2026-10-05", 14, 2],
  ["10002", "رضا رضایی", "خیام", "ریاضی", "میان‌ترم", "2026-10-01", 10, 1],
  ["10002", "رضا رضایی", "خیام", "علوم تجربی", "میان‌ترم", "2026-10-05", 8, 2],
  ["10002", "رضا رضایی", "خیام", "فارسی", "میان‌ترم", "2026-10-03", 12, 1],
  ["10003", "سارا کریمی", "خیام", "ریاضی", "میان‌ترم", "2026-10-01", 20, 1],
  ["10003", "سارا کریمی", "خیام", "علوم تجربی", "میان‌ترم", "2026-10-05", 19, 2],
  ["20001", "حسین حسینی", "فارسی", "ریاضی", "میان‌ترم", "2026-10-01", 15, 1],
  ["20002", "زهرا زارعی", "فارسی", "ریاضی", "میان‌ترم", "2026-10-01", 5, 1],
];

const teacherPassword = "teacherpass123";
const teacherHash = await hashPassword(teacherPassword);

const airtable = {
  Classes: [
    { id: rec(101), fields: { "Class Name": "خیام", Active: true } },
    { id: rec(102), fields: { "Class Name": "فارسی", Active: true } },
  ],
  Subjects: [
    { id: rec(201), fields: { "Subject Name": "ریاضی", Category: "عمومی", Active: true } },
    { id: rec(202), fields: { "Subject Name": "علوم تجربی", Category: "عمومی", Active: true } },
    { id: rec(203), fields: { "Subject Name": "فارسی", Category: "عمومی", Active: true } },
    { id: rec(204), fields: { "Subject Name": "عربی", Category: "عمومی", Active: true } },
  ],
  Students: students.map((s) => ({
    id: s.id,
    fields: { "Student Code": s.code, "First Name": s.name.split(" ")[0], "Last Name": s.name.split(" ")[1], "Class Name": s.className, Active: true },
  })),
  Grades: gradesRaw.map((g, i) => ({
    id: rec(300 + i),
    fields: {
      "Student Code": g[0],
      "Student Name": g[1],
      "Class Name": g[2],
      Subject: g[3],
      "Exam Name": g[4],
      "Exam Date": g[5],
      Score: g[6],
      Coefficient: g[7],
      Status: "معتبر",
      "Assessment Type": "آزمون کتبی",
      "Recorded By": "admin@test.local",
    },
  })),
  Users: [
    {
      id: rec(401),
      fields: { Email: "teacher@test.local", "Display Name": "معلم تست", Role: "معلم", "Password Hash": teacherHash, Active: true },
    },
  ],
  Teachers: [
    {
      id: rec(501),
      fields: { "Teacher Name": "معلم تست", Email: "teacher@test.local", "Allowed Classes": ["خیام"], "Allowed Subjects": "ریاضی، علوم تجربی", Active: true },
    },
  ],
  Exams: [],
  ActivityLogs: [],
};

function startMockAirtable() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url, "http://mock");
      const parts = url.pathname.split("/");
      const table = decodeURIComponent(parts[parts.length - 1] || "");
      const records = airtable[table];
      if (!records) {
        res.writeHead(404, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: { message: "Table not found: " + table } }));
        return;
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ records }));
    });
    server.listen(0, "127.0.0.1", () => resolve({ server, port: server.address().port }));
  });
}

function startApp(port, mockPort) {
  const env = {
    ...process.env,
    PORT: String(port),
    ADMIN_EMAIL: "admin@test.local",
    ADMIN_PASSWORD: "adminpass123",
    SESSION_SECRET: "integration-test-session-secret",
    AIRTABLE_TOKEN: "fake-airtable-token",
    AIRTABLE_API_BASE: `http://127.0.0.1:${mockPort}`,
  };
  delete env.GEMINI_API_KEY;
  const child = spawn(process.execPath, ["server.mjs"], { cwd: process.cwd(), env, stdio: ["ignore", "pipe", "pipe"] });
  let output = "";
  child.stdout.on("data", (d) => (output += d));
  child.stderr.on("data", (d) => (output += d));
  return { child, getOutput: () => output };
}

async function waitFor(url, ms = 8000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try {
      const r = await fetch(url);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("server did not start: " + url);
}

function cookieOf(response) {
  const raw = typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie()[0] : response.headers.get("set-cookie");
  return raw ? raw.split(";")[0] : "";
}

async function call(base, path, { method = "GET", body, cookie, headers = {} } = {}) {
  const response = await fetch(base + path, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  return { status: response.status, data, cookie: cookieOf(response) };
}

test("HTTP integration: Node server, AI endpoints, permissions and limits", async () => {
  const { server: mock, port: mockPort } = await startMockAirtable();
  const appPort = await new Promise((resolve) => {
    const s = http.createServer();
    s.listen(0, "127.0.0.1", () => {
      const p = s.address().port;
      s.close(() => resolve(p));
    });
  });
  const app = startApp(appPort, mockPort);
  const base = `http://127.0.0.1:${appPort}`;
  try {
    await waitFor(base + "/");

    // 1. بدون ورود
    const anon = await call(base, "/api/ai/overview");
    assert.equal(anon.status, 401);

    // 2. ورود مدیر
    const adminLogin = await call(base, "/api/login", {
      method: "POST",
      body: { email: "admin@test.local", password: "adminpass123" },
    });
    assert.equal(adminLogin.status, 200);
    assert.equal(adminLogin.data.user.role, "admin");
    const adminCookie = adminLogin.cookie;
    assert.ok(adminCookie.startsWith("nomreyar_session="));

    const overview = await call(base, "/api/ai/overview", { cookie: adminCookie });
    assert.equal(overview.status, 200);
    assert.equal(overview.data.overview.overall.studentCount, 6);
    assert.deepEqual(overview.data.overview.classes, ["خیام", "فارسی"]);
    assert.equal(overview.data.overview.classSummaries.find((c) => c.name === "خیام").average, 14.36);
    assert.equal(overview.data.overview.studentsWithoutGrades.length, 1);
    assert.ok(!JSON.stringify(overview.data).includes("GEMINI_API_KEY="));

    // 3. تحلیل فردی، کلاس و مقایسه با محاسبات دقیق سرور (بدون کلید Gemini)
    const studentRes = await call(base, "/api/ai/analyze", {
      method: "POST",
      cookie: adminCookie,
      body: { feature: "student", studentCode: "10001" },
    });
    assert.equal(studentRes.status, 200);
    assert.equal(studentRes.data.calculations.overall.average, 15.5);
    assert.equal(studentRes.data.calculations.classAverage, 14.36);
    assert.equal(studentRes.data.report, null);
    assert.equal(studentRes.data.aiAvailable, false);
    assert.match(studentRes.data.notice, /GEMINI_API_KEY/);

    const classRes = await call(base, "/api/ai/analyze", {
      method: "POST",
      cookie: adminCookie,
      body: { feature: "class", className: "فارسی" },
    });
    assert.equal(classRes.status, 200);
    assert.equal(classRes.data.calculations.overall.average, 10);
    assert.equal(classRes.data.calculations.studentRows.length, 2);

    const compareRes = await call(base, "/api/ai/analyze", {
      method: "POST",
      cookie: adminCookie,
      body: { feature: "compare", className: "خیام", compareClass: "فارسی" },
    });
    assert.equal(compareRes.status, 200);
    assert.equal(compareRes.data.calculations.strongerClass, "خیام");
    assert.equal(compareRes.data.calculations.subjectComparison.find((r) => r.subject === "ریاضی").diff, 6);

    const progressRes = await call(base, "/api/ai/analyze", {
      method: "POST",
      cookie: adminCookie,
      body: { feature: "progress", studentCode: "10001" },
    });
    assert.equal(progressRes.status, 200);
    assert.equal(progressRes.data.calculations.trend.change, -2);
    assert.equal(progressRes.data.calculations.trend.direction, "declining");

    const recommendRes = await call(base, "/api/ai/analyze", {
      method: "POST",
      cookie: adminCookie,
      body: { feature: "recommendations", className: "خیام" },
    });
    assert.equal(recommendRes.status, 200);
    assert.ok(recommendRes.data.calculations.supportStudents.some((s) => s.code === "10002"));

    // 4. اعتبارسنجی محدوده: پرسش ممنوع باید با جمله دقیق فارسی رد شود
    const refusal = await call(base, "/api/ai/analyze", {
      method: "POST",
      cookie: adminCookie,
      body: { feature: "ask", question: "برای من یک شعر عاشقانه بگو" },
    });
    assert.equal(refusal.status, 200);
    assert.equal(refusal.data.outOfScope, true);
    assert.equal(refusal.data.text, REFUSAL_MESSAGE);

    const codeRefusal = await call(base, "/api/ai/analyze", {
      method: "POST",
      cookie: adminCookie,
      body: { feature: "ask", question: "یک کد پایتون برای میانگین نمرات بنویس" },
    });
    assert.equal(codeRefusal.data.text, REFUSAL_MESSAGE);

    const allowedAsk = await call(base, "/api/ai/analyze", {
      method: "POST",
      cookie: adminCookie,
      body: { feature: "ask", question: "کدام دانش‌آموزان به حمایت آموزشی نیاز دارند؟" },
    });
    assert.equal(allowedAsk.status, 200);
    assert.equal(allowedAsk.data.outOfScope, undefined);
    assert.equal(allowedAsk.data.calculations.kind, "ask");
    assert.equal(allowedAsk.data.aiAvailable, false);
    assert.ok(Array.isArray(allowedAsk.data.calculations.supportStudents));

    // 5. خطاهای ورودی و محدودیت حجم
    const badFeature = await call(base, "/api/ai/analyze", { method: "POST", cookie: adminCookie, body: { feature: "hack" } });
    assert.equal(badFeature.status, 400);

    const longQuestion = await call(base, "/api/ai/analyze", {
      method: "POST",
      cookie: adminCookie,
      body: { feature: "ask", question: "میانگین نمرات " + "ب".repeat(700) },
    });
    assert.equal(longQuestion.status, 400);

    const huge = await call(base, "/api/ai/analyze", {
      method: "POST",
      cookie: adminCookie,
      body: { feature: "ask", question: "میانگین نمرات", padding: "x".repeat(9000) },
    });
    assert.equal(huge.status, 413);

    const unknown = await call(base, "/api/ai/unknown", { cookie: adminCookie });
    assert.equal(unknown.status, 404);

    // محافظت CSRF برای درخواست‌های POST بین‌سایتی
    const csrf = await call(base, "/api/ai/analyze", {
      method: "POST",
      cookie: adminCookie,
      headers: { Origin: "https://evil.example" },
      body: { feature: "student", studentCode: "10001" },
    });
    assert.equal(csrf.status, 403);

    // 6. دانش‌آموز: فقط اطلاعات خودش
    const studentLogin = await call(base, "/api/student/login", { method: "POST", body: { code: "10001" } });
    assert.equal(studentLogin.status, 200);
    const studentCookie = studentLogin.cookie;
    const studentOverview = await call(base, "/api/ai/overview", { cookie: studentCookie });
    assert.equal(studentOverview.status, 200);
    assert.equal(studentOverview.data.overview.role, "student");
    assert.equal(studentOverview.data.overview.students.length, 1);
    assert.equal(studentOverview.data.overview.students[0].code, "10001");
    assert.equal(studentOverview.data.overview.supportStudents.length, 0);
    assert.equal(studentOverview.data.overview.topStudents.length, 0);
    assert.ok(!JSON.stringify(studentOverview.data).includes("رضا رضایی"));
    assert.ok(!JSON.stringify(studentOverview.data).includes("10002"));
    assert.equal(studentOverview.data.overview.selfAnalysis.overall.average, 15.5);

    const studentSelf = await call(base, "/api/ai/analyze", {
      method: "POST",
      cookie: studentCookie,
      body: { feature: "student" },
    });
    assert.equal(studentSelf.status, 200);
    assert.equal(studentSelf.data.calculations.student.code, "10001");
    assert.ok(!JSON.stringify(studentSelf.data).includes("رضا رضایی"));

    const studentOther = await call(base, "/api/ai/analyze", {
      method: "POST",
      cookie: studentCookie,
      body: { feature: "student", studentCode: "10002" },
    });
    assert.equal(studentOther.status, 403);

    const studentClass = await call(base, "/api/ai/analyze", {
      method: "POST",
      cookie: studentCookie,
      body: { feature: "class", className: "خیام" },
    });
    assert.equal(studentClass.status, 403);

    const studentCompare = await call(base, "/api/ai/analyze", {
      method: "POST",
      cookie: studentCookie,
      body: { feature: "compare", className: "خیام", compareClass: "فارسی" },
    });
    assert.equal(studentCompare.status, 403);

    // 7. معلم: فقط کلاس و درس‌های مجاز
    const teacherLogin = await call(base, "/api/login", {
      method: "POST",
      body: { email: "teacher@test.local", password: teacherPassword },
    });
    assert.equal(teacherLogin.status, 200);
    assert.equal(teacherLogin.data.user.role, "teacher");
    const teacherCookie = teacherLogin.cookie;

    const teacherOverview = await call(base, "/api/ai/overview", { cookie: teacherCookie });
    assert.equal(teacherOverview.status, 200);
    assert.deepEqual(teacherOverview.data.overview.classes, ["خیام"]);
    assert.deepEqual(teacherOverview.data.overview.subjects, ["ریاضی", "علوم تجربی"]);
    assert.ok(teacherOverview.data.overview.students.every((s) => s.className === "خیام"));

    const teacherClass = await call(base, "/api/ai/analyze", {
      method: "POST",
      cookie: teacherCookie,
      body: { feature: "class", className: "خیام" },
    });
    assert.equal(teacherClass.status, 200);
    // فقط درس‌های مجاز معلم: (18+16+10+20+14*2+8*2+19*2) / (1+1+1+1+2+2+2) = 146/10 = 14.6
    assert.equal(teacherClass.data.calculations.overall.average, 14.6);

    const teacherOtherClass = await call(base, "/api/ai/analyze", {
      method: "POST",
      cookie: teacherCookie,
      body: { feature: "class", className: "فارسی" },
    });
    assert.equal(teacherOtherClass.status, 403);

    const teacherOtherStudent = await call(base, "/api/ai/analyze", {
      method: "POST",
      cookie: teacherCookie,
      body: { feature: "student", studentCode: "20001" },
    });
    assert.equal(teacherOtherStudent.status, 403);

    // 8. فایل‌های استاتیک
    const html = await fetch(base + "/");
    assert.equal(html.status, 200);
    const htmlText = await html.text();
    assert.ok(htmlText.includes("هوش مصنوعی (AI)"));
    assert.ok(htmlText.includes("ai.js"));
    const aiJs = await fetch(base + "/ai.js");
    assert.equal(aiJs.status, 200);
    const aiJsText = await aiJs.text();
    assert.ok(!aiJsText.includes("generativelanguage.googleapis.com"));
    assert.ok(!aiJsText.includes("GEMINI_API_KEY"));
  } finally {
    app.child.kill("SIGTERM");
    mock.close();
  }
});
