// Runs after `next build`: writes public/sw.js, which is service-worker/sw.js with the list
// of what to cache for this build.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const json = (file) => JSON.parse(readFileSync(`.next/${file}`, "utf8"));

const assets = readdirSync(".next/static", { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => `${entry.parentPath}/${entry.name}`.replaceAll("\\", "/"))
  .map((file) => file.replace(/^.*?\.next\/static\//, "/_next/static/"))
  .sort();

// Every fixed address, and the articles. Exercise pages are cached when they are opened.
const pages = [
  ...json("routes-manifest.json").staticRoutes.map(({ page }) => page),
  ...Object.keys(json("prerender-manifest.json").routes).filter((path) => path.startsWith("/learn/")),
].filter((path) => !/^\/(_|api\/)|\./.test(path));

if (assets.length === 0 || !pages.includes("/") || !pages.includes("/offline")) {
  throw new Error("sw-build: the build output isn't what this script expects");
}
const build = { id: readFileSync(".next/BUILD_ID", "utf8").trim(), assets, pages };
const worker = readFileSync("service-worker/sw.js", "utf8");
writeFileSync("public/sw.js", `self.YFOS_BUILD = ${JSON.stringify(build)};\n${worker}`);
console.log(`sw-build: ${pages.length} pages, ${assets.length} files`);
