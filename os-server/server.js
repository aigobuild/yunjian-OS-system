import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const APP_DIR = path.join(ROOT, "projects/arthuros-physics-box");
const BUILD_DIR = path.join(HERE, "builds");
const SHOT_DIR = path.join(HERE, "screenshots");
const BOTS_FILE = path.join(HERE, "bots.json");
const FLOW_FILE = path.join(HERE, "flow.json");
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PORT = 8126;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".mp4": "video/mp4",
  ".json": "application/json; charset=utf-8",
  ".ico": "image/x-icon"
};

function send(res, status, body, type = "application/json; charset=utf-8") {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

async function readBody(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const text = Buffer.concat(chunks).toString("utf8");
  if (!text) return {};
  try { return JSON.parse(text); } catch { return {}; }
}

async function readJson(file, fallback) {
  try { return JSON.parse(await fs.readFile(file, "utf8")); } catch { return fallback; }
}

function slug(name) {
  const base = String(name || "build").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 34) || "build";
  return `${base}-${Date.now().toString(36)}`;
}

function sanitize(html) {
  return String(html || "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript:/gi, "");
}

function wrapHtml(inner) {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ArthurOS build</title><style>body{margin:0;font:15px/1.5 system-ui;background:#f7f7f5;color:#161616}header{padding:14px 18px;background:#161616;color:#fff;font-weight:600}main{padding:22px}.block{margin:0 0 14px;padding:18px;border:1px solid #ddd;border-radius:10px;background:#fff}.pill{display:inline-block;padding:4px 10px;border-radius:999px;background:#dbeafe;color:#1d4ed8;font-size:12px}</style></head><body>${inner}</body></html>`;
}

async function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel.endsWith("/")) rel += "index.html";
  const file = path.resolve(ROOT, "." + rel);
  if (!file.startsWith(ROOT)) return send(res, 403, { error: "forbidden" });
  try {
    const stat = await fs.stat(file);
    if (stat.isDirectory()) return serveStatic(req, res, pathname + "/index.html");
    const data = await fs.readFile(file);
    send(res, 200, data, MIME[path.extname(file).toLowerCase()] || "application/octet-stream");
  } catch {
    send(res, 404, { error: "not found" });
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  const { pathname } = url;

  try {
    if (pathname === "/api/status") {
      return send(res, 200, { ok: true, chrome: Boolean(CHROME), bots: (await readJson(BOTS_FILE, [])).length });
    }

    if (pathname === "/api/bots" && req.method === "GET") {
      return send(res, 200, await readJson(BOTS_FILE, []));
    }

    if (pathname === "/api/bots" && req.method === "POST") {
      const body = await readBody(req);
      const name = String(body.name || "").trim();
      if (!name) return send(res, 400, { error: "name required" });
      const bots = await readJson(BOTS_FILE, []);
      const bot = {
        id: slug(name),
        name,
        role: String(body.role || "General").trim(),
        prompt: String(body.prompt || "").trim(),
        color: String(body.color || "#60a5fa"),
        createdAt: new Date().toISOString()
      };
      bots.push(bot);
      await fs.writeFile(BOTS_FILE, JSON.stringify(bots, null, 2));
      return send(res, 201, bot);
    }

    if (pathname === "/api/bots" && req.method === "DELETE") {
      const id = url.searchParams.get("id");
      const bots = await readJson(BOTS_FILE, []);
      const next = bots.filter(b => b.id !== id);
      await fs.writeFile(BOTS_FILE, JSON.stringify(next, null, 2));
      return send(res, 200, { ok: true });
    }

    if (pathname === "/api/flow" && req.method === "GET") {
      return send(res, 200, await readJson(FLOW_FILE, []));
    }

    if (pathname === "/api/flow" && req.method === "POST") {
      const body = await readBody(req);
      const steps = Array.isArray(body.steps) ? body.steps.slice(0, 20).map(s => String(s).trim()).filter(Boolean) : [];
      await fs.writeFile(FLOW_FILE, JSON.stringify(steps, null, 2));
      return send(res, 200, { ok: true, steps });
    }

    if (pathname === "/api/render" && req.method === "POST") {
      const body = await readBody(req);
      const name = String(body.name || "build");
      const inner = sanitize(body.html || "");
      const fileBase = slug(name);
      const filePath = path.join(BUILD_DIR, `${fileBase}.html`);
      await fs.writeFile(filePath, wrapHtml(inner));
      const shotPath = path.join(SHOT_DIR, `${fileBase}.png`);
      let screenshot = null;
      let browser;
      try {
        browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ["--no-sandbox"] });
        const page = await browser.newPage({ viewport: { width: 1100, height: 720 } });
        await page.goto(`file://${filePath}`);
        await page.screenshot({ path: shotPath, fullPage: true });
        screenshot = `/os-server/screenshots/${fileBase}.png`;
      } catch (e) {
        screenshot = `error: ${e.message}`;
      } finally {
        if (browser) await browser.close();
      }
      return send(res, 201, {
        id: fileBase,
        url: `/os-server/builds/${fileBase}.html`,
        screenshot
      });
    }

    if (pathname === "/api/save-build" && req.method === "POST") {
      const body = await readBody(req);
      const id = String(body.id || "");
      if (!/^[a-z0-9-]+$/i.test(id)) return send(res, 400, { error: "bad id" });
      const filePath = path.join(BUILD_DIR, `${id}.html`);
      await fs.writeFile(filePath, wrapHtml(sanitize(body.html || "")));
      return send(res, 200, { ok: true });
    }

    if (pathname.startsWith("/api/")) return send(res, 404, { error: "unknown api" });
    return serveStatic(req, res, pathname);
  } catch (e) {
    return send(res, 500, { error: e.message });
  }
});

await fs.mkdir(BUILD_DIR, { recursive: true });
await fs.mkdir(SHOT_DIR, { recursive: true });
server.listen(PORT, "127.0.0.1", () => console.log(`ArthurOS server on http://127.0.0.1:${PORT}`));
