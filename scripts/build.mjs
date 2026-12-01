import {mkdir, readFile, readdir, writeFile} from "node:fs/promises";
import {extname} from "node:path";

const types = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".woff2": "font/woff2",
};
async function loadAssets(directory, prefix) {
  const folder = new URL(`../${directory}/`, import.meta.url);
  const files = (await readdir(folder)).sort();
  return Object.fromEntries(await Promise.all(files.map(async name => {
    const type = types[extname(name)];
    if (!type) throw new Error(`Unknown content type for ${name}`);
    const bytes = await readFile(new URL(name, folder));
    return [`${prefix}/${name}`, {type, body: bytes.toString("base64")}];
  })));
}
const [assets, adminAssets] = await Promise.all([
  loadAssets("public", ""),
  loadAssets("private", "/kelola-survei"),
]);
const worker = await readFile(new URL("../worker.js", import.meta.url), "utf8");
const output = new URL("../dist/server/", import.meta.url);
await mkdir(output, {recursive: true});
await writeFile(new URL("index.js", output),
  `const assets = ${JSON.stringify(assets)};\nconst adminAssets = ${JSON.stringify(adminAssets)};\n${worker}`);
