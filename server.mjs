// سرور Node.js برای میزبانی روی Render (بدون وابستگی به Cloudflare)
// فایل‌های public/ را سرو می‌کند و مسیرهای /api/* را به همان onRequest موجود می‌دهد.
import http from "node:http";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { onRequest } from "./api.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, "public");
const PORT = Number(process.env.PORT) || 3000;
const MAX_API_BODY = 1024 * 1024;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".txt": "text/plain; charset=utf-8",
  ".map": "application/json; charset=utf-8",
};

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_API_BODY) {
        reject(Object.assign(new Error("حجم درخواست بیش از حد مجاز است."), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function cookieHeader(response) {
  if (typeof response.headers.getSetCookie === "function") {
    const list = response.headers.getSetCookie();
    return list.length ? list : null;
  }
  const raw = response.headers.get("set-cookie");
  return raw ? [raw] : null;
}

async function handleApi(req, res, url) {
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) value.forEach((v) => headers.append(key, v));
    else headers.set(key, value);
  }
  let body;
  if (!["GET", "HEAD"].includes(req.method || "GET")) body = await readBody(req);
  const request = new Request(url.toString(), {
    method: req.method,
    headers,
    body: body && body.length ? body : undefined,
  });
  const response = await onRequest({ request, env: process.env });
  res.statusCode = response.status;
  response.headers.forEach((value, key) => {
    if (key.toLowerCase() === "set-cookie") return;
    res.setHeader(key, value);
  });
  const cookies = cookieHeader(response);
  if (cookies) res.setHeader("Set-Cookie", cookies);
  const buffer = Buffer.from(await response.arrayBuffer());
  res.end(buffer);
}

async function handleStatic(req, res, url) {
  if (!["GET", "HEAD"].includes(req.method || "GET")) {
    res.writeHead(405, { "Content-Type": "text/plain; charset=utf-8", Allow: "GET, HEAD" });
    res.end("Method Not Allowed");
    return;
  }
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    res.writeHead(400, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Bad Request");
    return;
  }
  if (pathname === "/") pathname = "/index.html";
  const filePath = path.resolve(PUBLIC_DIR, "." + pathname);
  if (filePath !== PUBLIC_DIR && !filePath.startsWith(PUBLIC_DIR + path.sep)) {
    res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Forbidden");
    return;
  }
  let stat;
  try {
    stat = await fs.stat(filePath);
  } catch {
    stat = null;
  }
  if (!stat || !stat.isFile()) {
    res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" });
    res.end("<!doctype html><html lang=\"fa\" dir=\"rtl\"><meta charset=\"utf-8\"><title>پیدا نشد</title><p>صفحه موردنظر پیدا نشد.</p></html>");
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  const type = MIME[ext] || "application/octet-stream";
  const headers = {
    "Content-Type": type,
    "Content-Length": stat.size,
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "X-Frame-Options": "SAMEORIGIN",
    "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=3600",
  };
  res.writeHead(200, headers);
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  const data = await fs.readFile(filePath);
  res.end(data);
}

const server = http.createServer(async (req, res) => {
  try {
    const proto = req.headers["x-forwarded-proto"]?.split(",")[0]?.trim() || (req.socket.encrypted ? "https" : "http");
    const host = req.headers["x-forwarded-host"] || req.headers.host || "localhost";
    // روی Render نشانی عمومی سرویس از RENDER_EXTERNAL_URL خوانده می‌شود تا بررسی Origin درست کار کند.
    const configuredOrigin = (process.env.APP_ORIGIN || process.env.RENDER_EXTERNAL_URL || "").trim().replace(/\/+$/, "");
    const url = new URL(req.url || "/", configuredOrigin || `${proto}://${host}`);
    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
      await handleApi(req, res, url);
    } else {
      await handleStatic(req, res, url);
    }
  } catch (error) {
    console.error("request error:", error?.message || error);
    if (!res.headersSent) {
      res.writeHead(error?.status && error.status < 500 ? error.status : 500, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      });
    }
    res.end(JSON.stringify({ error: error?.status && error.status < 500 ? error.message : "خطای داخلی سرور" }));
  }
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Nomreyar server listening on http://0.0.0.0:${PORT}`);
});
