// موتور محاسبات دقیق عملکرد تحصیلی (بدون هیچ محاسبه‌ای توسط هوش مصنوعی)
// همه میانگین‌ها وزنی هستند: مجموع (نمره × ضریب) تقسیم بر مجموع ضریب‌ها.
// نمره ثبت‌نشده یا نامعتبر هرگز صفر در نظر گرفته نمی‌شود و از میانگین کنار می‌رود.

export const round2 = (n) =>
  typeof n === "number" && Number.isFinite(n) ? Math.round((n + Number.EPSILON) * 100) / 100 : null;

export const classKey = (value) =>
  String(value ?? "")
    .normalize("NFKC")
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^هشتم\s+/, "")
    .toLowerCase();

export const isDateKey = (value) => /^\d{4}-\d{2}-\d{2}$/.test(String(value ?? ""));

export function normalizeGrade(raw) {
  const score = Number(raw.score);
  if (!Number.isFinite(score) || score < 0 || score > 20) return null;
  const coef = Number(raw.coefficient);
  return {
    studentCode: String(raw.studentCode ?? "").trim(),
    studentName: String(raw.studentName ?? "").trim(),
    className: String(raw.className ?? "").trim(),
    subject: String(raw.subject ?? "").trim(),
    scienceBranch: String(raw.scienceBranch ?? "").trim(),
    assessmentType: String(raw.assessmentType ?? "").trim(),
    examName: String(raw.examName ?? "").trim(),
    examDate: String(raw.examDate ?? "").trim(),
    score,
    coefficient: Number.isFinite(coef) && coef > 0 ? coef : 1,
  };
}

export function normalizeGrades(grades = []) {
  const out = [];
  for (const g of grades || []) {
    const n = normalizeGrade(g);
    if (n) out.push(n);
  }
  return out;
}

// میانگین وزنی؛ اگر نمره‌ای نباشد null برمی‌گردد (نه صفر)
export function calcAverage(items = []) {
  let sum = 0;
  let weight = 0;
  let count = 0;
  for (const g of items || []) {
    const score = Number(g?.score);
    if (!Number.isFinite(score) || score < 0 || score > 20) continue;
    const rawCoef = Number(g?.coefficient);
    const coef = Number.isFinite(rawCoef) && rawCoef > 0 ? rawCoef : 1;
    sum += score * coef;
    weight += coef;
    count += 1;
  }
  return { average: weight > 0 ? sum / weight : null, rounded: weight > 0 ? round2(sum / weight) : null, count, weight };
}

export function mean(values = []) {
  const valid = values.filter((v) => typeof v === "number" && Number.isFinite(v));
  return valid.length ? round2(valid.reduce((a, b) => a + b, 0) / valid.length) : null;
}

function groupBy(items, keyFn) {
  const map = new Map();
  for (const item of items) {
    const key = keyFn(item);
    if (key === null || key === undefined) continue;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(item);
  }
  return map;
}

const DIFF_DIRECTION = {
  improving: "بهبود",
  declining: "افت",
  stable: "تقریباً ثابت",
  insufficient: "داده کافی برای مقایسه زمانی نیست",
};

// روند زمانی بر اساس تاریخ آزمون؛ نمره‌های بدون تاریخ در میانگین کل می‌مانند ولی در روند زمانی نمی‌آیند.
export function buildTrend(grades = []) {
  const list = normalizeGrades(grades);
  const dated = list.filter((g) => isDateKey(g.examDate));
  const undatedCount = list.length - dated.length;
  const byDate = groupBy(dated, (g) => g.examDate);
  const dates = [...byDate.keys()].sort();
  const points = dates.map((date) => {
    const dayAvg = calcAverage(byDate.get(date));
    const cumulativeAvg = calcAverage(dated.filter((g) => g.examDate <= date));
    return {
      date,
      average: dayAvg.rounded,
      cumulativeAverage: cumulativeAvg.rounded,
      count: dayAvg.count,
    };
  });
  const first = points[0]?.average ?? null;
  const last = points.length ? points[points.length - 1].average : null;
  const change = points.length >= 2 && first !== null && last !== null ? round2(last - first) : null;
  const cumulativeChange =
    points.length >= 2 ? round2(points[points.length - 1].cumulativeAverage - points[0].cumulativeAverage) : null;
  const direction = change === null ? "insufficient" : change > 0.3 ? "improving" : change < -0.3 ? "declining" : "stable";
  return {
    points,
    change,
    cumulativeChange,
    direction,
    directionLabel: DIFF_DIRECTION[direction],
    datedCount: dated.length,
    undatedCount,
  };
}

function statusFor(average, classAverage) {
  if (average === null) return { code: "no_grades", label: "بدون نمره ثبت‌شده" };
  if (average < 10) return { code: "critical", label: "نیازمند حمایت جدی" };
  if (average < 12) return { code: "needs_support", label: "نیازمند حمایت آموزشی" };
  if (classAverage !== null && classAverage - average >= 2.5) return { code: "below_class", label: "پایین‌تر از میانگین کلاس" };
  if (average >= 17) return { code: "excellent", label: "عملکرد عالی" };
  if (average >= 15) return { code: "good", label: "عملکرد خوب" };
  return { code: "average", label: "عملکرد متوسط" };
}

function pickStrengthsWeaknesses(subjectRows, overallAverage) {
  const withAvg = subjectRows.filter((r) => r.average !== null);
  const relativeToClass = (r) => (r.classAverage === null ? 0 : r.average - r.classAverage);
  const strengths = withAvg
    .filter(
      (r) =>
        r.average >= 16 ||
        relativeToClass(r) >= 0.5 ||
        (overallAverage !== null && r.average - overallAverage >= 0.75)
    )
    .sort((a, b) => relativeToClass(b) - relativeToClass(a) || b.average - a.average)
    .slice(0, 4);
  const weaknesses = withAvg
    .filter(
      (r) =>
        r.average < 12 ||
        relativeToClass(r) <= -0.5 ||
        (overallAverage !== null && r.average - overallAverage <= -0.75)
    )
    .sort((a, b) => a.average - b.average || relativeToClass(a) - relativeToClass(b))
    .slice(0, 4);
  const sorted = withAvg.slice().sort((a, b) => b.average - a.average);
  return {
    strengths,
    weaknesses,
    strongestSubject: sorted[0] || null,
    weakestSubject: sorted.length ? sorted[sorted.length - 1] : null,
  };
}

function rankFromGrades(allGrades, studentCode) {
  const byStudent = groupBy(allGrades, (g) => g.studentCode);
  const rows = [];
  for (const [code, list] of byStudent) {
    const avg = calcAverage(list);
    if (avg.average !== null) rows.push({ code, average: avg.average });
  }
  const sorted = rows.sort((a, b) => b.average - a.average);
  const index = sorted.findIndex((r) => r.code === studentCode);
  return index < 0 ? null : { rank: index + 1, of: sorted.length };
}

export function findStudent(dataset, studentCode) {
  const code = String(studentCode ?? "").trim();
  return (dataset.students || []).find((s) => s.code === code) || null;
}

export function analyzeStudent(dataset, studentCode) {
  const student = findStudent(dataset, studentCode);
  if (!student) return null;
  const grades = normalizeGrades(dataset.grades);
  const key = classKey(student.className);
  const myGrades = grades.filter((g) => g.studentCode === student.code);
  const classGrades = grades.filter((g) => classKey(g.className) === key);
  const overall = calcAverage(myGrades);
  const classOverall = calcAverage(classGrades);

  const subjectNames = [...new Set(myGrades.map((g) => g.subject).filter(Boolean))];
  const subjectRows = subjectNames.map((subject) => {
    const mine = myGrades.filter((g) => g.subject === subject);
    const cls = classGrades.filter((g) => g.subject === subject);
    const avg = calcAverage(mine);
    const classAvg = calcAverage(cls);
    return {
      subject,
      average: avg.rounded,
      count: avg.count,
      weight: round2(avg.weight),
      classAverage: classAvg.rounded,
      diffFromClass:
        avg.average !== null && classAvg.average !== null ? round2(avg.average - classAvg.average) : null,
    };
  });
  const overallAverage = overall.rounded;
  const classAverage = classOverall.rounded;
  const { strengths, weaknesses, strongestSubject, weakestSubject } = pickStrengthsWeaknesses(subjectRows, overallAverage);

  const trend = buildTrend(myGrades);
  const subjectTrends = subjectNames
    .map((subject) => {
      const t = buildTrend(myGrades.filter((g) => g.subject === subject));
      return t.points.length >= 2
        ? { subject, change: t.change, direction: t.direction, directionLabel: t.directionLabel, points: t.points }
        : null;
    })
    .filter(Boolean);

  const examAverages = myGrades
    .slice()
    .sort((a, b) => String(a.examDate).localeCompare(String(b.examDate)) || String(a.examName).localeCompare(String(b.examName), "fa"))
    .map((g) => ({
      examName: g.examName,
      subject: g.subject,
      assessmentType: g.assessmentType,
      examDate: g.examDate,
      score: g.score,
      coefficient: g.coefficient,
      scienceBranch: g.scienceBranch,
    }));

  const activeSubjects = (dataset.subjects || []).map((s) => (typeof s === "string" ? s : s.name)).filter(Boolean);
  const subjectsWithoutGrades = activeSubjects.filter((name) => !subjectNames.includes(name));
  const missing = [];
  if (!myGrades.length) missing.push("برای این دانش‌آموز هیچ نمره معتبری ثبت نشده است.");
  if (trend.undatedCount > 0) missing.push(trend.undatedCount + " نمره بدون تاریخ آزمون ثبت شده و در روند زمانی لحاظ نشده است.");
  if (trend.points.length === 1) missing.push("برای بررسی روند پیشرفت، نمره‌های تاریخ‌دار بیشتری لازم است.");
  if (subjectsWithoutGrades.length) missing.push("در این درس‌ها نمره‌ای برای دانش‌آموز ثبت نشده است: " + subjectsWithoutGrades.join("، "));

  return {
    student: { code: student.code, name: student.name, className: student.className },
    overall: {
      average: overallAverage,
      count: overall.count,
      weight: round2(overall.weight),
      status: statusFor(overall.average, classOverall.average),
    },
    classAverage,
    classGradeCount: classOverall.count,
    diffFromClass: overall.average !== null && classOverall.average !== null ? round2(overall.average - classOverall.average) : null,
    rankInClass: rankFromGrades(classGrades, student.code),
    subjectRows,
    examAverages,
    strengths,
    weaknesses,
    strongestSubject,
    weakestSubject,
    trend,
    subjectTrends,
    subjectsWithoutGrades,
    missing,
  };
}

export function analyzeClass(dataset, className) {
  const classes = (dataset.classes || []).map((c) => (typeof c === "string" ? c : c.name));
  const key = classKey(className);
  const canonical = classes.find((c) => classKey(c) === key);
  if (!canonical) return null;
  const grades = normalizeGrades(dataset.grades);
  const classGrades = grades.filter((g) => classKey(g.className) === key);
  const classStudents = (dataset.students || []).filter((s) => classKey(s.className) === key);
  const overall = calcAverage(classGrades);

  const allRows = classStudents.map((s) => {
    const mine = classGrades.filter((g) => g.studentCode === s.code);
    const avg = calcAverage(mine);
    return {
      code: s.code,
      name: s.name,
      average: avg.rounded,
      gradeCount: avg.count,
      diffFromClass:
        avg.average !== null && overall.average !== null ? round2(avg.average - overall.average) : null,
      status: statusFor(avg.average, overall.average),
    };
  });
  const withGrades = allRows.filter((r) => r.average !== null).sort((a, b) => b.average - a.average);
  withGrades.forEach((r, i) => {
    r.rank = i + 1;
  });
  const withoutGrades = allRows.filter((r) => r.average === null);
  const studentRows = [...withGrades, ...withoutGrades];

  const subjectNames = [...new Set([...classGrades.map((g) => g.subject), ...(dataset.subjects || []).map((s) => (typeof s === "string" ? s : s.name))])].filter(Boolean);
  const subjectRows = subjectNames
    .map((subject) => {
      const list = classGrades.filter((g) => g.subject === subject);
      if (!list.length) return null;
      const avg = calcAverage(list);
      const codesWithGrade = new Set(list.map((g) => g.studentCode));
      return {
        subject,
        average: avg.rounded,
        count: avg.count,
        coveredStudents: codesWithGrade.size,
        coverage: classStudents.length ? round2((codesWithGrade.size / classStudents.length) * 100) : null,
        diffFromClass: overall.average !== null && avg.average !== null ? round2(avg.average - overall.average) : null,
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.average - a.average);
  const subjectsWithoutGrades = subjectNames.filter((name) => !classGrades.some((g) => g.subject === name));

  const subjectStrengths = subjectRows
    .filter((r) => r.average >= 15 || (r.diffFromClass !== null && r.diffFromClass >= 0.5))
    .slice(0, 5);
  const subjectWeaknesses = subjectRows
    .filter((r) => r.average < 12 || (r.diffFromClass !== null && r.diffFromClass <= -0.5))
    .sort((a, b) => a.average - b.average)
    .slice(0, 5);

  const supportStudents = withGrades
    .filter((r) => r.average < 12 || (overall.average !== null && overall.average - r.average >= 2.5))
    .map((r) => {
      const reasons = [];
      if (r.average < 10) reasons.push("معدل کمتر از ۱۰");
      else if (r.average < 12) reasons.push("معدل کمتر از ۱۲");
      if (overall.average !== null && overall.average - r.average >= 2.5) reasons.push("فاصله زیاد از میانگین کلاس");
      return { ...r, reasons };
    })
    .sort((a, b) => a.average - b.average);

  const examMap = groupBy(classGrades, (g) => [g.examName || "بدون نام", g.subject, g.examDate || ""].join("||"));
  const examAverages = [...examMap.entries()]
    .map(([k, list]) => {
      const [examName, subject, examDate] = k.split("||");
      const avg = calcAverage(list);
      const sorted = list.slice().sort((a, b) => b.score - a.score);
      return {
        examName,
        subject,
        examDate,
        average: avg.rounded,
        count: avg.count,
        highest: sorted[0] ? { name: sorted[0].studentName, score: sorted[0].score } : null,
        lowest: sorted.length ? { name: sorted[sorted.length - 1].studentName, score: sorted[sorted.length - 1].score } : null,
      };
    })
    .sort((a, b) => String(a.examDate).localeCompare(String(b.examDate)) || String(a.examName).localeCompare(String(b.examName), "fa"));

  const trend = buildTrend(classGrades);
  const missing = [];
  if (!classGrades.length) missing.push("برای این کلاس هیچ نمره معتبری ثبت نشده است.");
  if (withoutGrades.length) missing.push(withoutGrades.length + " دانش‌آموز در این کلاس هنوز نمره‌ای ندارند.");
  if (subjectsWithoutGrades.length) missing.push("در این درس‌ها نمره‌ای ثبت نشده است: " + subjectsWithoutGrades.join("، "));
  if (trend.undatedCount > 0) missing.push(trend.undatedCount + " نمره بدون تاریخ آزمون در روند زمانی لحاظ نشده است.");

  return {
    className: canonical,
    studentCount: classStudents.length,
    withGrades: withGrades.length,
    overall: {
      average: overall.rounded,
      count: overall.count,
      status: statusFor(overall.average, null),
    },
    highest: withGrades[0] || null,
    lowest: withGrades.length ? withGrades[withGrades.length - 1] : null,
    meanStudentAverage: mean(withGrades.map((r) => r.average)),
    studentRows,
    studentsWithoutGrades: withoutGrades,
    subjectRows,
    subjectsWithoutGrades,
    subjectStrengths,
    subjectWeaknesses,
    supportStudents,
    examAverages,
    trend,
    missing,
  };
}

function studentAveragesAcross(dataset) {
  const grades = normalizeGrades(dataset.grades);
  return (dataset.students || [])
    .map((s) => {
      const avg = calcAverage(grades.filter((g) => g.studentCode === s.code));
      return { code: s.code, name: s.name, className: s.className, average: avg.rounded, gradeCount: avg.count };
    })
    .filter((r) => r.average !== null);
}

export function buildOverview(dataset) {
  const role = dataset.role || "admin";
  const classes = (dataset.classes || []).map((c) => (typeof c === "string" ? c : c.name));
  const subjectNames = (dataset.subjects || []).map((s) => (typeof s === "string" ? s : s.name)).filter(Boolean);
  const grades = normalizeGrades(dataset.grades);
  const overall = calcAverage(grades);

  const classSummaries = classes.map((name) => {
    const c = analyzeClass(dataset, name);
    if (!c) return null;
    return {
      name,
      average: c.overall.average,
      studentCount: c.studentCount,
      withGrades: c.withGrades,
      highest: c.highest ? { name: c.highest.name, average: c.highest.average } : null,
      lowest: c.lowest ? { name: c.lowest.name, average: c.lowest.average } : null,
      diffFromSchool:
        c.overall.average !== null && overall.average !== null ? round2(c.overall.average - overall.average) : null,
      subjectAverages: c.subjectRows.map((r) => ({ subject: r.subject, average: r.average, count: r.count })),
      subjectStrengths: c.subjectStrengths.map((r) => r.subject),
      subjectWeaknesses: c.subjectWeaknesses.map((r) => r.subject),
      trend: { change: c.trend.change, direction: c.trend.direction, directionLabel: c.trend.directionLabel },
      supportCount: c.supportStudents.length,
      supportStudents: role === "student" ? [] : c.supportStudents.map((s) => ({ code: s.code, name: s.name, average: s.average, reasons: s.reasons })),
      missing: c.missing,
    };
  }).filter(Boolean);

  const allSubjectAverages = subjectNames
    .map((subject) => {
      const list = grades.filter((g) => g.subject === subject);
      if (!list.length) return null;
      const avg = calcAverage(list);
      return { subject, average: avg.rounded, count: avg.count };
    })
    .filter(Boolean)
    .sort((a, b) => b.average - a.average);
  const gradeSubjects = [...new Set(grades.map((g) => g.subject).filter(Boolean))];
  const subjectsWithoutGrades = subjectNames.filter((s) => !gradeSubjects.includes(s));

  const base = {
    role,
    generatedAt: new Date().toISOString(),
    classes,
    subjects: subjectNames,
    students: (dataset.students || []).map((s) => ({ code: s.code, name: s.name, className: s.className })),
    overall: {
      average: overall.rounded,
      count: overall.count,
      studentCount: (dataset.students || []).length,
      classCount: classes.length,
    },
    subjectAverages: allSubjectAverages,
    subjectsWithoutGrades,
    classSummaries,
    classesWithoutGrades: classSummaries.filter((c) => c.average === null).map((c) => c.name),
  };

  // اطلاعات ریز دانش‌آموزان فقط برای مدیر و معلم مجاز است؛ دانش‌آموز فقط تحلیل خودش را می‌بیند.
  if (role === "student") {
    const self = dataset.students?.[0] || null;
    const selfAnalysis = self ? analyzeStudent(dataset, self.code) : null;
    const safeClassSummaries = classSummaries.map((c) => ({
      name: c.name,
      average: c.average,
      withGrades: c.withGrades,
      subjectAverages: c.subjectAverages,
      subjectStrengths: c.subjectStrengths,
      subjectWeaknesses: c.subjectWeaknesses,
      trend: c.trend,
      missing: c.missing,
    }));
    return {
      ...base,
      classSummaries: safeClassSummaries,
      classesWithoutGrades: safeClassSummaries.filter((c) => c.average === null).map((c) => c.name),
      selfAnalysis,
      studentsWithoutGrades: [],
      supportStudents: [],
      topStudents: [],
      bottomStudents: [],
    };
  }

  const averages = studentAveragesAcross(dataset).sort((a, b) => b.average - a.average);
  const studentsWithoutGrades = (dataset.students || [])
    .filter((s) => !averages.some((a) => a.code === s.code))
    .map((s) => ({ code: s.code, name: s.name, className: s.className }));
  const supportStudents = classSummaries
    .flatMap((c) => c.supportStudents.map((s) => ({ ...s, className: c.name })))
    .sort((a, b) => a.average - b.average);

  return {
    ...base,
    studentsWithoutGrades,
    supportStudents,
    topStudents: averages.slice(0, 5),
    bottomStudents: averages.slice(-5).reverse(),
    highestStudent: averages[0] || null,
    lowestStudent: averages.length ? averages[averages.length - 1] : null,
  };
}

export function compareClasses(dataset, classA, classB) {
  const A = analyzeClass(dataset, classA);
  const B = analyzeClass(dataset, classB);
  if (!A || !B) return null;
  const subjectSet = [...new Set([...A.subjectRows.map((r) => r.subject), ...B.subjectRows.map((r) => r.subject)])];
  const subjectComparison = subjectSet.map((subject) => {
    const a = A.subjectRows.find((r) => r.subject === subject);
    const b = B.subjectRows.find((r) => r.subject === subject);
    return {
      subject,
      classA: a ? a.average : null,
      classB: b ? b.average : null,
      diff: a && b && a.average !== null && b.average !== null ? round2(a.average - b.average) : null,
    };
  });
  const diffOverall =
    A.overall.average !== null && B.overall.average !== null ? round2(A.overall.average - B.overall.average) : null;
  return {
    classA: { name: A.className, average: A.overall.average, studentCount: A.studentCount, withGrades: A.withGrades, highest: A.highest?.average ?? null, lowest: A.lowest?.average ?? null, trend: A.trend },
    classB: { name: B.className, average: B.overall.average, studentCount: B.studentCount, withGrades: B.withGrades, highest: B.highest?.average ?? null, lowest: B.lowest?.average ?? null, trend: B.trend },
    diffOverall,
    strongerClass: diffOverall === null ? null : diffOverall > 0.25 ? A.className : diffOverall < -0.25 ? B.className : "برابر",
    subjectComparison,
    missing: [...new Set([...A.missing, ...B.missing])],
  };
}

export function compareStudents(dataset, codeA, codeB) {
  const A = analyzeStudent(dataset, codeA);
  const B = analyzeStudent(dataset, codeB);
  if (!A || !B) return null;
  const subjectSet = [...new Set([...A.subjectRows.map((r) => r.subject), ...B.subjectRows.map((r) => r.subject)])];
  const subjectComparison = subjectSet.map((subject) => {
    const a = A.subjectRows.find((r) => r.subject === subject);
    const b = B.subjectRows.find((r) => r.subject === subject);
    return {
      subject,
      studentA: a ? a.average : null,
      studentB: b ? b.average : null,
      diff: a && b && a.average !== null && b.average !== null ? round2(a.average - b.average) : null,
    };
  });
  const diffOverall =
    A.overall.average !== null && B.overall.average !== null ? round2(A.overall.average - B.overall.average) : null;
  const slim = (x) => ({
    code: x.student.code,
    name: x.student.name,
    className: x.student.className,
    average: x.overall.average,
    classAverage: x.classAverage,
    diffFromClass: x.diffFromClass,
    strengths: x.strengths,
    weaknesses: x.weaknesses,
    trend: x.trend,
    subjectRows: x.subjectRows,
  });
  return {
    studentA: slim(A),
    studentB: slim(B),
    diffOverall,
    strongerStudent: diffOverall === null ? null : diffOverall > 0.25 ? A.student.name : diffOverall < -0.25 ? B.student.name : "برابر",
    subjectComparison,
  };
}
