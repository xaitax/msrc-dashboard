// Bundles the extension into dist/ (load dist/ unpacked in brave://extensions).
import * as esbuild from "esbuild";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

const watch = process.argv.includes("--watch");
const common = { bundle: true, target: "chrome120", sourcemap: "linked", logLevel: "info", legalComments: "none" };

const builds = [
  { ...common, entryPoints: { background: "src/background/index.ts" }, format: "esm", outdir: "dist" },
  // A classic script applies the saved scheme before the dashboard stylesheet can paint.
  { ...common, entryPoints: { appearance: "src/dashboard/appearanceBoot.ts" }, format: "iife", outdir: "dist" },
  // Content scripts cannot be ES modules — classic IIFE.
  { ...common, entryPoints: { content: "src/content/index.ts" }, format: "iife", outdir: "dist" },
  {
    ...common,
    entryPoints: { dashboard: "src/dashboard/main.tsx" },
    format: "esm",
    outdir: "dist",
    jsx: "automatic",
    jsxImportSource: "preact",
  },
];

rmSync("dist", { recursive: true, force: true });
mkdirSync("dist", { recursive: true });
cpSync("static", "dist", { recursive: true });
// Fonts (Instrument Sans, SIL OFL) live in static/fonts/ and are copied with the rest.
cpSync("LICENSE", "dist/LICENSE");
mkdirSync("dist/licenses", { recursive: true });
cpSync("node_modules/preact/LICENSE", "dist/licenses/preact-LICENSE.txt");

/** Firefox (experimental): the same files with a Firefox manifest. Firefox has
 *  no extension service workers, so the background runs as a module event page. */
function firefoxCopy() {
  rmSync("dist-firefox", { recursive: true, force: true });
  cpSync("dist", "dist-firefox", { recursive: true });
  const m = JSON.parse(readFileSync("static/manifest.json", "utf8"));
  delete m.minimum_chrome_version;
  m.background = { scripts: ["background.js"], type: "module" };
  m.browser_specific_settings = { gecko: { id: "msrc-dashboard@xaitax.github.io", strict_min_version: "128.0", data_collection_permissions: { required: ["none"] } } };
  writeFileSync("dist-firefox/manifest.json", JSON.stringify(m, null, 2) + "\n");
}

if (watch) {
  for (const b of builds) await (await esbuild.context(b)).watch();
  console.log("watching… (static/ is copied once; restart after editing it)");
} else {
  await Promise.all(builds.map((b) => esbuild.build(b)));
  if (process.argv.includes("--firefox")) firefoxCopy();
}
