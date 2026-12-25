/* ============================================================
   بخش هوش مصنوعی نمره‌یار — داشبورد تحلیلی فارسی (RTL)
   همه اعداد از موتور محاسبات بک‌اند می‌آید؛ Gemini فقط تفسیر می‌کند.
   ============================================================ */
(function () {
  "use strict";

  var FEATURES = [
    { id: "averages", icon: "∑", label: "ماشین‌حساب هوشمند میانگین", desc: "میانگین وزنی دانش‌آموز، درس‌ها و کلاس‌ها با محاسبه دقیق سروری" },
    { id: "student", icon: "◉", label: "تحلیل فردی دانش‌آموز", desc: "بررسی کامل نمرات یک دانش‌آموز، مقایسه با کلاس و نقاط قوت و ضعف" },
    { id: "class", icon: "▦", label: "تحلیل کامل کلاس", desc: "عملکرد کلی کلاس، میانگین درس‌ها، رتبه‌بندی و دانش‌آموزان نیازمند حمایت" },
    { id: "strengths", icon: "✦", label: "نقاط قوت و ضعف تحصیلی", desc: "شناسایی درس‌های قوی و زمینه‌های نیازمند تقویت در سطح دانش‌آموز، کلاس یا مدرسه" },
    { id: "progress", icon: "↗", label: "پیگیری روند پیشرفت تحصیلی", desc: "تغییر میانگین‌ها در طول زمان بر اساس تاریخ آزمون‌ها" },
    { id: "compare", icon: "⇄", label: "مقایسه دانش‌آموزان و کلاس‌ها", desc: "مقایسه میانگین کلی و درس‌به‌درس دو کلاس یا دو دانش‌آموز" },
    { id: "recommendations", icon: "✓", label: "توصیه‌های آموزشی شخصی‌سازی‌شده", desc: "پیشنهادهای عملی و اولویت‌دار برای بهبود عملکرد تحصیلی" },
  ];

  var STUDENT_TABS = [
    { id: "student", icon: "◉", label: "تحلیل فردی من" },
    { id: "strengths", icon: "✦", label: "نقاط قوت و ضعف من" },
    { id: "progress", icon: "↗", label: "روند پیشرفت من" },
    { id: "recommendations", icon: "✓", label: "توصیه‌های آموزشی برای من" },
  ];

  var SAMPLES = [
    "کدام دانش‌آموزان به حمایت آموزشی بیشتری نیاز دارند؟",
    "میانگین کدام درس‌ها پایین‌تر است؟",
    "کلاس‌ها را از نظر میانگین عملکرد مقایسه کن.",
  ];

  var mainState = null;
  var helpers = null;

  function esc(value) {
    return helpers.esc ? helpers.esc(value) : String(value == null ? "" : value);
  }

  function num(value) {
    if (value === null || value === undefined || value === "" || !Number.isFinite(Number(value))) return "—";
    return Number(value).toFixed(2);
  }

  function signed(value) {
    if (value === null || value === undefined || !Number.isFinite(Number(value))) return "—";
    var n = Number(value);
    return (n > 0 ? "+" : "") + n.toFixed(2);
  }

  function faDate(iso) {
    if (!iso) return "—";
    try {
      if (helpers.toJalali) return helpers.toJalali(iso) || iso;
    } catch (e) {}
    return iso;
  }

  function statCard(label, value, sub) {
    return (
      '<div class="stat"><small>' +
      esc(label) +
      "</small><strong>" +
      esc(String(value)) +
      "</strong>" +
      (sub ? "<small>" + esc(String(sub)) + "</small>" : "") +
      "</div>"
    );
  }

  function barList(title, rows, emptyText) {
    var items = (rows || []).filter(function (r) {
      return r && r.value !== null && r.value !== undefined && Number.isFinite(Number(r.value));
    });
    if (!items.length) {
      return (
        '<div class="ai-block"><h4>' + esc(title) + '</h4><p class="empty">' + esc(emptyText || "داده کافی برای نمایش ثبت نشده است.") + "</p></div>"
      );
    }
    return (
      '<div class="ai-block"><h4>' +
      esc(title) +
      "</h4>" +
      items
        .map(function (r) {
          var v = Math.max(0, Math.min(20, Number(r.value)));
          var warn = Number(r.value) < 10 ? " ai-bar-warn" : "";
          return (
            '<div class="barrow"><div><span>' +
            esc(r.label) +
            (r.extra ? ' <span class="muted">· ' + esc(r.extra) + "</span>" : "") +
            "</span><strong>" +
            num(r.value) +
            '</strong></div><div class="bartrack"><div class="barfill' +
            warn +
            '" style="width:' +
            ((v / 20) * 100).toFixed(1) +
            '%"></div></div></div>'
          );
        })
        .join("") +
      "</div>"
    );
  }

  function subjectLists(strengths, weaknesses, strengthsTitle, weaknessesTitle) {
    function list(items, empty) {
      if (!items || !items.length) return '<p class="empty">' + esc(empty) + "</p>";
      return (
        "<ul class=\"ai-tag-list\">" +
        items
          .map(function (r) {
            var name = r.subject || r.name || "";
            var detail = [];
            if (r.average !== null && r.average !== undefined) detail.push("میانگین " + num(r.average));
            if (r.diffFromClass !== null && r.diffFromClass !== undefined) detail.push("تفاوت با کلاس " + signed(r.diffFromClass));
            return (
              '<li><strong>' + esc(name) + "</strong>" + (detail.length ? "<small>" + esc(detail.join(" · ")) + "</small>" : "") + "</li>"
            );
          })
          .join("") +
        "</ul>"
      );
    }
    return (
      '<div class="ai-two-col">' +
      '<div class="ai-block ai-good"><h4>✦ ' +
      esc(strengthsTitle || "نقاط قوت") +
      "</h4>" +
      list(strengths, "نقطه قوت مشخصی بر اساس داده‌های موجود شناسایی نشد.") +
      "</div>" +
      '<div class="ai-block ai-warn"><h4>◆ ' +
      esc(weaknessesTitle || "زمینه‌های نیازمند تقویت") +
      "</h4>" +
      list(weaknesses, "زمینه ضعیف مشخصی بر اساس داده‌های موجود شناسایی نشد.") +
      "</div></div>"
    );
  }

  function notesList(items, title) {
    if (!items || !items.length) return "";
    return (
      '<div class="ai-notes"><h4>' +
      esc(title || "اطلاعات ناقص و نکته‌ها") +
      "</h4><ul>" +
      items
        .map(function (x) {
          return "<li>" + esc(x) + "</li>";
        })
        .join("") +
      "</ul></div>"
    );
  }

  function simpleTable(headers, rows) {
    if (helpers.table) return helpers.table(headers, rows, "داده‌ای برای نمایش ثبت نشده است.");
    return "";
  }

  function trendBlock(title, trend) {
    if (!trend || !trend.points || !trend.points.length) {
      return '<div class="ai-block"><h4>' + esc(title) + '</h4><p class="empty">نمره تاریخ‌دار کافی برای رسم روند ثبت نشده است.</p></div>';
    }
    var rows = trend.points.map(function (p) {
      return { label: faDate(p.date), sort: p.date, value: p.average };
    });
    var summary =
      '<p class="muted">تغییر میانگین از اولین تا آخرین تاریخ: <strong>' +
      signed(trend.change) +
      "</strong> · وضعیت: <strong>" +
      esc(trend.directionLabel || "—") +
      "</strong>" +
      (trend.undatedCount ? " · " + esc(String(trend.undatedCount)) + " نمره بدون تاریخ در روند لحاظ نشد." : "") +
      "</p>";
    return '<div class="ai-block"><h4>' + esc(title) + "</h4>" + summary + (helpers.lineChart ? helpers.lineChart(title, rows) : "") + "</div>";
  }

  function reportTextHtml(text) {
    var safe = esc(String(text || ""));
    var lines = safe.split(/\r?\n/);
    var html = "";
    var inList = false;
    function inline(s) {
      return s.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
    }
    lines.forEach(function (raw) {
      var line = raw.trim();
      if (!line) {
        if (inList) {
          html += "</ul>";
          inList = false;
        }
        return;
      }
      var heading = line.match(/^#{1,4}\s*(.+)$/);
      var boldOnly = line.match(/^\*\*(.+?)\*\*:?$/);
      var bullet = line.match(/^[-•*]\s+(.+)$/) || line.match(/^[۰-۹0-9]+[\.)]\s+(.+)$/);
      if (heading || boldOnly) {
        if (inList) {
          html += "</ul>";
          inList = false;
        }
        html += "<h5>" + inline((heading && heading[1]) || (boldOnly && boldOnly[1])) + "</h5>";
      } else if (bullet) {
        if (!inList) {
          html += '<ul class="ai-report-list">';
          inList = true;
        }
        html += "<li>" + inline(bullet[1]) + "</li>";
      } else {
        if (inList) {
          html += "</ul>";
          inList = false;
        }
        html += "<p>" + inline(line) + "</p>";
      }
    });
    if (inList) html += "</ul>";
    return html;
  }

  function studentCalcHtml(c) {
    var html = "";
    var cards = "";
    cards += statCard("معدل کل", num(c.overall && c.overall.average), "از ۲۰ · " + ((c.overall && c.overall.status && c.overall.status.label) || "—"));
    cards += statCard("میانگین کلاس", num(c.classAverage), "میانگین وزنی همه نمرات معتبر کلاس");
    cards += statCard("تفاوت با میانگین کلاس", signed(c.diffFromClass), c.diffFromClass > 0 ? "بالاتر از میانگین کلاس" : c.diffFromClass < 0 ? "پایین‌تر از میانگین کلاس" : "برابر میانگین کلاس");
    cards += statCard("تعداد نمرات معتبر", c.overall ? c.overall.count : "—", c.rankInClass ? "رتبه کلاس: " + c.rankInClass.rank + " از " + c.rankInClass.of : "");
    html += '<div class="stats ai-stats">' + cards + "</div>";
    html += subjectLists(c.strengths, c.weaknesses);
    if (c.subjectRows && c.subjectRows.length) {
      html += barList(
        "میانگین هر درس و تفاوت با کلاس",
        c.subjectRows.map(function (r) {
          return {
            label: r.subject,
            value: r.average,
            extra: "تفاوت با کلاس " + signed(r.diffFromClass) + " · " + r.count + " نمره",
          };
        }),
        "برای این دانش‌آموز نمره‌ای ثبت نشده است."
      );
    }
    html += trendBlock("روند میانگین دانش‌آموز در طول زمان", c.trend);
    if (c.subjectTrends && c.subjectTrends.length) {
      html +=
        '<div class="ai-block"><h4>تغییر میانگین در هر درس</h4><div class="tablewrap"><table><thead><tr><th>درس</th><th>تغییر</th><th>وضعیت</th></tr></thead><tbody>' +
        c.subjectTrends
          .map(function (t) {
            return "<tr><td>" + esc(t.subject) + "</td><td>" + signed(t.change) + "</td><td>" + esc(t.directionLabel) + "</td></tr>";
          })
          .join("") +
        "</tbody></table></div></div>";
    }
    if (c.examAverages && c.examAverages.length) {
      html +=
        '<div class="ai-block"><h4>جزئیات نمرات و آزمون‌ها</h4>' +
        simpleTable(
          ["آزمون", "درس", "نوع ارزیابی", "تاریخ", "نمره", "ضریب"],
          c.examAverages.map(function (g) {
            return (
              "<tr><td>" +
              esc(g.examName || "—") +
              "</td><td>" +
              esc(g.subject) +
              "</td><td>" +
              esc(g.assessmentType || "—") +
              "</td><td>" +
              esc(faDate(g.examDate)) +
              "</td><td><strong>" +
              num(g.score) +
              "</strong></td><td>" +
              esc(String(g.coefficient || 1)) +
              "</td></tr>"
            );
          })
        ) +
        "</div>";
    }
    html += notesList(c.missing);
    return html;
  }

  function classCalcHtml(c) {
    var html = "";
    var cards = "";
    cards += statCard("میانگین کلاس", num(c.overall && c.overall.average), "از ۲۰ · " + (c.overall && c.overall.count ? c.overall.count + " نمره معتبر" : "بدون نمره"));
    cards += statCard("دانش‌آموزان کلاس", c.studentCount != null ? c.studentCount : "—", c.withGrades != null ? c.withGrades + " دانش‌آموز دارای نمره" : "");
    cards += statCard("بالاترین میانگین", c.highest ? num(c.highest.average) : "—", c.highest ? c.highest.name : "بدون نمره");
    cards += statCard("پایین‌ترین میانگین", c.lowest ? num(c.lowest.average) : "—", c.lowest ? c.lowest.name : "بدون نمره");
    html += '<div class="stats ai-stats">' + cards + "</div>";
    if (c.meanStudentAverage !== null && c.meanStudentAverage !== undefined) {
      html += '<p class="muted">میانگین معدل دانش‌آموزان (بدون وزن‌دهی به دانش‌آموزان بدون نمره): <strong>' + num(c.meanStudentAverage) + "</strong></p>";
    }
    if (c.subjectRows && c.subjectRows.length) {
      html += barList(
        "میانگین درس‌های کلاس",
        c.subjectRows.map(function (r) {
          return {
            label: r.subject,
            value: r.average,
            extra: (r.count != null ? r.count + " نمره" : "") + (r.diffFromClass != null ? " · تفاوت با کلاس " + signed(r.diffFromClass) : ""),
          };
        }),
        "برای این کلاس درسی نمره‌گذاری نشده است."
      );
    }
    if (c.subjectStrengths || c.subjectWeaknesses) {
      html += subjectLists(
        (c.subjectStrengths || []).map(function (r) {
          return { subject: r.subject, average: r.average, diffFromClass: r.diffFromClass };
        }),
        (c.subjectWeaknesses || []).map(function (r) {
          return { subject: r.subject, average: r.average, diffFromClass: r.diffFromClass };
        }),
        "درس‌های قوی کلاس",
        "درس‌های نیازمند تقویت کلاس"
      );
    }
    if (c.studentRows && c.studentRows.length) {
      html +=
        '<div class="ai-block"><h4>وضعیت دانش‌آموزان کلاس</h4>' +
        simpleTable(
          ["رتبه", "دانش‌آموز", "معدل", "تفاوت با میانگین کلاس", "وضعیت"],
          c.studentRows.map(function (r) {
            return (
              "<tr><td>" +
              (r.rank || "—") +
              "</td><td>" +
              esc(r.name) +
              "</td><td><strong>" +
              num(r.average) +
              "</strong></td><td>" +
              signed(r.diffFromClass) +
              "</td><td>" +
              esc((r.status && r.status.label) || "—") +
              "</td></tr>"
            );
          })
        ) +
        "</div>";
    }
    if (c.supportStudents && c.supportStudents.length) {
      html +=
        '<div class="ai-block ai-warn"><h4>◆ دانش‌آموزان نیازمند حمایت آموزشی</h4><div class="tablewrap"><table><thead><tr><th>دانش‌آموز</th><th>معدل</th><th>دلیل</th></tr></thead><tbody>' +
        c.supportStudents
          .map(function (s) {
            return (
              "<tr><td>" +
              esc(s.name) +
              (s.className ? " · " + esc(s.className) : "") +
              "</td><td>" +
              num(s.average) +
              "</td><td>" +
              esc((s.reasons || []).join("، ") || "عملکرد پایین‌تر از معیار") +
              "</td></tr>"
            );
          })
          .join("") +
        "</tbody></table></div></div>";
    }
    html += trendBlock("روند میانگین کلاس در طول زمان", c.trend);
    if (c.examAverages && c.examAverages.length) {
      html +=
        '<div class="ai-block"><h4>میانگین آزمون‌های کلاس</h4>' +
        simpleTable(
          ["آزمون", "درس", "تاریخ", "میانگین", "تعداد نمره"],
          c.examAverages.map(function (e) {
            return (
              "<tr><td>" +
              esc(e.examName || "—") +
              "</td><td>" +
              esc(e.subject) +
              "</td><td>" +
              esc(faDate(e.examDate)) +
              "</td><td><strong>" +
              num(e.average) +
              "</strong></td><td>" +
              esc(String(e.count)) +
              "</td></tr>"
            );
          })
        ) +
        "</div>";
    }
    html += notesList(c.missing);
    return html;
  }

  function overviewCalcHtml(c) {
    var html = "";
    var overall = c.overall || {};
    html +=
      '<div class="stats ai-stats">' +
      statCard("میانگین کل", num(overall.average), "از ۲۰") +
      statCard("نمرات معتبر", overall.count != null ? overall.count : "—", "در محدوده دسترسی شما") +
      statCard("دانش‌آموزان", overall.studentCount != null ? overall.studentCount : "—", "در محدوده دسترسی شما") +
      statCard("کلاس‌ها", overall.classCount != null ? overall.classCount : "—", "کلاس فعال") +
      "</div>";
    html +=
      '<div class="ai-charts-grid">' +
      barList(
        "میانگین کلاس‌ها",
        (c.classSummaries || []).map(function (x) {
          return { label: x.name, value: x.average, extra: x.withGrades != null ? x.withGrades + " دانش‌آموز دارای نمره" : "" };
        }),
        "هنوز نمره‌ای برای کلاس‌ها ثبت نشده است."
      ) +
      barList(
        "میانگین درس‌ها",
        (c.subjectAverages || []).map(function (x) {
          return { label: x.subject, value: x.average, extra: x.count + " نمره" };
        }),
        "هنوز نمره‌ای برای درس‌ها ثبت نشده است."
      ) +
      "</div>";
    var missing = [];
    if (c.classesWithoutGrades && c.classesWithoutGrades.length) missing.push("کلاس‌های بدون نمره: " + c.classesWithoutGrades.join("، "));
    if (c.subjectsWithoutGrades && c.subjectsWithoutGrades.length) missing.push("درس‌های بدون نمره: " + c.subjectsWithoutGrades.join("، "));
    html += notesList(missing);
    return html;
  }

  function compareCalcHtml(c) {
    var html = "";
    if (c.classA && c.classB) {
      html +=
        '<div class="stats ai-stats">' +
        statCard("میانگین " + c.classA.name, num(c.classA.average), c.classA.withGrades + " دانش‌آموز دارای نمره") +
        statCard("میانگین " + c.classB.name, num(c.classB.average), c.classB.withGrades + " دانش‌آموز دارای نمره") +
        statCard("تفاوت میانگین‌ها", signed(c.diffOverall), c.classA.name + " منهای " + c.classB.name) +
        statCard("عملکرد بهتر", c.strongerClass || "—", "بر اساس میانگین وزنی کلاس") +
        "</div>";
      html +=
        '<div class="ai-block"><h4>مقایسه درس‌به‌درس کلاس‌ها</h4>' +
        simpleTable(
          ["درس", c.classA.name, c.classB.name, "تفاوت"],
          (c.subjectComparison || []).map(function (r) {
            return (
              "<tr><td>" +
              esc(r.subject) +
              "</td><td>" +
              num(r.classA) +
              "</td><td>" +
              num(r.classB) +
              "</td><td>" +
              signed(r.diff) +
              "</td></tr>"
            );
          })
        ) +
        "</div>";
      html +=
        '<div class="ai-charts-grid">' +
        barList(
          "میانگین درس‌های " + c.classA.name,
          (c.subjectComparison || []).map(function (r) {
            return { label: r.subject, value: r.classA };
          }),
          "داده کافی نیست."
        ) +
        barList(
          "میانگین درس‌های " + c.classB.name,
          (c.subjectComparison || []).map(function (r) {
            return { label: r.subject, value: r.classB };
          }),
          "داده کافی نیست."
        ) +
        "</div>";
      html += notesList(c.missing);
      return html;
    }
    if (c.studentA && c.studentB) {
      html +=
        '<div class="stats ai-stats">' +
        statCard("معدل " + c.studentA.name, num(c.studentA.average), c.studentA.className) +
        statCard("معدل " + c.studentB.name, num(c.studentB.average), c.studentB.className) +
        statCard("تفاوت معدل‌ها", signed(c.diffOverall), c.studentA.name + " منهای " + c.studentB.name) +
        statCard("عملکرد بهتر", c.strongerStudent || "—", "بر اساس میانگین وزنی") +
        "</div>";
      html +=
        '<div class="ai-block"><h4>مقایسه درس‌به‌درس دانش‌آموزان</h4>' +
        simpleTable(
          ["درس", c.studentA.name, c.studentB.name, "تفاوت"],
          (c.subjectComparison || []).map(function (r) {
            return (
              "<tr><td>" +
              esc(r.subject) +
              "</td><td>" +
              num(r.studentA) +
              "</td><td>" +
              num(r.studentB) +
              "</td><td>" +
              signed(r.diff) +
              "</td></tr>"
            );
          })
        ) +
        "</div>";
      html +=
        '<div class="ai-two-col">' +
        '<div class="ai-block"><h4>' + esc(c.studentA.name) + "</h4>" +
        subjectLists(c.studentA.strengths, c.studentA.weaknesses, "نقاط قوت", "زمینه‌های نیازمند تقویت") +
        "</div>" +
        '<div class="ai-block"><h4>' + esc(c.studentB.name) + "</h4>" +
        subjectLists(c.studentB.strengths, c.studentB.weaknesses, "نقاط قوت", "زمینه‌های نیازمند تقویت") +
        "</div></div>";
      return html;
    }
    return "";
  }

  function calcHtml(c) {
    if (!c) return "";
    if (c.kind === "student") return studentCalcHtml(c);
    if (c.kind === "class") return classCalcHtml(c);
    if (c.kind === "overview") return overviewCalcHtml(c);
    if (c.kind === "classes" || c.kind === "students") return compareCalcHtml(c);
    return "";
  }

  function analysisResultHtml(feature, res) {
    if (!res) return "";
    if (res.outOfScope || res.refusal) {
      return (
        '<div class="ai-refusal" role="status"><span class="ai-refusal-ico">✦</span><div><p>' +
        esc(res.refusal || res.text) +
        "</p><small>این پاسخ توسط اعتبارسنجی محدوده تحصیلی سرور تولید شد.</small></div></div>"
      );
    }
    var html = "";
    if (res.notice) html += '<div class="ai-alert' + (feature === "ask" && res.rateLimited ? " warn" : "") + '" role="status">' + esc(res.notice) + "</div>";
    if (res.aiError) html += '<div class="ai-alert error" role="alert">' + esc(res.aiError) + "</div>";
    if (feature !== "ask" && res.calculations) {
      html += '<div class="ai-calcs">' + calcHtml(res.calculations) + "</div>";
    }
    if (res.report) {
      html +=
        '<div class="ai-report"><div class="ai-report-head"><span class="ai-report-ico">✦</span><div><strong>گزارش تحلیلی هوش مصنوعی</strong><small>تولیدشده توسط Google Gemini بر اساس محاسبات دقیق سرور</small></div></div><div class="ai-report-body">' +
        reportTextHtml(res.report) +
        "</div></div>";
    }
    if (!res.report && res.aiError && feature !== "ask") {
      html += '<p class="muted">محاسبات دقیق در بالا نمایش داده شد؛ گزارش متنی هوش مصنوعی تولید نشد.</p>';
    }
    if (feature === "ask" && !res.report && !res.aiError && !res.notice) {
      html += '<p class="empty">پاسخی دریافت نشد؛ دوباره تلاش کنید.</p>';
    }
    return html || '<div class="empty">داده کافی برای تحلیل وجود ندارد.</div>';
  }

  function loadingHtml(text) {
    return (
      '<div class="ai-loading" role="status"><span class="ai-spinner" aria-hidden="true"></span><div><strong>' +
      esc(text || "در حال تحلیل...") +
      '</strong><small>محاسبات دقیق روی سرور انجام می‌شود و سپس Gemini گزارش فارسی را می‌نویسد.</small></div></div>'
    );
  }

  function options(items, selected, placeholder) {
    var html = "";
    if (placeholder !== null && placeholder !== undefined) {
      html += '<option value="">' + esc(placeholder) + "</option>";
    }
    return (
      html +
      items
        .map(function (item) {
          var value = item.value;
          var label = item.label;
          return '<option value="' + esc(value) + '"' + (String(value) === String(selected) ? " selected" : "") + ">" + esc(label) + "</option>";
        })
        .join("")
    );
  }

  function studentsInClass(o, className, selected) {
    var list = o.students || [];
    if (className) {
      list = list.filter(function (s) {
        return s.className === className;
      });
    }
    return options(
      list.map(function (s) {
        return { value: s.code, label: s.name + " · " + s.className };
      }),
      selected,
      "دانش‌آموز را انتخاب کنید"
    );
  }

  function controlsHtml(feature, o, p) {
    var classes = o.classes || [];
    var classOptsAll = options(
      classes.map(function (c) {
        return { value: c, label: c };
      }),
      p.className,
      "همه کلاس‌ها"
    );
    var classOptsRequired = options(
      classes.map(function (c) {
        return { value: c, label: c };
      }),
      p.className,
      "کلاس را انتخاب کنید"
    );
    var class2 = classes.filter(function (c) {
      return c !== p.className;
    });
    var class2Opts = options(
      class2.map(function (c) {
        return { value: c, label: c };
      }),
      p.compareClass,
      "کلاس دوم را انتخاب کنید"
    );
    var studentOptsAll = options(
      (o.students || []).map(function (s) {
        return { value: s.code, label: s.name + " · " + s.className };
      }),
      p.studentCode,
      "همه دانش‌آموزان"
    );
    var studentRequired = studentsInClass(o, p.className, p.studentCode);
    var student2List = (o.students || []).filter(function (s) {
      return s.code !== p.studentCode;
    });
    var student2Opts = options(
      student2List.map(function (s) {
        return { value: s.code, label: s.name + " · " + s.className };
      }),
      p.compareStudent,
      "دانش‌آموز دوم را انتخاب کنید"
    );

    var html = '<div class="ai-controls">';
    if (feature === "averages") {
      html +=
        '<div class="field"><label for="ai-class">کلاس (اختیاری)</label><select id="ai-class" data-ai-param="className">' +
        classOptsAll +
        "</select></div>" +
        '<div class="field"><label for="ai-student">دانش‌آموز (اختیاری)</label><select id="ai-student" data-ai-param="studentCode">' +
        studentOptsAll +
        "</select></div>" +
        '<button type="button" class="btn ai-run" data-ai-run="averages">محاسبه و تحلیل با هوش مصنوعی</button>';
    } else if (feature === "student") {
      html +=
        '<div class="field"><label for="ai-class">فیلتر کلاس</label><select id="ai-class" data-ai-param="className">' +
        classOptsAll +
        "</select></div>" +
        '<div class="field"><label for="ai-student">دانش‌آموز</label><select id="ai-student" data-ai-param="studentCode">' +
        studentRequired +
        "</select></div>" +
        '<button type="button" class="btn ai-run" data-ai-run="student">تحلیل فردی با هوش مصنوعی</button>';
    } else if (feature === "class") {
      html +=
        '<div class="field"><label for="ai-class">کلاس</label><select id="ai-class" data-ai-param="className">' +
        classOptsRequired +
        "</select></div>" +
        '<button type="button" class="btn ai-run" data-ai-run="class">تحلیل کامل کلاس با هوش مصنوعی</button>';
    } else if (feature === "strengths" || feature === "recommendations") {
      html +=
        '<div class="field"><label for="ai-mode">سطح تحلیل</label><select id="ai-mode" data-ai-param="mode">' +
        options(
          [
            { value: "student", label: "یک دانش‌آموز" },
            { value: "class", label: "یک کلاس" },
            { value: "school", label: "کل مدرسه" },
          ],
          p.mode,
          null
        ) +
        "</select></div>";
      if (p.mode === "student") {
        html +=
          '<div class="field"><label for="ai-class">فیلتر کلاس</label><select id="ai-class" data-ai-param="className">' +
          classOptsAll +
          "</select></div>" +
          '<div class="field"><label for="ai-student">دانش‌آموز</label><select id="ai-student" data-ai-param="studentCode">' +
          studentRequired +
          "</select></div>";
      } else if (p.mode === "class") {
        html +=
          '<div class="field"><label for="ai-class">کلاس</label><select id="ai-class" data-ai-param="className">' +
          classOptsRequired +
          "</select></div>";
      }
      html +=
        '<button type="button" class="btn ai-run" data-ai-run="' +
        feature +
        '">' +
        (feature === "strengths" ? "شناسایی نقاط قوت و ضعف" : "تولید توصیه‌های آموزشی") +
        "</button>";
    } else if (feature === "progress") {
      html +=
        '<div class="field"><label for="ai-mode">سطح تحلیل</label><select id="ai-mode" data-ai-param="mode">' +
        options(
          [
            { value: "student", label: "یک دانش‌آموز" },
            { value: "class", label: "یک کلاس" },
          ],
          p.mode === "class" ? "class" : "student",
          null
        ) +
        "</select></div>";
      if (p.mode === "class") {
        html +=
          '<div class="field"><label for="ai-class">کلاس</label><select id="ai-class" data-ai-param="className">' +
          classOptsRequired +
          "</select></div>";
      } else {
        html +=
          '<div class="field"><label for="ai-class">فیلتر کلاس</label><select id="ai-class" data-ai-param="className">' +
          classOptsAll +
          "</select></div>" +
          '<div class="field"><label for="ai-student">دانش‌آموز</label><select id="ai-student" data-ai-param="studentCode">' +
          studentRequired +
          "</select></div>";
      }
      html += '<button type="button" class="btn ai-run" data-ai-run="progress">تحلیل روند پیشرفت</button>';
    } else if (feature === "compare") {
      html +=
        '<div class="field"><label for="ai-compare-mode">نوع مقایسه</label><select id="ai-compare-mode" data-ai-param="compareMode">' +
        options(
          [
            { value: "classes", label: "مقایسه دو کلاس" },
            { value: "students", label: "مقایسه دو دانش‌آموز" },
          ],
          p.compareMode,
          null
        ) +
        "</select></div>";
      if (p.compareMode === "students") {
        html +=
          '<div class="field"><label for="ai-class">فیلتر کلاس</label><select id="ai-class" data-ai-param="className">' +
          classOptsAll +
          "</select></div>" +
          '<div class="field"><label for="ai-student">دانش‌آموز اول</label><select id="ai-student" data-ai-param="studentCode">' +
          studentRequired +
          "</select></div>" +
          '<div class="field"><label for="ai-compare-student">دانش‌آموز دوم</label><select id="ai-compare-student" data-ai-param="compareStudent">' +
          student2Opts +
          "</select></div>";
      } else {
        html +=
          '<div class="field"><label for="ai-class">کلاس اول</label><select id="ai-class" data-ai-param="className">' +
          classOptsRequired +
          "</select></div>" +
          '<div class="field"><label for="ai-compare-class">کلاس دوم</label><select id="ai-compare-class" data-ai-param="compareClass">' +
          class2Opts +
          "</select></div>";
      }
      html += '<button type="button" class="btn ai-run" data-ai-run="compare">مقایسه با هوش مصنوعی</button>';
    }
    html += "</div>";
    return html;
  }

  function buildPayload(feature, p) {
    if (feature === "averages") {
      return p.studentCode ? { studentCode: p.studentCode } : p.className ? { className: p.className } : {};
    }
    if (feature === "student") return { studentCode: p.studentCode };
    if (feature === "class") return { className: p.className };
    if (feature === "strengths" || feature === "recommendations") {
      if (p.mode === "student") return { studentCode: p.studentCode };
      if (p.mode === "class") return { className: p.className };
      return {};
    }
    if (feature === "progress") {
      return p.mode === "class" ? { className: p.className } : { studentCode: p.studentCode };
    }
    if (feature === "compare") {
      return p.compareMode === "students"
        ? { studentCode: p.studentCode, compareStudent: p.compareStudent }
        : { className: p.className, compareClass: p.compareClass };
    }
    return {};
  }

  function validatePayload(feature, p) {
    if (feature === "student" && !p.studentCode) return "دانش‌آموز را انتخاب کنید.";
    if (feature === "class" && !p.className) return "کلاس را انتخاب کنید.";
    if (feature === "strengths" || feature === "recommendations") {
      if (p.mode === "student" && !p.studentCode) return "دانش‌آموز را انتخاب کنید.";
      if (p.mode === "class" && !p.className) return "کلاس را انتخاب کنید.";
    }
    if (feature === "progress") {
      if (p.mode === "class" && !p.className) return "کلاس را انتخاب کنید.";
      if (p.mode !== "class" && !p.studentCode) return "دانش‌آموز را انتخاب کنید.";
    }
    if (feature === "compare") {
      if (p.compareMode === "students") {
        if (!p.studentCode || !p.compareStudent) return "دو دانش‌آموز را برای مقایسه انتخاب کنید.";
        if (p.studentCode === p.compareStudent) return "برای مقایسه، دو دانش‌آموز متفاوت انتخاب کنید.";
      } else {
        if (!p.className || !p.compareClass) return "دو کلاس را برای مقایسه انتخاب کنید.";
        if (p.className === p.compareClass) return "برای مقایسه، دو کلاس متفاوت انتخاب کنید.";
      }
    }
    return "";
  }

  function ensureDefaults(o, p) {
    var classes = o.classes || [];
    var students = o.students || [];
    if (!p.className || classes.indexOf(p.className) < 0) p.className = classes[0] || "";
    if (!p.compareClass || p.compareClass === p.className || classes.indexOf(p.compareClass) < 0) {
      p.compareClass = classes.filter(function (c) {
        return c !== p.className;
      })[0] || "";
    }
    if (!p.studentCode || !students.some(function (s) { return s.code === p.studentCode; })) {
      p.studentCode = students[0] ? students[0].code : "";
    }
    if (!p.compareStudent || p.compareStudent === p.studentCode || !students.some(function (s) { return s.code === p.compareStudent; })) {
      p.compareStudent = students.filter(function (s) {
        return s.code !== p.studentCode;
      })[0]
        ? students.filter(function (s) {
            return s.code !== p.studentCode;
          })[0].code
        : "";
    }
    if (!p.mode) p.mode = "student";
    if (!p.compareMode) p.compareMode = "classes";
  }

  function dashboardHtml(o) {
    if (!o) return "";
    var withGrades = (o.students || []).length - ((o.studentsWithoutGrades || []).length || 0);
    var cards =
      statCard("میانگین کل", num(o.overall && o.overall.average), "از ۲۰ · " + ((o.overall && o.overall.count) || 0) + " نمره معتبر") +
      statCard("دانش‌آموزان دارای نمره", withGrades >= 0 ? withGrades : "—", "از " + ((o.students || []).length || 0) + " دانش‌آموز") +
      statCard("کلاس‌ها", (o.classes || []).length, "کلاس فعال در دسترسی شما") +
      statCard("نیازمند حمایت آموزشی", (o.supportStudents || []).length, "بر اساس معیار میانگین و فاصله از کلاس");
    return (
      '<div class="panel ai-dashboard"><h3>داشبورد کلی عملکرد تحصیلی</h3><p class="muted">' +
      esc((mainState.scope && mainState.scope.note) || "") +
      '</p><div class="stats ai-stats">' +
      cards +
      '</div><div class="ai-charts-grid">' +
      barList(
        "میانگین کلاس‌ها",
        (o.classSummaries || []).map(function (x) {
          return { label: x.name, value: x.average, extra: x.withGrades + " از " + x.studentCount + " دانش‌آموز دارای نمره" };
        }),
        "هنوز نمره‌ای برای کلاس‌ها ثبت نشده است."
      ) +
      barList(
        "میانگین درس‌ها",
        (o.subjectAverages || []).map(function (x) {
          return { label: x.subject, value: x.average, extra: x.count + " نمره" };
        }),
        "هنوز نمره‌ای برای درس‌ها ثبت نشده است."
      ) +
      "</div>" +
      notesList(
        (o.classesWithoutGrades || []).length || (o.subjectsWithoutGrades || []).length
          ? [
              (o.classesWithoutGrades || []).length ? "کلاس‌های بدون نمره: " + o.classesWithoutGrades.join("، ") : "",
              (o.subjectsWithoutGrades || []).length ? "درس‌های بدون نمره: " + o.subjectsWithoutGrades.join("، ") : "",
            ].filter(Boolean)
          : [],
        "اطلاعات ناقص"
      ) +
      "</div>"
    );
  }

  function askResultHtml() {
    if (mainState.askLoading) return loadingHtml("در حال تحلیل پرسش...");
    if (mainState.askError) return '<div class="ai-alert error" role="alert">' + esc(mainState.askError) + "</div>";
    if (mainState.askResult) return analysisResultHtml("ask", mainState.askResult);
    return "";
  }

  function resultAreaHtml() {
    if (mainState.loading) return loadingHtml("در حال تحلیل...");
    if (mainState.error) return '<div class="ai-alert error" role="alert">' + esc(mainState.error) + "</div>";
    if (mainState.result) return analysisResultHtml(mainState.feature, mainState.result);
    return '<div class="empty ai-hint">گزینه‌ها را انتخاب کنید و دکمه تحلیل را بزنید تا محاسبات دقیق و گزارش هوش مصنوعی نمایش داده شود.</div>';
  }

  function drawMain() {
    var el = mainState.container;
    if (!el || !document.body.contains(el)) return;
    if (!mainState.overview) {
      el.innerHTML =
        mainState.error
          ? '<div class="ai-alert error" role="alert">' + esc(mainState.error) + "</div>"
          : '<div class="panel">' + loadingHtml("در حال دریافت داده‌های واقعی از Airtable...") + "</div>";
      return;
    }
    var o = mainState.overview;
    var p = mainState.params;
    var feature = FEATURES.filter(function (f) {
      return f.id === mainState.feature;
    })[0] || FEATURES[0];
    ensureDefaults(o, p);

    var tabs = FEATURES.map(function (f) {
      var active = f.id === mainState.feature;
      return (
        '<button type="button" role="tab" aria-selected="' +
        (active ? "true" : "false") +
        '" class="ai-tab' +
        (active ? " active" : "") +
        '" data-ai-tab="' +
        f.id +
        '"><span class="ai-tab-ico" aria-hidden="true">' +
        f.icon +
        "</span><span><strong>" +
        esc(f.label) +
        "</strong><small>" +
        esc(f.desc) +
        "</small></span></button>"
      );
    }).join("");

    var samples = SAMPLES.map(function (q) {
      return '<button type="button" class="ai-sample" data-ai-sample="' + esc(q) + '">' + esc(q) + "</button>";
    }).join("");

    el.innerHTML =
      '<div class="panel ai-hero">' +
      '<span class="eyebrow"><i class="pulse-dot"></i>هوش مصنوعی · تحلیلگر تحصیلی نمره‌یار</span>' +
      '<h3 class="ai-hero-title">تحلیل دقیق نمرات، با <span class="grad">Google Gemini</span></h3>' +
      '<p class="hero-sub ai-hero-sub">محاسبات میانگین‌ها، تفاوت‌ها و روندها با موتور دقیق سرور انجام می‌شود و هوش مصنوعی فقط بر اساس همان داده‌های واقعی گزارش فارسی می‌نویسد. این دستیار فقط درباره عملکرد تحصیلی دانش‌آموزان تحلیل می‌کند.</p>' +
      '<div class="ai-hero-actions"><button type="button" class="btn ghost small" data-ai-refresh' +
      (mainState.loading || mainState.askLoading ? " disabled" : "") +
      '>به‌روزرسانی داده‌های واقعی</button><span class="pill">داده‌ها از Airtable</span><span class="pill">کلید API فقط در سرور</span></div>' +
      "</div>" +
      dashboardHtml(o) +
      '<div class="ai-tabs" role="tablist" aria-label="ابزارهای تحلیل هوش مصنوعی">' +
      tabs +
      "</div>" +
      '<div class="panel ai-work"><div class="ai-work-head"><div><span class="ai-kicker">ابزار تحلیل</span><h3>' +
      esc(feature.label) +
      '</h3><p class="muted">' +
      esc(feature.desc) +
      '</p></div><span class="pill">تحلیل تحصیلی</span></div>' +
      controlsHtml(mainState.feature, o, p) +
      '<div id="ai-result" class="ai-result" aria-live="polite">' +
      resultAreaHtml() +
      "</div></div>" +
      '<div class="panel ai-ask"><h3>پرسش تحلیلی از هوش مصنوعی</h3><p class="muted">فقط درباره نمرات، میانگین‌ها، پیشرفت، مقایسه و توصیه‌های تحصیلی بپرسید. پرسش‌های خارج از این حوزه پاسخ داده نمی‌شوند.</p>' +
      '<form id="ai-ask-form" class="ai-ask-form" autocomplete="off"><label for="ai-ask-input" class="sr-only">متن پرسش تحلیلی</label><textarea id="ai-ask-input" rows="3" maxlength="600" placeholder="مثلاً: کدام دانش‌آموزان به حمایت آموزشی بیشتری نیاز دارند؟">' +
      esc(mainState.askText) +
      '</textarea><div class="ai-ask-actions"><span class="muted">پرسش‌ها با اعتبارسنجی محدوده تحصیلی بررسی می‌شوند.</span><button class="btn" type="submit"' +
      (mainState.askLoading ? " disabled" : "") +
      ">" +
      (mainState.askLoading ? "در حال تحلیل..." : "پرسش از هوش مصنوعی") +
      "</button></div></form>" +
      '<div class="ai-samples"><span class="muted">نمونه پرسش:</span>' +
      samples +
      '</div><div id="ai-ask-result" class="ai-result" aria-live="polite">' +
      askResultHtml() +
      "</div></div>";

    attachMainHandlers(el);
  }

  async function loadOverview() {
    mainState.error = "";
    if (!mainState.overview) drawMain();
    try {
      var res = await helpers.api("ai/overview");
      mainState.overview = res.overview;
      mainState.scope = res.scope;
      ensureDefaults(res.overview, mainState.params);
    } catch (error) {
      mainState.error = (error && error.message) || "دریافت داده‌های بخش هوش مصنوعی ناموفق بود.";
    }
    drawMain();
  }

  async function runFeature(feature) {
    var message = validatePayload(feature, mainState.params);
    if (message) {
      if (helpers.notify) helpers.notify(message, "error");
      mainState.error = message;
      mainState.result = null;
      drawMain();
      return;
    }
    mainState.feature = feature;
    mainState.loading = true;
    mainState.error = "";
    mainState.result = null;
    drawMain();
    var controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, 45000) : null;
    try {
      var res = await helpers.api("ai/analyze", {
        method: "POST",
        body: JSON.stringify(Object.assign({ feature: feature }, buildPayload(feature, mainState.params))),
        signal: controller ? controller.signal : undefined,
      });
      mainState.result = res;
    } catch (error) {
      mainState.error =
        error && error.name === "AbortError"
          ? "زمان پاسخ سرور به پایان رسید؛ دوباره تلاش کنید."
          : (error && error.message) || "خطا در ارتباط با سرور";
    } finally {
      if (timer) clearTimeout(timer);
      mainState.loading = false;
      drawMain();
    }
  }

  async function runAsk(text) {
    var question = String(text || "").trim();
    if (!question) {
      if (helpers.notify) helpers.notify("متن پرسش را وارد کنید.", "error");
      return;
    }
    mainState.askText = question;
    mainState.askLoading = true;
    mainState.askError = "";
    mainState.askResult = null;
    drawMain();
    var input = document.querySelector("#ai-ask-input");
    if (input) input.value = question;
    var controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, 45000) : null;
    try {
      var res = await helpers.api("ai/analyze", {
        method: "POST",
        body: JSON.stringify({ feature: "ask", question: question }),
        signal: controller ? controller.signal : undefined,
      });
      mainState.askResult = res;
    } catch (error) {
      mainState.askError =
        error && error.name === "AbortError"
          ? "زمان پاسخ سرور به پایان رسید؛ دوباره تلاش کنید."
          : (error && error.message) || "خطا در ارتباط با سرور";
    } finally {
      if (timer) clearTimeout(timer);
      mainState.askLoading = false;
      drawMain();
    }
  }

  function attachMainHandlers(el) {
    el.onclick = function (event) {
      var tab = event.target.closest("[data-ai-tab]");
      if (tab) {
        mainState.feature = tab.dataset.aiTab;
        mainState.result = null;
        mainState.error = "";
        drawMain();
        return;
      }
      var run = event.target.closest("[data-ai-run]");
      if (run) {
        if (mainState.loading) return;
        runFeature(run.dataset.aiRun);
        return;
      }
      var refresh = event.target.closest("[data-ai-refresh]");
      if (refresh) {
        if (mainState.loading || mainState.askLoading) return;
        mainState.overview = null;
        mainState.result = null;
        mainState.askResult = null;
        mainState.error = "";
        loadOverview();
        return;
      }
      var sample = event.target.closest("[data-ai-sample]");
      if (sample) {
        mainState.askText = sample.dataset.aiSample;
        var ta = el.querySelector("#ai-ask-input");
        if (ta) {
          ta.value = mainState.askText;
          ta.focus();
        }
      }
    };
    el.onchange = function (event) {
      var input = event.target.closest("[data-ai-param]");
      if (!input) return;
      var key = input.dataset.aiParam;
      mainState.params[key] = input.value;
      if (key === "className" && mainState.feature === "student") {
        var selected = mainState.params.studentCode;
        var student = (mainState.overview.students || []).filter(function (s) {
          return s.code === selected;
        })[0];
        if (!student || (input.value && student.className !== input.value)) {
          var next = (mainState.overview.students || []).filter(function (s) {
            return !input.value || s.className === input.value;
          })[0];
          mainState.params.studentCode = next ? next.code : "";
        }
      }
      if (key === "className") {
        var st2 = (mainState.overview.students || []).filter(function (s) {
          return s.code === mainState.params.studentCode;
        })[0];
        if (input.value && (!st2 || st2.className !== input.value)) {
          var next2 = (mainState.overview.students || []).filter(function (s) {
            return s.className === input.value;
          })[0];
          if (next2) mainState.params.studentCode = next2.code;
        }
        if (mainState.params.compareClass === mainState.params.className) mainState.params.compareClass = "";
      }
      if (key === "studentCode" && mainState.params.compareStudent === mainState.params.studentCode) {
        mainState.params.compareStudent = "";
      }
      mainState.result = null;
      mainState.error = "";
      drawMain();
    };
    el.oninput = function (event) {
      if (event.target && event.target.id === "ai-ask-input") mainState.askText = event.target.value;
    };
    el.onsubmit = function (event) {
      if (event.target && event.target.id === "ai-ask-form") {
        event.preventDefault();
        if (mainState.askLoading) return;
        var ta = event.target.querySelector("#ai-ask-input");
        runAsk(ta ? ta.value : mainState.askText);
      }
    };
  }

  function render(container, h) {
    helpers = h;
    if (!mainState) {
      mainState = {
        overview: null,
        scope: null,
        feature: "averages",
        loading: false,
        error: "",
        result: null,
        askText: "",
        askLoading: false,
        askResult: null,
        askError: "",
        params: { className: "", studentCode: "", compareClass: "", compareStudent: "", mode: "student", compareMode: "classes" },
        container: container,
      };
    }
    mainState.container = container;
    if (mainState.overview) {
      drawMain();
    } else {
      loadOverview();
    }
  }

  window.AIApp = {
    render: render,
    mountStudent: function (container, h) {
      if (!container) return;
      helpers = h;
      var s = { feature: "student", loading: false, result: null, error: "", askText: "", askLoading: false, askResult: null, askError: "" };
      function draw() {
        if (!document.body.contains(container)) return;
        var tabs = STUDENT_TABS.map(function (f) {
          var active = f.id === s.feature;
          return (
            '<button type="button" class="ai-tab ai-tab-sm' +
            (active ? " active" : "") +
            '" data-sai-tab="' +
            f.id +
            '" aria-selected="' +
            (active ? "true" : "false") +
            '"><span class="ai-tab-ico" aria-hidden="true">' +
            f.icon +
            '</span><span><strong>' +
            esc(f.label) +
            "</strong></span></button>"
          );
        }).join("");
        var resultHtml = s.loading
          ? loadingHtml("در حال تحلیل عملکرد شما...")
          : s.error
            ? '<div class="ai-alert error" role="alert">' + esc(s.error) + "</div>"
            : s.result
              ? analysisResultHtml(s.feature, s.result)
              : '<div class="empty ai-hint">یکی از ابزارهای بالا را انتخاب کنید تا تحلیل تحصیلی شما بر اساس نمرات واقعی نمایش داده شود.</div>';
        var askHtml = s.askLoading
          ? loadingHtml("در حال تحلیل پرسش...")
          : s.askError
            ? '<div class="ai-alert error" role="alert">' + esc(s.askError) + "</div>"
            : s.askResult
              ? analysisResultHtml("ask", s.askResult)
              : "";
        var samples = SAMPLES.slice(0, 2)
          .map(function (q) {
            return '<button type="button" class="ai-sample" data-sai-sample="' + esc(q) + '">' + esc(q) + "</button>";
          })
          .join("");
        container.innerHTML =
          '<div class="ai-tabs ai-tabs-student" role="tablist" aria-label="ابزارهای تحلیل هوش مصنوعی">' +
          tabs +
          "</div>" +
          '<div class="ai-result" aria-live="polite">' +
          resultHtml +
          '</div><div class="ai-ask-inline"><h4>پرسش تحلیلی از هوش مصنوعی</h4><form id="sai-ask-form" class="ai-ask-form" autocomplete="off"><label for="sai-ask-input" class="sr-only">متن پرسش تحلیلی</label><textarea id="sai-ask-input" rows="2" maxlength="600" placeholder="مثلاً: کدام درس من نیاز به تقویت بیشتری دارد؟">' +
          esc(s.askText) +
          '</textarea><div class="ai-ask-actions"><span class="muted">فقط درباره عملکرد تحصیلی خودتان بپرسید.</span><button class="btn" type="submit"' +
          (s.askLoading ? " disabled" : "") +
          ">" +
          (s.askLoading ? "در حال تحلیل..." : "پرسش از هوش مصنوعی") +
          '</button></div></form><div class="ai-samples"><span class="muted">نمونه پرسش:</span>' +
          samples +
          '</div><div class="ai-result" aria-live="polite">' +
          askHtml +
          "</div></div>";

        function runStudentFeature(feature) {
          s.feature = feature;
          s.loading = true;
          s.error = "";
          s.result = null;
          draw();
          var controller = typeof AbortController !== "undefined" ? new AbortController() : null;
          var timer = controller ? setTimeout(function () { controller.abort(); }, 45000) : null;
          helpers
            .api("ai/analyze", {
              method: "POST",
              body: JSON.stringify({ feature: feature }),
              signal: controller ? controller.signal : undefined,
            })
            .then(function (res) {
              s.result = res;
            })
            .catch(function (error) {
              s.error =
                error && error.name === "AbortError"
                  ? "زمان پاسخ سرور به پایان رسید؛ دوباره تلاش کنید."
                  : (error && error.message) || "خطا در ارتباط با سرور";
            })
            .finally(function () {
              if (timer) clearTimeout(timer);
              s.loading = false;
              draw();
            });
        }

        function runStudentAsk(text) {
          var question = String(text || "").trim();
          if (!question) {
            if (helpers.notify) helpers.notify("متن پرسش را وارد کنید.", "error");
            return;
          }
          s.askText = question;
          s.askLoading = true;
          s.askError = "";
          s.askResult = null;
          draw();
          var ta = container.querySelector("#sai-ask-input");
          if (ta) ta.value = question;
          var controller = typeof AbortController !== "undefined" ? new AbortController() : null;
          var timer = controller ? setTimeout(function () { controller.abort(); }, 45000) : null;
          helpers
            .api("ai/analyze", {
              method: "POST",
              body: JSON.stringify({ feature: "ask", question: question }),
              signal: controller ? controller.signal : undefined,
            })
            .then(function (res) {
              s.askResult = res;
            })
            .catch(function (error) {
              s.askError =
                error && error.name === "AbortError"
                  ? "زمان پاسخ سرور به پایان رسید؛ دوباره تلاش کنید."
                  : (error && error.message) || "خطا در ارتباط با سرور";
            })
            .finally(function () {
              if (timer) clearTimeout(timer);
              s.askLoading = false;
              draw();
            });
        }

        container.onclick = function (event) {
          var tab = event.target.closest("[data-sai-tab]");
          if (tab) {
            if (s.loading || s.askLoading) return;
            runStudentFeature(tab.dataset.saiTab);
            return;
          }
          var sample = event.target.closest("[data-sai-sample]");
          if (sample) {
            s.askText = sample.dataset.saiSample;
            var ta = container.querySelector("#sai-ask-input");
            if (ta) {
              ta.value = s.askText;
              ta.focus();
            }
          }
        };
        container.oninput = function (event) {
          if (event.target && event.target.id === "sai-ask-input") s.askText = event.target.value;
        };
        container.onsubmit = function (event) {
          if (event.target && event.target.id === "sai-ask-form") {
            event.preventDefault();
            if (s.askLoading) return;
            var ta = event.target.querySelector("#sai-ask-input");
            runStudentAsk(ta ? ta.value : s.askText);
          }
        };
      }
      draw();
    },
  };
})();
