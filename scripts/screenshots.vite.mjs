// The browser preview (src/lib/mock.ts) with the example study in it, for scripts/screenshots.mjs.
import { unzipSync, strFromU8 } from "fflate";
import { readFileSync } from "node:fs";
import { fileURLToPath, URL } from "node:url";
import base from "../vite.config.ts";

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const zip = unzipSync(readFileSync(at("../src-tauri/resources/demo/polarity-demo.zip")));
const read = (name) => JSON.parse(strFromU8(zip[name]));
const demo = JSON.stringify({
  manifest: read("polarity-transcribe.json"),
  project: read("interviews/1/project.json"),
  transcript: read("interviews/1/transcript.json"),
  extras: read("interviews/1/extras.json"),
});
const extra = `
const DEMO = ${demo};
const Q = new URLSearchParams(location.search);
const LANG = Q.get("lang") ?? "en";
settings = { ...settings, uiLanguage: LANG, theme: "light", coderName: "", showTutorial: false, glossary: [] };
const demoStudy = { voiceRecognition: false, customTags: [], hiddenTags: [], codebookLog: [], languageModel: false, ...DEMO.manifest.study };
const demoProject = { hasRecordings: true, splitStereo: null, dir: "C:/demo", layout: "single", ...DEMO.project };
let demoExtras = { anonymize: [], customTags: [], quotes: [], codings: [], ...DEMO.extras };
const EMPTY = Q.get("empty") !== null;
export async function mockInvoke(cmd, args = {}) {
  switch (cmd) {
    case "list_projects": return EMPTY ? [] : [demoProject];
    case "list_studies": return EMPTY ? [] : [demoStudy];
    case "get_project": return demoProject;
    case "load_transcript": return structuredClone(DEMO.transcript);
    case "load_extras": return structuredClone(demoExtras);
    case "save_extras": demoExtras = args.extras; return;
    case "save_transcript": return;
    case "has_demo": return true;
    case "list_media": {
      const nl = LANG === "nl", root = String(args.paths[0]);
      return [...[1, 2, 3, 4, 5, 6, 7].map((i) => root + (nl ? "/week " + i + " - hoorcollege.mp4" : "/week " + i + " - lecture.mp4")), root + (nl ? "/gastcolleges/gastcollege Jansen.mov" : "/guest lectures/guest lecture Jansen.mov")].map((path) => ({ path, root }));
    }
    case "load_manual": case "load_report": return null;
    case "voice_overview": return { people: [] };
    case "recover_recordings": return { made: [], failed: [] };
  }
  const out = await mockInvokeBase(cmd, args);
  if (cmd === "recording_devices") return { ...out, microphones: [{ id: "mic-2", name: "Headset microphone", isDefault: true, transport: "usb" }], outputs: [{ id: "out-2", name: "Headphones", isDefault: true, transport: "usb" }] };
  if (cmd === "app_info") return { ...out, version: "1.0.1", os: "macos", cpuName: "Apple M2", gpu: "Apple M2" };
  return out;
}
`;
export default {
  ...base,
  root: at(".."),
  build: { ...base.build, outDir: at("../target/screenshots"), emptyOutDir: true },
  plugins: [{ name: "demo", enforce: "pre", transform(code, id) {
    if (id.endsWith("/src/lib/api.ts")) return code.replace("function mockAudioUrl(): string {", 'function mockAudioUrl(): string {\n  if (location.port) return "/playback.m4a";');
    if (!id.endsWith("/src/lib/mock.ts")) return;
    if (!/export async function mockInvoke\(/.test(code)) throw new Error("mockInvoke not found");
    return code.replace("export async function mockInvoke(", "async function mockInvokeBase(") + extra;
  } }, ...base.plugins],
};
