import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { extname, join, resolve, sep } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const site = join(import.meta.dirname, "_site");
const TYPES = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2" };
const BROWSERS = [
  process.env.BROWSER_PATH,
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
];

const browser = BROWSERS.find((path) => path && existsSync(path));
if (!browser) throw new Error("No Chrome or Edge found. Set BROWSER_PATH to the browser file.");
if (!existsSync(join(site, "resume.html"))) throw new Error("Run node build.mjs first.");

const server = createServer((request, response) => {
  const file = resolve(site, "." + decodeURIComponent(new URL(request.url, "http://localhost").pathname));
  if (!file.startsWith(site + sep) || !extname(file) || !existsSync(file)) return response.writeHead(404).end();
  response.writeHead(200, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream" }).end(readFileSync(file));
});
await new Promise((done) => server.listen(0, "127.0.0.1", done));

const userData = mkdtempSync(join(tmpdir(), "resume-pdf-"));
const portFile = join(userData, "DevToolsActivePort");
const child = spawn(
  browser,
  ["--headless=new", "--disable-gpu", "--disable-extensions", "--no-first-run", "--remote-debugging-port=0", `--user-data-dir=${userData}`, "about:blank"],
  { stdio: "ignore" }
);
const limit = setTimeout(() => {
  console.error("The browser did not finish in 60 seconds.");
  child.kill();
  process.exit(1);
}, 60000);

async function connect() {
  while (!existsSync(portFile) || !readFileSync(portFile, "utf8").includes("\n")) await sleep(100);
  const [port, path] = readFileSync(portFile, "utf8").trim().split("\n");
  const socket = new WebSocket(`ws://127.0.0.1:${port}${path}`);
  await new Promise((done, fail) => {
    socket.onopen = done;
    socket.onerror = () => fail(new Error("Could not connect to the browser."));
  });
  const waiting = new Map();
  let last = 0;
  socket.onmessage = ({ data }) => {
    const { id, result, error } = JSON.parse(data);
    const call = waiting.get(id);
    if (!call) return;
    waiting.delete(id);
    if (error) call.fail(new Error(error.message));
    else call.done(result);
  };
  return (method, params = {}, sessionId) =>
    new Promise((done, fail) => {
      waiting.set(++last, { done, fail });
      socket.send(JSON.stringify({ id: last, method, params, sessionId }));
    });
}

const send = await connect();
const { targetId } = await send("Target.createTarget", { url: `http://127.0.0.1:${server.address().port}/resume.html` });
const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
const READY = `location.pathname === "/resume.html" && document.readyState === "complete" && document.fonts.ready.then(() => true)`;
while (!(await send("Runtime.evaluate", { expression: READY, awaitPromise: true, returnByValue: true }, sessionId)).result.value) await sleep(100);
async function print(scale) {
  const { data } = await send("Page.printToPDF", { scale, preferCSSPageSize: true, paperWidth: 8.27, paperHeight: 11.69, generateTaggedPDF: true }, sessionId);
  const file = Buffer.from(data, "base64");
  return { file, scale, pages: (file.toString("latin1").match(/\/Type\s*\/Page\b/g) ?? []).length };
}
const fullSize = await print(1);
let printed = fullSize;
for (const scale of [0.98, 0.96, 0.94, 0.92, 0.9]) {
  if (printed.pages === 1) break;
  printed = await print(scale);
}
if (printed.pages > 1) printed = fullSize;
writeFileSync(join(site, "resume.pdf"), printed.file);

const exited = child.exitCode === null ? new Promise((done) => child.on("exit", done)) : undefined;
send("Browser.close").catch(() => {});
await Promise.race([exited, sleep(30000)]);
clearTimeout(limit);
server.close();
server.closeAllConnections();
try {
  rmSync(userData, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 });
} catch {
  console.log(`Could not remove ${userData}.`);
}

const { pages, scale } = printed;
console.log(`Wrote _site/resume.pdf, ${pages} page${pages === 1 ? "" : "s"} at ${scale * 100}% size.`);
if (pages > 1) console.log("::warning::The résumé PDF is longer than one page.");
process.exit();
