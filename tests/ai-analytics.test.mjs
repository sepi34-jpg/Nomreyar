import test from "node:test";
import assert from "node:assert/strict";
import {
  calcAverage,
  analyzeStudent,
  analyzeClass,
  buildOverview,
  compareClasses,
  compareStudents,
  buildTrend,
  round2,
} from "../ai/analytics.js";

const students = [
  { code: "10001", name: "علی احمدی", className: "خیام" },
  { code: "10002", name: "رضا رضایی", className: "خیام" },
  { code: "10003", name: "سارا کریمی", className: "خیام" },
  { code: "10004", name: "مریم مرادی", className: "خیام" },
  { code: "20001", name: "حسین حسینی", className: "فارسی" },
  { code: "20002", name: "زهرا زارعی", className: "فارسی" },
];

const grades = [
  // علی: ریاضی 18 و 16 با ضریب 1، علوم 14 با ضریب 2
  { studentCode: "10001", studentName: "علی احمدی", className: "خیام", subject: "ریاضی", examName: "میان‌ترم", examDate: "2026-10-01", score: 18, coefficient: 1 },
  { studentCode: "10001", studentName: "علی احمدی", className: "خیام", subject: "ریاضی", examName: "پایانی", examDate: "2026-11-01", score: 16, coefficient: 1 },
  { studentCode: "10001", studentName: "علی احمدی", className: "خیام", subject: "علوم تجربی", examName: "میان‌ترم", examDate: "2026-10-05", score: 14, coefficient: 2 },
  // رضا: ریاضی 10 ، علوم 8 ، فارسی 12
  { studentCode: "10002", studentName: "رضا رضایی", className: "خیام", subject: "ریاضی", examName: "میان‌ترم", examDate: "2026-10-01", score: 10, coefficient: 1 },
  { studentCode: "10002", studentName: "رضا رضایی", className: "خیام", subject: "علوم تجربی", examName: "میان‌ترم", examDate: "2026-10-05", score: 8, coefficient: 2 },
  { studentCode: "10002", studentName: "رضا رضایی", className: "خیام", subject: "فارسی", examName: "میان‌ترم", examDate: "2026-10-03", score: 12, coefficient: 1 },
  // سارا: ریاضی 20، علوم 19
  { studentCode: "10003", studentName: "سارا کریمی", className: "خیام", subject: "ریاضی", examName: "میان‌ترم", examDate: "2026-10-01", score: 20, coefficient: 1 },
  { studentCode: "10003", studentName: "سارا کریمی", className: "خیام", subject: "علوم تجربی", examName: "میان‌ترم", examDate: "2026-10-05", score: 19, coefficient: 2 },
  // مریم: بدون نمره (نباید صفر حساب شود)
  // فارسی: حسین 15 ریاضی، زهرا 5 ریاضی
  { studentCode: "20001", studentName: "حسین حسینی", className: "فارسی", subject: "ریاضی", examName: "میان‌ترم", examDate: "2026-10-01", score: 15, coefficient: 1 },
  { studentCode: "20002", studentName: "زهرا زارعی", className: "فارسی", subject: "ریاضی", examName: "میان‌ترم", examDate: "2026-10-01", score: 5, coefficient: 1 },
];

const dataset = {
  role: "admin",
  classes: ["خیام", "فارسی"],
  subjects: [{ name: "ریاضی" }, { name: "علوم تجربی" }, { name: "فارسی" }, { name: "عربی" }],
  students,
  grades,
};

test("میانگین وزنی دقیق و نادیده‌گرفتن نمره نامعتبر", () => {
  const r = calcAverage([
    { score: 18, coefficient: 2 },
    { score: 14, coefficient: 1 },
  ]);
  assert.equal(round2(r.average), 16.67);
  assert.equal(r.count, 2);
  assert.equal(r.weight, 3);

  const empty = calcAverage([]);
  assert.equal(empty.average, null);
  assert.equal(empty.count, 0);

  const ignored = calcAverage([
    { score: 20, coefficient: 1 },
    { score: 25, coefficient: 1 },
    { score: -1, coefficient: 1 },
    { score: "abc", coefficient: 1 },
  ]);
  assert.equal(ignored.average, 20);
  assert.equal(ignored.count, 1);
});

test("نمره ثبت‌نشده هرگز صفر حساب نمی‌شود", () => {
  const a = analyzeStudent(dataset, "10004");
  assert.notEqual(a, null);
  assert.equal(a.overall.average, null);
  assert.equal(a.overall.count, 0);
  assert.equal(a.overall.status.code, "no_grades");
  assert.ok(a.missing.some((m) => m.includes("هیچ نمره معتبری")));

  const cls = analyzeClass(dataset, "خیام");
  // میانگین کلاس فقط از ۳ دانش‌آموز دارای نمره: ریاضی(18,16,10,20) علوم(14 با ضریب ۲، 8 با ضریب ۲، 19 با ضریب ۲) فارسی(12)
  const expectedSum = 18 + 16 + 10 + 20 + 14 * 2 + 8 * 2 + 19 * 2 + 12;
  const expectedWeight = 1 + 1 + 1 + 1 + 2 + 2 + 2 + 1;
  assert.equal(cls.overall.average, round2(expectedSum / expectedWeight));
  assert.equal(cls.withGrades, 3);
  assert.equal(cls.studentsWithoutGrades.length, 1);
  assert.equal(cls.studentsWithoutGrades[0].name, "مریم مرادی");
});

test("تحلیل فردی: میانگین درس‌ها، تفاوت با کلاس، رتبه و نقاط قوت/ضعف", () => {
  const a = analyzeStudent(dataset, "10001");
  // علی: (18+16+14*2)/4 = 15.5
  assert.equal(a.overall.average, 15.5);
  const math = a.subjectRows.find((r) => r.subject === "ریاضی");
  assert.equal(math.average, 17);
  // میانگین ریاضی کلاس خیام: (18+16+10+20)/4 = 16
  assert.equal(math.classAverage, 16);
  assert.equal(math.diffFromClass, 1);
  const science = a.subjectRows.find((r) => r.subject === "علوم تجربی");
  assert.equal(science.average, 14);
  // علوم کلاس: (14*2 + 8*2 + 19*2)/6 = 13.67
  assert.equal(science.classAverage, 13.67);
  assert.equal(a.rankInClass.rank, 2);
  assert.equal(a.rankInClass.of, 3);
  assert.ok(a.strengths.some((s) => s.subject === "ریاضی"));
  assert.ok(a.subjectsWithoutGrades.includes("فارسی"));
  assert.ok(a.subjectsWithoutGrades.includes("عربی"));
});

test("روند پیشرفت بر اساس تاریخ آزمون و بدون تاریخ", () => {
  const t = buildTrend(grades.filter((g) => g.studentCode === "10001"));
  assert.equal(t.points.length, 3);
  assert.equal(t.points[0].average, 18); // 2026-10-01: ریاضی 18
  assert.equal(t.points[1].average, 14); // 2026-10-05: علوم تجربی 14
  assert.equal(t.points[2].average, 16); // 2026-11-01: ریاضی 16
  // روند کلی علی: اولین تاریخ 18 → آخرین تاریخ 16 = -2
  assert.equal(t.change, -2);
  assert.equal(t.direction, "declining");

  const upward = buildTrend([
    { examDate: "2026-09-01", score: 10, coefficient: 1 },
    { examDate: "2026-10-01", score: 15, coefficient: 1 },
    { examDate: "2026-11-01", score: 18, coefficient: 1 },
  ]);
  assert.equal(upward.change, 8);
  assert.equal(upward.direction, "improving");

  const undated = buildTrend([{ examDate: "", score: 12, coefficient: 1 }]);
  assert.equal(undated.points.length, 0);
  assert.equal(undated.undatedCount, 1);
  assert.equal(undated.direction, "insufficient");
});

test("میانگین درس‌ها و بالاترین/پایین‌ترین میانگین کلاس", () => {
  const cls = analyzeClass(dataset, "خیام");
  const math = cls.subjectRows.find((r) => r.subject === "ریاضی");
  assert.equal(math.average, 16);
  assert.equal(cls.highest.name, "سارا کریمی");
  assert.equal(cls.highest.average, round2((20 + 19 * 2) / 3));
  assert.equal(cls.lowest.name, "رضا رضایی");
  // رضا: (10 + 8*2 + 12)/4 = 9.5
  assert.equal(cls.lowest.average, 9.5);
  assert.ok(cls.supportStudents.some((s) => s.name === "رضا رضایی"));
  assert.ok(cls.subjectStrengths.some((r) => r.subject === "ریاضی"));
  assert.ok(cls.subjectWeaknesses.some((r) => r.subject === "علوم تجربی"));
});

test("داشبورد کلی: دانش‌آموزان بدون نمره و نیازمند حمایت", () => {
  const o = buildOverview(dataset);
  assert.equal(o.overall.studentCount, 6);
  assert.equal(o.studentsWithoutGrades.length, 1);
  assert.equal(o.studentsWithoutGrades[0].code, "10004");
  assert.ok(o.supportStudents.some((s) => s.code === "10002"));
  assert.equal(o.subjectAverages.find((s) => s.subject === "ریاضی").average, round2((18 + 16 + 10 + 20 + 15 + 5) / 6));
  assert.ok(o.subjectsWithoutGrades.includes("عربی"));
  assert.deepEqual(o.classesWithoutGrades, []);

  const studentOverview = buildOverview({
    ...dataset,
    role: "student",
    classes: ["خیام"],
    students: [students[0]],
    grades: grades.filter((g) => g.className === "خیام"),
  });
  assert.equal(studentOverview.supportStudents.length, 0);
  assert.equal(studentOverview.topStudents.length, 0);
  assert.equal(studentOverview.selfAnalysis.student.code, "10001");
  assert.ok(!JSON.stringify(studentOverview).includes("رضا رضایی"));
});

test("مقایسه دو کلاس و دو دانش‌آموز", () => {
  const cc = compareClasses(dataset, "خیام", "فارسی");
  assert.equal(cc.classA.name, "خیام");
  assert.equal(cc.classB.name, "فارسی");
  assert.equal(cc.classB.average, 10);
  assert.equal(cc.diffOverall, round2(cc.classA.average - 10));
  assert.equal(cc.strongerClass, "خیام");
  assert.ok(cc.subjectComparison.some((r) => r.subject === "ریاضی"));

  const cs = compareStudents(dataset, "10001", "10002");
  assert.equal(cs.studentA.name, "علی احمدی");
  assert.equal(cs.studentB.average, 9.5);
  assert.equal(cs.diffOverall, 6);
  assert.equal(cs.strongerStudent, "علی احمدی");
  assert.ok(cs.subjectComparison.some((r) => r.subject === "فارسی" && r.studentA === null && r.studentB === 12));
});
