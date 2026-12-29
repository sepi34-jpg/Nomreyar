// مسیرهای بخش هوش مصنوعی: /api/ai/overview و /api/ai/analyze
import {
  FEATURES,
  STUDENT_FEATURES,
  MAX_BODY_BYTES,
  MAX_QUESTION_LENGTH,
  RATE_LIMIT,
  AI_UNAVAILABLE_NOTICE,
  SYSTEM_PROMPT,
} from "./config.js";
import { validateQuestion } from "./scope.js";
import {
  buildOverview,
  analyzeStudent,
  analyzeClass,
  compareClasses,
  compareStudents,
  findStudent,
  classKey,
} from "./analytics.js";
import { loadScopedData, httpError } from "./data.js";
import { generateGeminiReport, GeminiError } from "./gemini.js";
import { buildReportPrompt, buildAskPrompt } from "./prompts.js";

const rateBuckets = new Map();

export function resetRateLimitsForTests() {
  rateBuckets.clear();
}

export function checkRateLimit(id, max) {
  const now = Date.now();
  const cutoff = now - RATE_LIMIT.windowMs;
  let stamps = rateBuckets.get(id);
  if (!stamps) {
    stamps = [];
    rateBuckets.set(id, stamps);
  }
  while (stamps.length && stamps[0] <= cutoff) stamps.shift();
  if (stamps.length >= max) return { allowed: false };
  stamps.push(now);
  if (rateBuckets.size > 5000) {
    for (const [key, list] of rateBuckets) {
      if (!list.length || list[list.length - 1] <= cutoff) rateBuckets.delete(key);
    }
  }
  return { allowed: true };
}

async function readJson(request) {
  const length = Number(request.headers.get("content-length") || 0);
  if (Number.isFinite(length) && length > MAX_BODY_BYTES) throw httpError("حجم درخواست بیش از حد مجاز است.", 413);
  let text;
  try {
    text = await request.text();
  } catch {
    throw httpError("بدنه درخواست قابل خواندن نیست.", 400);
  }
  if (text.length > MAX_BODY_BYTES) throw httpError("حجم درخواست بیش از حد مجاز است.", 413);
  let body;
  try {
    body = JSON.parse(text || "{}");
  } catch {
    throw httpError("ساختار درخواست معتبر نیست.", 400);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) throw httpError("ساختار درخواست معتبر نیست.", 400);
  return body;
}

const cleanText = (value, max = 200) =>
  String(value ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .trim()
    .slice(0, max);

function scopeInfo(dataset) {
  const note =
    dataset.role === "admin"
      ? "دسترسی مدیر: همه کلاس‌ها و درس‌های فعال."
      : dataset.role === "teacher"
        ? "دسترسی معلم: فقط کلاس‌ها و درس‌های مجاز این حساب."
        : "دسترسی دانش‌آموز: فقط اطلاعات تحصیلی خود دانش‌آموز و میانگین‌های تجمعی کلاس.";
  return {
    role: dataset.role,
    classes: dataset.classes,
    subjects: dataset.subjects.map((s) => s.name),
    note,
  };
}

const slimClassForAverages = (a) => ({
  kind: "class",
  className: a.className,
  overall: a.overall,
  meanStudentAverage: a.meanStudentAverage,
  studentCount: a.studentCount,
  withGrades: a.withGrades,
  highest: a.highest,
  lowest: a.lowest,
  subjectRows: a.subjectRows,
  studentsWithoutGrades: a.studentsWithoutGrades,
  missing: a.missing,
});

function schoolSnapshot(o) {
  return {
    kind: "overview",
    overall: o.overall,
    subjectAverages: o.subjectAverages,
    classSummaries: o.classSummaries.map((c) => ({
      name: c.name,
      average: c.average,
      studentCount: c.studentCount,
      withGrades: c.withGrades,
      highest: c.highest,
      lowest: c.lowest,
      diffFromSchool: c.diffFromSchool,
      subjectAverages: c.subjectAverages,
      subjectStrengths: c.subjectStrengths,
      subjectWeaknesses: c.subjectWeaknesses,
      trend: c.trend,
      supportStudents: c.supportStudents,
    })),
    topStudents: o.topStudents,
    bottomStudents: o.bottomStudents,
    supportStudents: o.supportStudents,
    studentsWithoutGrades: o.studentsWithoutGrades,
    subjectsWithoutGrades: o.subjectsWithoutGrades,
    classesWithoutGrades: o.classesWithoutGrades,
  };
}

export async function handleAI({ request, env, user, path, method, helpers }) {
  const { json, bad } = helpers;
  try {
    if (path === "ai/overview" && method === "GET") {
      const dataset = await loadScopedData(env, user, helpers);
      return json({ ok: true, scope: scopeInfo(dataset), overview: buildOverview(dataset) });
    }

    if (path !== "ai/analyze" || method !== "POST") return bad("مسیر موردنظر پیدا نشد.", 404);

    const body = await readJson(request);
    const feature = cleanText(body.feature, 40).toLowerCase();
    if (!FEATURES.includes(feature)) return bad("ویژگی درخواستی هوش مصنوعی معتبر نیست.", 400);
    if (user.role === "student" && !STUDENT_FEATURES.includes(feature)) {
      return bad("این تحلیل برای حساب دانش‌آموز مجاز نیست.", 403);
    }

    // اعتبارسنجی محدوده سؤال متنی در بک‌اند (قبل از هر تماس با Gemini)
    let question = "";
    if (feature === "ask") {
      const rawQuestion = String(body.question ?? "")
        .replace(/[\u0000-\u001f\u007f]/g, " ")
        .trim();
      const check = validateQuestion(rawQuestion);
      if (!check.allowed) {
        if (check.outOfScope) {
          return json({ ok: true, feature: "ask", outOfScope: true, text: check.message, refusal: check.message });
        }
        return bad(check.message, 400);
      }
      question = rawQuestion.slice(0, MAX_QUESTION_LENGTH);
    }

    const dataset = await loadScopedData(env, user, helpers);
    const selfCode = user.role === "student" ? dataset.students[0]?.code || "" : "";
    if (user.role === "student" && !selfCode) return bad("حساب دانش‌آموز پیدا نشد یا غیرفعال شده است.", 401);

    const params = {
      className: cleanText(body.className, 80),
      subject: cleanText(body.subject, 80),
      studentCode: cleanText(body.studentCode, 20),
      compareClass: cleanText(body.compareClass, 80),
      compareStudent: cleanText(body.compareStudent, 20),
    };

    const findAllowedClass = (name) => dataset.classes.find((c) => classKey(c) === classKey(name)) || null;
    const needClass = (name) => {
      if (!name) throw httpError("کلاس را انتخاب کنید.", 400);
      const found = findAllowedClass(name);
      if (!found) throw httpError("به این کلاس دسترسی ندارید یا کلاس معتبر نیست.", 403);
      return found;
    };
    const needStudent = (code) => {
      if (!code) throw httpError("دانش‌آموز را انتخاب کنید.", 400);
      const found = findStudent(dataset, code);
      if (!found) throw httpError("به اطلاعات این دانش‌آموز دسترسی ندارید یا دانش‌آموز معتبر نیست.", 403);
      return found;
    };
    const overview = () => buildOverview(dataset);

    let calculations;
    if (feature === "averages") {
      if (user.role === "student") {
        const s = needStudent(params.studentCode || selfCode);
        calculations = { kind: "student", ...analyzeStudent(dataset, s.code) };
      } else if (params.studentCode) {
        const s = needStudent(params.studentCode);
        calculations = { kind: "student", ...analyzeStudent(dataset, s.code) };
      } else if (params.className) {
        const c = needClass(params.className);
        calculations = slimClassForAverages(analyzeClass(dataset, c));
      } else {
        const o = overview();
        calculations = {
          kind: "overview",
          overall: o.overall,
          subjectAverages: o.subjectAverages,
          classSummaries: o.classSummaries.map((c) => ({
            name: c.name,
            average: c.average,
            studentCount: c.studentCount,
            withGrades: c.withGrades,
            highest: c.highest,
            lowest: c.lowest,
            diffFromSchool: c.diffFromSchool,
          })),
          subjectsWithoutGrades: o.subjectsWithoutGrades,
          classesWithoutGrades: o.classesWithoutGrades,
        };
      }
    } else if (feature === "student") {
      const s = needStudent(params.studentCode || (user.role === "student" ? selfCode : ""));
      calculations = { kind: "student", ...analyzeStudent(dataset, s.code) };
    } else if (feature === "class") {
      const name = params.className || (dataset.classes.length === 1 ? dataset.classes[0] : "");
      const c = needClass(name);
      calculations = { kind: "class", ...analyzeClass(dataset, c) };
    } else if (feature === "strengths") {
      if (params.studentCode || user.role === "student") {
        const s = needStudent(params.studentCode || selfCode);
        const a = analyzeStudent(dataset, s.code);
        calculations = {
          kind: "student",
          student: a.student,
          overall: a.overall,
          classAverage: a.classAverage,
          diffFromClass: a.diffFromClass,
          subjectRows: a.subjectRows,
          strengths: a.strengths,
          weaknesses: a.weaknesses,
          strongestSubject: a.strongestSubject,
          weakestSubject: a.weakestSubject,
          missing: a.missing,
        };
      } else if (params.className) {
        const c = needClass(params.className);
        const a = analyzeClass(dataset, c);
        calculations = {
          kind: "class",
          className: a.className,
          overall: a.overall,
          subjectRows: a.subjectRows,
          subjectStrengths: a.subjectStrengths,
          subjectWeaknesses: a.subjectWeaknesses,
          supportStudents: a.supportStudents,
          missing: a.missing,
        };
      } else {
        const o = overview();
        calculations = {
          kind: "overview",
          overall: o.overall,
          subjectAverages: o.subjectAverages,
          classSummaries: o.classSummaries.map((c) => ({
            name: c.name,
            average: c.average,
            subjectStrengths: c.subjectStrengths,
            subjectWeaknesses: c.subjectWeaknesses,
            supportCount: c.supportCount,
            trend: c.trend,
          })),
          supportStudents: o.supportStudents,
          subjectsWithoutGrades: o.subjectsWithoutGrades,
        };
      }
    } else if (feature === "progress") {
      if (params.studentCode || user.role === "student") {
        const s = needStudent(params.studentCode || selfCode);
        const a = analyzeStudent(dataset, s.code);
        calculations = {
          kind: "student",
          student: a.student,
          overall: a.overall,
          classAverage: a.classAverage,
          diffFromClass: a.diffFromClass,
          rankInClass: a.rankInClass,
          subjectRows: a.subjectRows,
          trend: a.trend,
          subjectTrends: a.subjectTrends,
          examAverages: a.examAverages,
          strengths: a.strengths,
          weaknesses: a.weaknesses,
          missing: a.missing,
        };
      } else {
        const name = params.className || (dataset.classes.length === 1 ? dataset.classes[0] : "");
        const c = needClass(name);
        const a = analyzeClass(dataset, c);
        calculations = {
          kind: "class",
          className: a.className,
          overall: a.overall,
          trend: a.trend,
          examAverages: a.examAverages,
          subjectRows: a.subjectRows,
          missing: a.missing,
        };
      }
    } else if (feature === "compare") {
      if (params.compareClass) {
        const a = needClass(params.className);
        const b = needClass(params.compareClass);
        if (classKey(a) === classKey(b)) throw httpError("برای مقایسه، دو کلاس متفاوت انتخاب کنید.", 400);
        calculations = { kind: "classes", ...compareClasses(dataset, a, b) };
      } else if (params.compareStudent) {
        const a = needStudent(params.studentCode);
        const b = needStudent(params.compareStudent);
        if (a.code === b.code) throw httpError("برای مقایسه، دو دانش‌آموز متفاوت انتخاب کنید.", 400);
        calculations = { kind: "students", ...compareStudents(dataset, a.code, b.code) };
      } else {
        throw httpError("دو کلاس یا دو دانش‌آموز را برای مقایسه انتخاب کنید.", 400);
      }
    } else if (feature === "recommendations") {
      if (params.studentCode || user.role === "student") {
        const s = needStudent(params.studentCode || selfCode);
        const a = analyzeStudent(dataset, s.code);
        calculations = {
          kind: "student",
          student: a.student,
          overall: a.overall,
          classAverage: a.classAverage,
          diffFromClass: a.diffFromClass,
          subjectRows: a.subjectRows,
          strengths: a.strengths,
          weaknesses: a.weaknesses,
          trend: a.trend,
          missing: a.missing,
        };
      } else if (params.className) {
        const c = needClass(params.className);
        const a = analyzeClass(dataset, c);
        calculations = {
          kind: "class",
          className: a.className,
          overall: a.overall,
          subjectRows: a.subjectRows,
          subjectWeaknesses: a.subjectWeaknesses,
          supportStudents: a.supportStudents,
          studentsWithoutGrades: a.studentsWithoutGrades,
          trend: a.trend,
          missing: a.missing,
        };
      } else {
        const o = overview();
        calculations = {
          kind: "overview",
          overall: o.overall,
          subjectAverages: o.subjectAverages,
          classSummaries: o.classSummaries.map((c) => ({
            name: c.name,
            average: c.average,
            studentCount: c.studentCount,
            withGrades: c.withGrades,
            subjectWeaknesses: c.subjectWeaknesses,
            supportCount: c.supportCount,
          })),
          supportStudents: o.supportStudents,
          studentsWithoutGrades: o.studentsWithoutGrades,
          subjectsWithoutGrades: o.subjectsWithoutGrades,
        };
      }
    } else if (feature === "ask") {
      const o = overview();
      if (user.role === "student") {
        const a = analyzeStudent(dataset, selfCode);
        calculations = {
          kind: "ask",
          selfAnalysis: a,
          classAverage: a.classAverage,
          classGradeCount: a.classGradeCount,
        };
      } else {
        calculations = { ...schoolSnapshot(o), kind: "ask" };
      }
    }

    const prompt =
      feature === "ask"
        ? buildAskPrompt({ question, snapshot: calculations, role: user.role })
        : buildReportPrompt({ feature, calculations, role: user.role });

    const apiKey = String(env.IRANROUTER_API_KEY || "").trim();
    if (!apiKey) {
      return json({ ok: true, feature, calculations, report: null, aiAvailable: false, notice: AI_UNAVAILABLE_NOTICE });
    }

    const userKey = user.role === "student" ? "student:" + user.studentId : "email:" + String(user.email || "").toLowerCase();
    const userLimit = checkRateLimit("u:" + userKey, RATE_LIMIT.perUser);
    const globalLimit = checkRateLimit("global", RATE_LIMIT.global);
    if (!userLimit.allowed || !globalLimit.allowed) {
      return json({
        ok: true,
        feature,
        calculations,
        report: null,
        aiAvailable: true,
        rateLimited: true,
        notice: "محدودیت تعداد درخواست‌های هوش مصنوعی؛ لطفاً چند دقیقه بعد دوباره تلاش کنید.",
      });
    }

    try {
      const result = await generateGeminiReport({
        apiKey,
        model: String(env.IRANROUTER_MODEL || "openai/gpt-4o-mini").trim(),
        system: SYSTEM_PROMPT,
        userPrompt: prompt,
      });
      return json({ ok: true, feature, calculations, report: result.text, aiAvailable: true, model: result.model });
    } catch (error) {
      const ge = error instanceof GeminiError ? error : new GeminiError("خطا در دریافت پاسخ هوش مصنوعی.", 502, "AI_ERROR");
      return json({
        ok: true,
        feature,
        calculations,
        report: null,
        aiAvailable: true,
        aiError: ge.message,
        aiErrorCode: ge.code,
      });
    }
  } catch (error) {
    if (error?.status === 429) return bad("سرویس Airtable موقتاً محدود شده است؛ چند لحظه بعد دوباره تلاش کنید.", 503);
    const status = error?.status >= 400 && error.status < 500 ? error.status : 500;
    return bad(error?.message || "خطای داخلی سرور در بخش هوش مصنوعی.", status);
  }
}
