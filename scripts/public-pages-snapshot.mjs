// Saves the visible text of a sample of public pages, or compares two saved sets.
// Used before and after a deploy or database change to see what visitors would notice.
//   node scripts/public-pages-snapshot.mjs save <outdir> [baseUrl]
//   node scripts/public-pages-snapshot.mjs diff <beforeDir> <afterDir>
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";

const PER_SECTION = 14;
const PARALLEL = 6;
const [mode, first, second] = process.argv.slice(2);

async function save(outDir, base = "http://localhost:3000") {
  mkdirSync(outDir, { recursive: true });
  const xml = await (await fetch(`${base}/sitemap.xml`)).text();
  const paths = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
  const sections = Map.groupBy(paths, (path) => path.split("/")[1]);
  const queue = [...sections.values()].flatMap((list) =>
    list.length <= PER_SECTION
      ? list
      : Array.from(
          { length: PER_SECTION },
          (_, i) => list[Math.floor((i * list.length) / PER_SECTION)],
        ),
  );
  const total = queue.length;
  const failed = [];
  const worker = async () => {
    for (let path = queue.shift(); path; path = queue.shift()) {
      const res = await fetch(base + path);
      if (res.status !== 200) failed.push(`${path} ${res.status}`);
      const text = (await res.text())
        .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, "")
        .replace(/<img[^>]*src="([^"]*)"[^>]*>/g, " IMG:$1 ")
        .replace(/<[^>]+>/g, "\n")
        .replace(/\n\s*\n+/g, "\n");
      writeFileSync(`${outDir}/${path.replaceAll("/", "_")}.txt`, text);
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  console.log(`${total} pages saved, not 200: ${failed.length ? failed.join(", ") : "none"}`);
}

/** Lines of a page, sorted: some lists have no fixed order. */
const lines = (file) =>
  readFileSync(file, "utf8")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .sort();

/** Lines of `a` that `b` does not have, counting repeats. */
function missing(a, b) {
  const left = [...b];
  return a.filter((line) => {
    const at = left.indexOf(line);
    if (at < 0) return true;
    left.splice(at, 1);
    return false;
  });
}

function diff(before, after) {
  let same = 0;
  for (const file of new Set([...readdirSync(before), ...readdirSync(after)])) {
    const [a, b] = [`${before}/${file}`, `${after}/${file}`];
    if (!existsSync(a) || !existsSync(b)) {
      console.log(`${file}: only in ${existsSync(a) ? "before" : "after"}`);
      continue;
    }
    const [x, y] = [lines(a), lines(b)];
    if (x.join("\n") === y.join("\n")) {
      same += 1;
      continue;
    }
    console.log(file);
    for (const line of missing(x, y).slice(0, 5)) console.log(`  - ${line.slice(0, 100)}`);
    for (const line of missing(y, x).slice(0, 5)) console.log(`  + ${line.slice(0, 100)}`);
  }
  console.log(`${same} pages the same`);
}

if (mode === "save" && first) await save(first, second);
else if (mode === "diff" && first && second) diff(first, second);
else {
  console.error("Usage: save <outdir> [baseUrl] | diff <beforeDir> <afterDir>");
  process.exitCode = 1;
}
