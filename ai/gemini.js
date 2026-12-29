// کلاینت IranRouter با قالب OpenAI Chat Completions؛ فقط سمت سرور.
import { IRANROUTER_API_BASE, IRANROUTER_DEFAULT_MODEL, GEMINI_TIMEOUT_MS, GEMINI_MAX_OUTPUT_TOKENS } from "./config.js";

export class GeminiError extends Error {
  constructor(message, status = 502, code = "AI_ERROR") {
    super(message);
    this.name = "IranRouterError";
    this.status = status;
    this.code = code;
  }
}

const MAX_PROMPT_CHARS = 32000;

function extractText(data) {
  const content = data?.choices?.[0]?.message?.content;
  if (typeof content === "string") return content.trim();
  if (Array.isArray(content)) {
    return content.map((part) => typeof part?.text === "string" ? part.text : "").join("").trim();
  }
  return "";
}

export async function generateGeminiReport({
  apiKey,
  model = IRANROUTER_DEFAULT_MODEL,
  system,
  userPrompt,
  fetchImpl = fetch,
  timeoutMs = GEMINI_TIMEOUT_MS,
  maxOutputTokens = GEMINI_MAX_OUTPUT_TOKENS,
}) {
  if (!apiKey || !String(apiKey).trim()) {
    throw new GeminiError("کلید ایران‌روتر (IRANROUTER_API_KEY) در تنظیمات سرور ثبت نشده است.", 503, "MISSING_KEY");
  }
  const prompt = String(userPrompt ?? "").trim();
  if (!prompt) throw new GeminiError("متن درخواست تحلیل خالی است.", 400, "EMPTY_PROMPT");
  if (prompt.length > MAX_PROMPT_CHARS) {
    throw new GeminiError("حجم داده ارسالی به سرویس هوش مصنوعی بیش از حد مجاز است.", 413, "PROMPT_TOO_LARGE");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response;
  try {
    response = await fetchImpl(`${IRANROUTER_API_BASE}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + String(apiKey).trim(),
      },
      body: JSON.stringify({
        model: String(model || IRANROUTER_DEFAULT_MODEL),
        messages: [
          { role: "system", content: String(system || "") },
          { role: "user", content: prompt },
        ],
        temperature: 0.25,
        top_p: 0.9,
        max_tokens: maxOutputTokens,
        stream: false,
      }),
      signal: controller.signal,
    });
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new GeminiError("زمان پاسخ سرویس هوش مصنوعی به پایان رسید؛ دوباره تلاش کنید.", 504, "TIMEOUT");
    }
    throw new GeminiError("ارتباط با ایران‌روتر برقرار نشد؛ اتصال سرور را بررسی کنید.", 502, "NETWORK");
  } finally {
    clearTimeout(timer);
  }

  const data = await response.json().catch(() => null);
  if (response.ok) {
    const text = extractText(data);
    if (text) return { text, model: data?.model || model };
    throw new GeminiError("ایران‌روتر پاسخ متنی قابل استفاده‌ای برنگرداند.", 422, "EMPTY_RESPONSE");
  }

  const upstreamMessage = String(data?.error?.message || data?.message || "");
  if (response.status === 401 || response.status === 403) {
    throw new GeminiError("کلید ایران‌روتر نامعتبر است یا به این مدل دسترسی ندارد؛ IRANROUTER_API_KEY و اعتبار حساب را بررسی کنید.", 502, "AUTH");
  }
  if (response.status === 402 || response.status === 429) {
    throw new GeminiError("اعتبار یا سهمیه ایران‌روتر کافی نیست؛ موجودی و محدودیت‌های حساب را بررسی کنید.", 429, "UPSTREAM_QUOTA");
  }
  if (response.status === 404) {
    throw new GeminiError("مدل یا مسیر در ایران‌روتر پیدا نشد؛ مقدار IRANROUTER_MODEL را بررسی کنید.", 502, "MODEL_NOT_FOUND");
  }
  if (response.status === 400) {
    throw new GeminiError("درخواست ارسالی به ایران‌روتر نامعتبر بود." + (upstreamMessage ? " " + upstreamMessage.slice(0, 180) : ""), 502, "BAD_REQUEST");
  }
  throw new GeminiError("ایران‌روتر موقتاً خطا داد؛ کمی بعد دوباره تلاش کنید.", 502, "UPSTREAM_ERROR");
}
