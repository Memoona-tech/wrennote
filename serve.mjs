import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const OUT_DIR = path.resolve("out");
const PORT = Number(process.env.PORT || 3456);
const HOST = process.env.HOST || "0.0.0.0";

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
};

const server = http.createServer((req, res) => {
  const reqPath = (req.url || "/").split("?")[0];
  let safePath = path.normalize(reqPath).replace(/^(\.\.[/\\])+/, "");
  if (safePath === "/" || safePath === "\\") {
    safePath = "index.html";
  }
  let filePath = path.join(OUT_DIR, safePath);

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    const htmlCandidate = filePath + ".html";
    if (fs.existsSync(htmlCandidate)) {
      filePath = htmlCandidate;
    } else {
      filePath = path.join(OUT_DIR, "index.html");
    }
  }

  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
    "Cache-Control": ext === ".html" || filePath.endsWith("sw.js")
      ? "no-cache"
      : "public, max-age=31536000, immutable",
  });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, HOST, () => {
  console.log(`Wrennote offline bundle running at:`);
  console.log(`  Local:   http://localhost:${PORT}`);
  const nets = os.networkInterfaces();
  for (const entries of Object.values(nets)) {
    for (const info of entries || []) {
      if (info.family === "IPv4" && !info.internal) {
        console.log(`  LAN:     http://${info.address}:${PORT}`);
      }
    }
  }
});
