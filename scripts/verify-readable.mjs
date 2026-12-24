import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { readablePage } from "./readable-html.mjs";
import { verifyContentFields } from "./verify-content-fields.mjs";
import { verifyContentContract } from "./content-contract.mjs";
import { verifyContentContractGuards } from "./verify-content-contract-guards.mjs";
import { parse } from "parse5";
import { verifyLanguageContent } from "./verify-language-content.mjs";
import { verifyInterviewContent } from "./verify-interview-content.mjs";
import { verifyRoutes } from "./verify-routes.mjs";
import { verifyQuiz } from "./verify-quiz.mjs";
import { verifyHindiWords } from "./verify-hindi-words.mjs";
import { verifyReligionContent } from "./verify-religion-content.mjs";

const outDir = process.argv[2] ?? "dist";
const siteUrl = "https://baggychani.github.io/Sejong_India/";
const read = path => readFileSync(join(outDir, path), "utf8");
function htmlFiles(folder) {
  return readdirSync(folder, { withFileTypes: true }).flatMap(entry => {
    const path = join(folder, entry.name);
    return entry.isDirectory() ? htmlFiles(path) : entry.name.endsWith(".html") ? [path] : [];
  });
}

// This deliberately parses HTML without executing JavaScript.
const files = htmlFiles(outDir);
for (const file of files) {
  const html = readFileSync(file, "utf8");
  // AI fallbacks must not become new controls, tables or page height in the
  // normal JavaScript-enabled browser. Parse noscript as that browser does.
  const unwantedUi = new Set(["text-version", "map-reference", "language-reference", "language-facts", "language-legend"]);
  function checkUi(node) {
    const classes = node.attrs?.find(attr => attr.name === "class")?.value.split(/\s+/) ?? [];
    assert(!classes.some(name => unwantedUi.has(name)), `${file}: AI reading support leaked into the visible UI`);
    for (const child of node.childNodes ?? []) checkUi(child);
  }
  checkUi(parse(html, { scriptingEnabled: true }));
  assert(html.includes('data-render-path="'), `${file}: missing render identity`);
  assert(!/<template\b|<div hidden id="S:/.test(html), `${file}: script-dependent body`);
  assert(readablePage(html, siteUrl).length > 0, `${file}: no readable main`);
  if (file.endsWith("404.html")) {
    assert(html.includes('name="robots" content="noindex"'));
    continue;
  }
  const canonical = html.match(/rel="canonical" href="([^"]+)"/)?.[1];
  assert(canonical?.startsWith(siteUrl), `${file}: invalid canonical`);
  const markdown = readFileSync(join(dirname(file), "index.md"), "utf8");
  assert(markdown.includes(readablePage(html, canonical)), `${file}: text differs from main`);
  const head = html.split("</head>")[0];
  // meta description은 메뉴나 경로 표시가 아니라 본문으로 시작해야 한다.
  const description = head.match(/name="description" content="([^"]*)"/)?.[1] ?? "";
  for (const [, nav] of html.matchAll(/<nav\b[^>]*>([\s\S]*?)<\/nav>/g)) {
    const navText = nav.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    assert(!navText || !description.startsWith(navText.slice(0, 12)), `${file}: meta description starts with menu text`);
  }
  for (const match of head.matchAll(/<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"/g)) {
    if (!match[1].startsWith("/")) continue;
    assert(existsSync(join(outDir, match[1].replace(/^\/Sejong_India\//, "").replace(/^\//, ""))), `${file}: missing CSS`);
  }
}
// Check dialog wiring and the wide layout in addition to the compact dial
// and per-record text checks in verifyContentFields.
{
  const page = parse(read("bharat/festivals/index.html"), { scriptingEnabled: false });
  const attr = (node, name) => node.attrs?.find(a => a.name === name)?.value;
  const points = [];
  function verifyFestivalUi(node) {
    if (attr(node, "class") === "festival-stop") {
      const position = [...attr(node, "style").matchAll(/--wide-[xy]:([.\d]+)%/g)].map(m => Number(m[1]));
      assert.equal(position.length, 2);
      for (const [x, y] of points) {
        assert(Math.hypot(x - position[0], y - position[1]) * 3.52 >= 52, "wide dial targets overlap");
      }
      points.push(position);
    }
    if (attr(node, "class") === "festival-story") {
      const trigger = node.childNodes.find(child => attr(child, "class") === "festival-sources");
      const dialog = node.childNodes.find(child => child.tagName === "dialog");
      assert(trigger?.tagName === "button" && attr(trigger, "aria-haspopup") === "dialog");
      assert(dialog && attr(dialog, "id") && attr(trigger, "aria-controls") === attr(dialog, "id"));
      assert.equal(attr(dialog, "open"), undefined);
      assert(attr(dialog, "aria-labelledby"));
    }
    for (const child of node.childNodes ?? []) verifyFestivalUi(child);
  }
  verifyFestivalUi(page);
}
const hindi = readablePage(read("bharat/languages/hindi/index.html"), siteUrl);
for (const word of ["힌디어", "हिन्दी", "Hindi"]) assert(hindi.includes(word));
const catalog = JSON.parse(readFileSync("data/content/languages.json", "utf8"));
const languages = readablePage(read("bharat/languages/index.html"), siteUrl);
assert.equal(languages.split("\n").find(line => line.startsWith("## ")), `## 전체 ${catalog.length}개`,
  "default language list must start with its group heading and current count");
for (const language of catalog) {
  assert(languages.includes(language.ko), `missing language: ${language.ko}`);
  assert(languages.includes(`/bharat/languages/${language.id}`), `missing language link: ${language.id}`);
}
for (const [path, cssName] of [["library", "library-"], ["lessons", "library-"], ["bharat/languages/hindi", "LanguagePage-"]]) {
  assert(read(`${path}/index.html`).split("</head>")[0].includes(cssName), `${path}: page CSS loads too late`);
}
const textbooks = JSON.parse(readFileSync("data/content/textbooks.json", "utf8"));
const lessons = readablePage(read("lessons/index.html"), siteUrl);
for (const textbook of textbooks) assert(lessons.includes(`/lessons/${textbook.id}`));
for (const file of readdirSync("content/library").filter(file => file.endsWith(".md"))) {
  assert(readablePage(read("library/index.html"), siteUrl).includes(`/library/${file.slice(0, -3)}`));
}
const urls = [...read("sitemap.xml").matchAll(/<loc>(.*?)<\/loc>/g)].map(match => match[1]);
assert.equal(new Set(urls).size, urls.length, "duplicate canonical URLs in sitemap");
for (const url of urls) {
  const path = new URL(url).pathname.replace(/^\/Sejong_India\//, "");
  assert(existsSync(join(outDir, path, "index.html")), `sitemap target missing: ${url}`);
  assert(read("llms.txt").includes(new URL("index.md", url).href));
}
assert.equal(readablePage('<main><h1>A &amp; B</h1><a href="/x"><span>Link</span></a><script>ignore me</script><div hidden>hidden</div></main>', siteUrl), '# A & B\n\n[Link](https://baggychani.github.io/x)');
assert.equal(readablePage('<main><details><summary>더 알아보기</summary><ul><li><strong>퐁갈</strong>(Pongal)은 축제다.</li><li><strong>북동몬순</strong>이 찾아온다.</li></ul></details></main>', siteUrl), '더 알아보기\n\n- 퐁갈(Pongal)은 축제다.\n\n- 북동몬순이 찾아온다.');
const mapBundle = readdirSync(join(outDir, "assets")).filter(name => name.endsWith(".js")).map(name => readFileSync(join(outDir, "assets", name), "utf8")).join("\n");
assert(mapBundle.includes("홈페이지 열기") && mapBundle.includes("Google 지도에서 검색"), "map actions missing from the client bundle");
assert(!mapBundle.includes("(확인:"), "source access dates must not be map detail buttons");
console.log(`PASS: ${files.length} HTML pages readable without JavaScript; ${urls.length} unique sitemap URLs; all language, book and textbook links preserved; page CSS available initially.`);
verifyContentFields(outDir);
verifyContentContract(outDir);
verifyContentContractGuards(outDir);
verifyLanguageContent(outDir);
verifyInterviewContent(outDir);
verifyRoutes(outDir);
verifyReligionContent(outDir);
verifyQuiz(outDir);
verifyHindiWords(outDir);
