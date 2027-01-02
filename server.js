// Local Node Server supporting /api/auth and /api/returns-pin with environment variables
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import authHandler from "./api/auth.js";
import returnsPinHandler from "./api/returns-pin.js";
import adminDbHandler from "./api/admin-db.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8080);

// Optional .env loader (never commit .env)
const envFile = path.join(__dirname, ".env");
if (fs.existsSync(envFile)) {
  fs.readFileSync(envFile, "utf8").split(/\r?\n/).forEach((line) => {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, "");
  });
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".json": "application/json; charset=utf-8",
};

function readBody(req) {
  return new Promise((resolve) => {
    let data = "";
    req.on("data", (chunk) => { data += chunk; if (data.length > 1e6) req.destroy(); });
    req.on("end", () => resolve(data));
  });
}

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || "/").split("?")[0];

  if (urlPath === "/api/auth" || urlPath === "/api/returns-pin" || urlPath === "/api/admin-db") {
    req.body = req.method === "POST" ? await readBody(req) : "";
    if (urlPath === "/api/auth") return authHandler(req, res);
    if (urlPath === "/api/returns-pin") return returnsPinHandler(req, res);
    return adminDbHandler(req, res);
  }

  // Block direct download of server/env/rules files
  if (
    urlPath.startsWith("/api/") ||
    urlPath === "/server.js" ||
    urlPath === "/.env" ||
    urlPath === "/firestore.rules" ||
    urlPath === "/vercel.json"
  ) {
    res.writeHead(403);
    return res.end("Forbidden");
  }

  let filePath = path.join(__dirname, urlPath === "/" ? "index.html" : urlPath);
  if (!filePath.startsWith(__dirname) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404);
    return res.end("Not found");
  }
  const ext = path.extname(filePath).toLowerCase();
  const headers = { "Content-Type": MIME[ext] || "application/octet-stream" };
  if (urlPath.startsWith("/images/") || urlPath.startsWith("/css/") || urlPath.startsWith("/js/")) {
    headers["Cache-Control"] = "public, max-age=31536000, immutable";
  }
  res.writeHead(200, headers);
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Super Fit server running at http://127.0.0.1:${PORT}`);
});
