// کلاینت رسمی Google Gemini (فقط سمت سرور؛ کلید هرگز به مرورگر فرستاده نمی‌شود)
import {
  GEMINI_API_BASE,
  GEMINI_MODELS,
  GEMINI_TIMEOUT_MS,
  GEMINI_MAX_OUTPUT_TOKENS,
} from "./config.js";

export class GeminiError extends Error {
  constructor(message, status = 502, code = "AI_ERROR") {
    super(message);
    this.name = "GeminiError";
    this.status = status;
    this.code = code;
  }
}

const MAX_PROMPT_CHARS = 32000;

function extractText(data) {
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return "";
  return parts
    .map((p) => (typeof p?.text === "string" ? p.text : ""))
    .join("")
    .trim();
}

const SAFETY_SETTINGS = [
  { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_MEDIUM_AND_ABOVE" },
  { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_MEDIUM_AND_ABOVE" },
  { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_MEDIUM_AND_ABOVE" },
  { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_MEDIUM_AND_ABOVE" },
];

export async function generateGeminiReport({
  apiKey,
  system,
  userPrompt,
  fetchImpl = fetch,
  timeoutMs = GEMINI_TIMEOUT_MS,
  maxOutputTokens = GEMINI_MAX_OUTPUT_TOKENS,
  models = GEMINI_MODELS,
}) {
  if (!apiKey || !String(apiKey).trim()) {
    throw new GeminiError("کلید سرویس Gemini (GEMINI_API_KEY) در تنظیمات سرور ثبت نشده است.", 503, "MISSING_KEY");
  }
  const prompt = String(userPrompt ?? "").trim();
  if (!prompt) throw new GeminiError("متن درخواست تحلیل خالی است.", 400, "EMPTY_PROMPT");
  if (prompt.length > MAX_PROMPT_CHARS) {
    throw new GeminiError("حجم داده ارسالی به سرویس هوش مصنوعی بیش از حد مجاز است.", 413, "PROMPT_TOO_LARGE");
  }

  let lastError = null;
  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response;
    try {
      response = await fetchImpl(`${GEMINI_API_BASE}/models/${encodeURIComponent(model)}:generateContent`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": String(apiKey).trim(),
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: String(system || "") }] },
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.25,
            topP: 0.9,
            maxOutputTokens,
            responseMimeType: "text/plain",
          },
          safetySettings: SAFETY_SETTINGS,
        }),
        signal: controller.signal,
      });
    } catch (error) {
      clearTimeout(timer);
      if (error?.name === "AbortError") {
        throw new GeminiError("زمان پاسخ سرویس هوش مصنوعی به پایان رسید؛ دوباره تلاش کنید.", 504, "TIMEOUT");
      }
      throw new GeminiError("ارتباط با سرویس هوش مصنوعی برقرار نشد؛ اتصال سرور را بررسی کنید.", 502, "NETWORK");
    }
    clearTimeout(timer);

    const data = await response.json().catch(() => null);

    if (response.ok) {
      const text = extractText(data);
      if (text) return { text, model };
      const reason = data?.promptFeedback?.blockReason || data?.candidates?.[0]?.finishReason || "";
      throw new GeminiError(
        "پاسخ سرویس هوش مصنوعی قابل استفاده نبود" + (reason ? " (" + reason + ")" : "") + "؛ دوباره تلاش کنید.",
        422,
        "EMPTY_RESPONSE"
      );
    }

    const upstreamMessage = String(data?.error?.message || "");
    if (response.status === 404 && i < models.length - 1) {
      lastError = new GeminiError("مدل انتخاب‌شده در سرویس Gemini در دسترس نیست.", 502, "MODEL_NOT_FOUND");
      continue;
    }
    if (response.status === 401 || response.status === 403 || (response.status === 400 && /api key/i.test(upstreamMessage))) {
      throw new GeminiError(
        "کلید سرویس هوش مصنوعی نامعتبر است یا دسترسی ندارد؛ مقدار GEMINI_API_KEY را بررسی کنید.",
        502,
        "AUTH"
      );
    }
    if (response.status === 429) {
      throw new GeminiError("سهمیه یا محدودیت درخواست سرویس هوش مصنوعی پر شده است؛ کمی بعد دوباره تلاش کنید.", 429, "UPSTREAM_QUOTA");
    }
    if (response.status === 400) {
      throw new GeminiError("درخواست ارسالی به سرویس هوش مصنوعی نامعتبر بود.", 502, "BAD_REQUEST");
    }
    if (response.status === 404) {
      throw new GeminiError("مدل انتخاب‌شده در سرویس Gemini در دسترس نیست.", 502, "MODEL_NOT_FOUND");
    }
    throw new GeminiError("سرویس هوش مصنوعی موقتاً خطا داد؛ دوباره تلاش کنید.", 502, "UPSTREAM_ERROR");
  }
  throw lastError || new GeminiError("سرویس هوش مصنوعی در دسترس نیست.", 502, "UNAVAILABLE");
}
