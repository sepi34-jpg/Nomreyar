// خواندن داده‌های واقعی از Airtable با اعمال دقیق دسترسی‌های مدیر، معلم و دانش‌آموز
import { classKey, normalizeGrades } from "./analytics.js";

const VALID_STATUSES = ["معتبر", "اصلاح‌شده"];

export function httpError(message, status = 400, code = "") {
  const error = new Error(message);
  error.status = status;
  if (code) error.code = code;
  return error;
}

export async function loadScopedData(env, user, h) {
  const { all, fields, choice, clean, T } = h;
  const role = user?.role;
  if (!["admin", "teacher", "student"].includes(role)) throw httpError("نقش این حساب برای بخش هوش مصنوعی مجاز نیست.", 403);

  const [classRows, subjectRows, studentRows, gradeRows] = await Promise.all([
    all(T.classes, env),
    all(T.subjects, env),
    all(T.students, env),
    all(T.grades, env),
  ]);

  const activeClasses = [
    ...new Set(
      classRows
        .filter((r) => fields(r).Active !== false)
        .map((r) => clean(fields(r)["Class Name"]))
        .filter(Boolean)
    ),
  ];

  const activeSubjects = subjectRows
    .filter((r) => fields(r).Active === true && choice(fields(r).Category) !== "درس تکمیلی")
    .map((r) => ({
      name: clean(fields(r)["Subject Name"]),
      category: choice(fields(r).Category),
      parentSubject: clean(fields(r)["Parent Subject"]),
    }))
    .filter((s) => s.name);

  const validGrades = [];
  for (const r of gradeRows) {
    const x = fields(r);
    if (!VALID_STATUSES.includes(choice(x.Status))) continue;
    validGrades.push({
      studentCode: clean(x["Student Code"]),
      studentName: clean(x["Student Name"]),
      className: clean(x["Class Name"]),
      subject: clean(x.Subject),
      scienceBranch: choice(x["Science Branch"]),
      assessmentType: choice(x["Assessment Type"]),
      examName: clean(x["Exam Name"]),
      examDate: x["Exam Date"] || "",
      recordedAt: x["Recorded At"] || "",
      score: Number(x.Score),
      coefficient: Number(x.Coefficient) || 1,
    });
  }

  const activeStudents = studentRows
    .filter((r) => fields(r).Active !== false)
    .map((r) => {
      const x = fields(r);
      return {
        code: clean(x["Student Code"]),
        name: [x["First Name"], x["Last Name"]].filter(Boolean).join(" ").trim(),
        className: clean(x["Class Name"]),
      };
    })
    .filter((s) => s.code);

  if (role === "admin") {
    const classKeys = new Set(activeClasses.map(classKey));
    return {
      role,
      classes: activeClasses,
      subjects: activeSubjects,
      students: activeStudents.filter((s) => classKeys.has(classKey(s.className))),
      grades: normalizeGrades(validGrades.filter((g) => classKeys.has(classKey(g.className)))),
    };
  }

  if (role === "teacher") {
    const teachers = await all(T.teachers, env);
    const email = String(user.email || "").toLowerCase();
    const record = teachers.find((r) => clean(fields(r).Email).toLowerCase() === email && fields(r).Active !== false);
    if (!record) throw httpError("دسترسی این حساب معلم فعال نیست.", 403);
    const tf = fields(record);
    const allowedClasses = Array.isArray(tf["Allowed Classes"]) ? tf["Allowed Classes"].map(choice) : [];
    const allowedSubjects = clean(tf["Allowed Subjects"]).split(/[،,]/).map((x) => x.trim()).filter(Boolean);
    const classes = activeClasses.filter((c) => allowedClasses.includes(c));
    const subjects = activeSubjects.filter((s) => allowedSubjects.includes(s.name));
    const classKeys = new Set(classes.map(classKey));
    const subjectSet = new Set(subjects.map((s) => s.name));
    return {
      role,
      classes,
      subjects,
      students: activeStudents.filter((s) => classKeys.has(classKey(s.className))),
      grades: normalizeGrades(
        validGrades.filter((g) => classKeys.has(classKey(g.className)) && subjectSet.has(g.subject))
      ),
    };
  }

  // دانش‌آموز: فقط رکورد خودش و نمرات کلاس خودش برای محاسبه میانگین‌های تجمعی؛ هیچ نام یا کد دانش‌آموز دیگری برگردانده نمی‌شود.
  const studentRow = studentRows.find(
    (r) =>
      r.id === user.studentId &&
      clean(fields(r)["Student Code"]) === String(user.studentCode || "") &&
      fields(r).Active !== false
  );
  if (!studentRow) throw httpError("حساب دانش‌آموز پیدا نشد یا غیرفعال شده است.", 401);
  const sf = fields(studentRow);
  const code = clean(sf["Student Code"]);
  const rawClass = clean(sf["Class Name"]);
  const self = {
    code,
    name: [sf["First Name"], sf["Last Name"]].filter(Boolean).join(" ").trim(),
    className: rawClass,
  };
  const canonicalClass = activeClasses.find((c) => classKey(c) === classKey(rawClass)) || rawClass;
  const classGrades = validGrades.filter((g) => classKey(g.className) === classKey(rawClass));
  return {
    role,
    classes: canonicalClass ? [canonicalClass] : [],
    subjects: activeSubjects,
    students: [self],
    grades: normalizeGrades(classGrades),
  };
}
