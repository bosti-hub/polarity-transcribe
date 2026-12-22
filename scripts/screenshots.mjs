// Takes the Store and README screenshots again: node scripts/screenshots.mjs [folder] [part of a name]
//
// Builds the browser preview with the example study in it (scripts/screenshots.vite.mjs), opens it in
// a separate, empty Chrome at 1920 x 1080 and clicks to every screen, in English and Dutch. Nothing
// of your own data is used. Set CHROME to Chrome's or Edge's path when it is not found.
import { unzipSync } from "fflate";
import { build } from "vite";
import { fileURLToPath, URL } from "node:url";
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const OUT = process.argv[2] ?? at("../docs/store/screenshots");
mkdirSync(OUT, { recursive: true });
const CHROME = process.env.CHROME ?? (process.platform === "win32" ? "C:/Program Files/Google/Chrome/Application/chrome.exe" : "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome");
await build({ configFile: at("screenshots.vite.mjs"), logLevel: "error" });
const audio = Buffer.from(unzipSync(readFileSync(at("../src-tauri/resources/demo/polarity-demo.zip")))["interviews/1/playback.m4a"]);
const only = process.argv[3];
const type = { html: "text/html", js: "text/javascript", css: "text/css", m4a: "audio/mp4", svg: "image/svg+xml", woff2: "font/woff2", png: "image/png" };
const server = createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, "http://x").pathname); if (p === "/") p = "/index.html";
  const f = at("../target/screenshots") + p, sound = p === "/playback.m4a";
  if (!sound && !existsSync(f)) return r.writeHead(404).end();
  const b = sound ? audio : readFileSync(f), h = { "content-type": type[f.split(".").pop()] ?? "application/octet-stream", "accept-ranges": "bytes" };
  const m = /bytes=(\d+)-(\d*)/.exec(q.headers.range ?? "");
  if (m) { const a = +m[1], e = m[2] ? +m[2] : b.length - 1; r.writeHead(206, { ...h, "content-range": `bytes ${a}-${e}/${b.length}`, "content-length": e - a + 1 }).end(b.subarray(a, e + 1)); }
  else r.writeHead(200, { ...h, "content-length": b.length }).end(b);
}).listen(0, "127.0.0.1");
await new Promise((r) => server.once("listening", r));
const base = `http://127.0.0.1:${server.address().port}/`;
const profile = mkdtempSync(tmpdir() + "/pt-shots-");
const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--hide-scrollbars", "--force-color-profile=srgb", "--mute-audio", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
const wsUrl = await new Promise((r) => chrome.stderr.on("data", (d) => { const m = /ws:\/\/\S+/.exec(String(d)); if (m) r(m[0]); }));
const port = new URL(wsUrl).port;
const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page");
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let n = 0; const wait = new Map(); const errors = [];
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { wait.get(m.id)?.(m); wait.delete(m.id); } else if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text); };
const send = (method, params = {}) => new Promise((r) => { wait.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); });
await send("Runtime.enable"); await send("Page.enable");
await send("Emulation.setDeviceMetricsOverride", { width: +(process.env.W ?? 1920), height: +(process.env.H ?? 1080), deviceScaleFactor: 1, mobile: false });
const js = async (x) => { const r = await send("Runtime.evaluate", { expression: `(async()=>{${x}})()`, awaitPromise: true, returnByValue: true }); if (r.result.exceptionDetails) throw new Error(r.result.exceptionDetails.exception.description + "\n" + x); return r.result.result.value; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const HELP = `const vis=(e)=>e.getClientRects().length>0; const name=(e)=>(e.getAttribute("aria-label")||e.innerText||"").trim().replace(/\\s+/g," "); const all=(re)=>[...document.querySelectorAll("button,[role=tab],[role=radio],[role=menuitem],[role=switch],a")].filter((e)=>vis(e)&&re.test(name(e)));`;
const click = async (re, i = 0) => { const ok = await js(`${HELP} const e=all(${re})[${i}]; if(!e) return all(/./).map(name).slice(0,60); e.scrollIntoView({block:"nearest"}); e.click(); return true;`); if (ok !== true) throw new Error(`no ${re}: ${ok.join(" | ")}`); await sleep(450); };
const open = async (lang, q = "") => { await js("try { localStorage.clear(); localStorage.setItem(\"pt.interviewLanguage\", \"" + lang + "\") } catch {}"); await send("Page.navigate", { url: `${base}?lang=${lang}${q}` }); await sleep(900); };
const shot = async (name) => { await js(`document.activeElement?.blur?.();`); await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 960, y: 1078 }); await sleep(500); const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(`${OUT}/${name}.png`, Buffer.from(r.result.data, "base64")); console.log(name); };
const T = { en: { study: /^Workload among/, analysis: /^Analysis$/, codes: /^Codes$/, exp: /^Export$/, quotes: /^Quotes/, neu: /^New (transcription|interview)$/, rec: /^Record an/, neutral: /^Neutral$/, batch: /^Batch/, choose: /^Choose folder$/, srt: /^\.srt$/, embed: /subtitles in the video/, practice: /Practise/ }, nl: { study: /^Workload among/, analysis: /^Analyse$/, codes: /^Codes$/, exp: /^Exporteren$|^Exporteer$/, quotes: /^Citaten/, neu: /^Nieuw(e transcriptie| interview)$/, rec: /^Neem een|^\(?Online\)?|opnemen/i, neutral: /^Neutraal$/, batch: /^Batch/, choose: /^Map kiezen$/, srt: /^\.srt$/, embed: /in de video zetten/ } };
const editor = async (l) => { await open(l); await js(`${HELP} const row=[...document.querySelectorAll("*")].filter((e)=>e.children.length===0&&e.textContent.trim()==="Interview P01"&&vis(e))[0]; row.click();`); await sleep(1500); };
const jobs = {
  "01-editor": async (l) => editor(l),
  "02-analysis": async (l) => { await open(l); await click(T[l].study); await click(T[l].analysis); await sleep(600); },
  "03-codes": async (l) => { await editor(l); await click(T[l].codes); await sleep(400); await js(`const s=[...document.querySelectorAll("*")].find((e)=>e.scrollHeight>e.clientHeight+400&&e.clientHeight>500); s?.scrollTo(0,330);`); },
  "04-quotes": async (l) => { await editor(l); await click(T[l].exp); await js(`${HELP} const d=document.querySelector("[role=dialog]"); [...d.querySelectorAll("button")].find((e)=>${T[l].quotes}.test(name(e))).click();`); await sleep(300); await click(T[l].neutral); },
  "05-record": async (l) => { await open(l); await click(T[l].neu); await click(T[l].rec); await sleep(700); },
  "06-welcome": async (l) => { await open(l, "&welcome&empty"); await click(l === "nl" ? /^Nederlands$/ : /^English$/); await sleep(500); },
  "07-batch": async (l) => { await open(l); await click(T[l].batch); await click(T[l].choose); await sleep(1800); await click(T[l].srt); await click(T[l].embed); await sleep(400); },
};
try {
  for (const l of ["en", "nl"]) for (const [k, f] of Object.entries(jobs)) { if (only && !k.includes(only)) continue; try { await f(l); } catch (e) { console.log("FAIL", l, k, e.message.slice(0, 900)); } await shot(`${l}-${k}`); }
} finally { console.log("errors", [...new Set(errors)].slice(0, 5)); ws.close(); server.close(); await new Promise((r) => { chrome.once("exit", r); chrome.kill(); }); rmSync(profile, { recursive: true, force: true }); }
