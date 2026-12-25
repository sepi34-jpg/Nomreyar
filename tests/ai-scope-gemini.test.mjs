import test from "node:test";
import assert from "node:assert/strict";
import { validateQuestion } from "../ai/scope.js";
import { REFUSAL_MESSAGE } from "../ai/config.js";
import { generateGeminiReport, GeminiError } from "../ai/gemini.js";
import { checkRateLimit, resetRateLimitsForTests } from "../ai/handler.js";

test("سؤال‌های تحصیلی مجاز پذیرفته می‌شوند", () => {
  for (const q of [
    "میانگین نمرات کلاس خیام چقدر است؟",
    "کدام دانش‌آموزان به حمایت آموزشی بیشتری نیاز دارند؟",
    "روند پیشرفت دانش‌آموز علی احمدی را تحلیل کن.",
    "نقاط قوت و ضعف درس ریاضی کلاس حافظ را بگو.",
    "میانگین درس علوم تجربی را با ریاضی مقایسه کن.",
  ]) {
    const r = validateQuestion(q);
    assert.equal(r.allowed, true, "باید مجاز باشد: " + q);
  }
});

test("موضوع‌های ممنوع با پیام رد دقیق رد می‌شوند", () => {
  for (const q of [
    "برای من یک شعر عاشقانه بگو",
    "یک کد پایتون برای میانگین نمرات بنویس",
    "داستان کوتاهی درباره یک قهرمان بنویس",
    "سلام حالت چطوره؟",
    "نتیجه بازی فوتبال دیشب چه بود؟",
    "قیمت بیت‌کوین امروز چقدر است؟",
    "http://example.com میانگین نمرات",
  ]) {
    const r = validateQuestion(q);
    assert.equal(r.allowed, false, "باید رد شود: " + q);
    assert.equal(r.message, REFUSAL_MESSAGE);
  }
});

test("ورودی خالی یا بیش از حد طولانی خطای مناسب می‌دهد", () => {
  const empty = validateQuestion("   ");
  assert.equal(empty.allowed, false);
  assert.equal(empty.reason, "empty");
  const long = validateQuestion("میانگین نمرات " + "الف".repeat(700));
  assert.equal(long.allowed, false);
  assert.equal(long.reason, "too_long");
});

test("کلاینت Gemini: درخواست رسمی با هدر کلید و مدل gemini-2.5-flash", async () => {
  let captured = null;
  const fakeFetch = async (url, options) => {
    captured = { url, options };
    return new Response(
      JSON.stringify({ candidates: [{ content: { parts: [{ text: "گزارش فارسی آزمایشی" }] } }] }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  };
  const result = await generateGeminiReport({
    apiKey: "test-key-123",
    system: "دستور سیستمی",
    userPrompt: "داده‌های آزمایشی",
    fetchImpl: fakeFetch,
  });
  assert.equal(result.text, "گزارش فارسی آزمایشی");
  assert.equal(result.model, "gemini-2.5-flash");
  assert.match(captured.url, /generativelanguage\.googleapis\.com\/v1beta\/models\/gemini-2\.5-flash:generateContent$/);
  assert.equal(captured.options.method, "POST");
  assert.equal(captured.options.headers["x-goog-api-key"], "test-key-123");
  assert.equal(captured.options.headers.Authorization, undefined);
  const body = JSON.parse(captured.options.body);
  assert.equal(body.systemInstruction.parts[0].text, "دستور سیستمی");
  assert.equal(body.contents[0].parts[0].text, "داده‌های آزمایشی");
  assert.ok(body.generationConfig.maxOutputTokens > 0);
});

test("کلاینت Gemini: نبود کلید، خطای احراز هویت، سهمیه و پاسخ خالی", async () => {
  await assert.rejects(
    () => generateGeminiReport({ apiKey: "", system: "s", userPrompt: "p" }),
    (err) => err instanceof GeminiError && err.status === 503 && err.code === "MISSING_KEY"
  );

  const authFetch = async () =>
    new Response(JSON.stringify({ error: { message: "API key not valid. Please pass a valid API key." } }), { status: 400 });
  await assert.rejects(
    () => generateGeminiReport({ apiKey: "secret-key-xyz", system: "s", userPrompt: "p", fetchImpl: authFetch }),
    (err) => {
      assert.ok(err instanceof GeminiError);
      assert.equal(err.status, 502);
      assert.equal(err.code, "AUTH");
      assert.ok(!err.message.includes("secret-key-xyz"));
      return true;
    }
  );

  const quotaFetch = async () => new Response(JSON.stringify({ error: { message: "Quota exceeded" } }), { status: 429 });
  await assert.rejects(
    () => generateGeminiReport({ apiKey: "k", system: "s", userPrompt: "p", fetchImpl: quotaFetch, models: ["gemini-2.5-flash"] }),
    (err) => err.code === "UPSTREAM_QUOTA" && err.status === 429
  );

  const blockedFetch = async () =>
    new Response(JSON.stringify({ candidates: [{ finishReason: "SAFETY", content: { parts: [] } }] }), { status: 200 });
  await assert.rejects(
    () => generateGeminiReport({ apiKey: "k", system: "s", userPrompt: "p", fetchImpl: blockedFetch }),
    (err) => err.code === "EMPTY_RESPONSE" && err.status === 422
  );
});

test("کلاینت Gemini: مدل جایگزین هنگام 404 و پایان مهلت زمانی", async () => {
  const seenModels = [];
  const fallbackFetch = async (url) => {
    seenModels.push(url.includes("gemini-2.5-flash") ? "gemini-2.5-flash" : "gemini-2.0-flash");
    if (url.includes("gemini-2.5-flash")) return new Response(JSON.stringify({ error: { message: "not found" } }), { status: 404 });
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "پاسخ مدل جایگزین" }] } }] }), { status: 200 });
  };
  const res = await generateGeminiReport({ apiKey: "k", system: "s", userPrompt: "p", fetchImpl: fallbackFetch });
  assert.equal(res.model, "gemini-2.0-flash");
  assert.deepEqual(seenModels, ["gemini-2.5-flash", "gemini-2.0-flash"]);

  const timeoutFetch = (url, options) =>
    new Promise((resolve, reject) => {
      options.signal.addEventListener("abort", () => {
        const err = new Error("aborted");
        err.name = "AbortError";
        reject(err);
      });
    });
  await assert.rejects(
    () => generateGeminiReport({ apiKey: "k", system: "s", userPrompt: "p", fetchImpl: timeoutFetch, timeoutMs: 30 }),
    (err) => err instanceof GeminiError && err.code === "TIMEOUT" && err.status === 504
  );
});

test("محدودیت تعداد درخواست هر کاربر", () => {
  resetRateLimitsForTests();
  for (let i = 0; i < 15; i++) assert.equal(checkRateLimit("u:test@example.com", 15).allowed, true);
  assert.equal(checkRateLimit("u:test@example.com", 15).allowed, false);
  assert.equal(checkRateLimit("u:other@example.com", 15).allowed, true);
  resetRateLimitsForTests();
});
