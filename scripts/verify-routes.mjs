import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { parse } from "parse5";
import { contents, resolveMovedRoute } from "../src/site/sections.ts";
import { readablePage } from "./readable-html.mjs";

const base = new URL("https://baggychani.github.io/Sejong_India/");
const attribute = (node, name) => node?.attrs?.find(attr => attr.name === name)?.value;
const nodes = node => [node, ...(node.childNodes ?? []).flatMap(nodes)];
const filesIn = dir => readdirSync(dir, { withFileTypes: true }).flatMap(entry => entry.isDirectory()
  ? filesIn(join(dir, entry.name)) : [join(dir, entry.name)]);

export function verifyRoutes(outDir) {
  const read = file => readFileSync(file, "utf8");
  const sitemap = read(join(outDir, "sitemap.xml"));
  let checkedLinks = 0;
  let checkedAliases = 0;
  for (const file of filesIn(outDir).filter(file => file.endsWith(".html"))) {
    const html = read(file);
    const document = nodes(parse(html, { scriptingEnabled: false }));
    const favicon = document.find(node => node.tagName === "link" && attribute(node, "rel") === "icon");
    const iconUrl = attribute(favicon, "href");
    assert(iconUrl, `${file}: missing favicon`);
    if (file === join(outDir, "index.html")) {
      assert(readablePage(html, base.href).includes("인디아 게이트"), "home must identify the miniature");
    } else {
      const brand = document.find(node => node.tagName === "a" && attribute(node, "class") === "brand");
      assert(brand && nodes(brand).some(node => node.tagName === "img" && attribute(node, "src") === iconUrl),
        `${file}: header must use the site icon`);
    }
    for (const node of document) {
      for (const name of ["href", "src"]) {
        const value = attribute(node, name);
        if (!value) continue;
        const target = new URL(value, base);
        if (target.origin !== base.origin) continue;
        assert(target.pathname === base.pathname.slice(0, -1) || target.pathname.startsWith(base.pathname), `${file}: internal URL escaped site base: ${value}`);
        const relative = decodeURIComponent(target.pathname.slice(base.pathname.length));
        const destination = join(outDir, relative);
        assert((existsSync(destination) && statSync(destination).isFile()) || existsSync(join(destination, "index.html")), `${file}: broken local link/asset: ${value}`);
        checkedLinks++;
      }
    }
    if (file.endsWith("404.html")) {
      assert(!document.some(node => node.tagName === "link" && attribute(node, "rel") === "canonical"), "404 must not advertise a nonexistent canonical page");
      continue;
    }
    const canonical = attribute(document.find(node => node.tagName === "link" && attribute(node, "rel") === "canonical"), "href");
    assert(canonical && sitemap.includes(`<loc>${canonical}</loc>`), `${file}: canonical missing from sitemap`);
    const canonicalFile = join(outDir, new URL(canonical).pathname.slice(base.pathname.length), "index.html");
    assert(existsSync(canonicalFile), `${file}: canonical page missing`);
    if (dirname(file) !== dirname(canonicalFile)) {
      assert.equal(readablePage(html, canonical), readablePage(read(canonicalFile), canonical), `${file}: alias content differs from canonical`);
      checkedAliases++;
    }
  }
  for (const [old, current] of [
    ["/hindi", "/learn/hindi"],
    ["/study/classroom-management", "/interview/classroom"],
    ["/study/classroom-management/encouraging-korean", "/interview/classroom/korean"],
    ["/interview/classroom-management/inclusive-classroom", "/interview/classroom/hindi"],
    ["/interview/classroom-management/participation-reluctance", "/interview/classroom/participation"],
  ]) {
    assert.equal(resolveMovedRoute(old), current, `incomplete legacy redirect: ${old}`);
    const html = read(join(outDir, old, "index.html"));
    assert(html.includes(`data-render-path="${current}"`), `missing static legacy content: ${old}`);
  }
  assert.equal(resolveMovedRoute("/hindi/example"), "/learn/hindi/example", "legacy Hindi article paths must migrate too");
  const home = read(join(outDir, "index.html"));
  const homeText = readablePage(home, base.href);
  const menu = nodes(parse(home)).find(node => node.tagName === "nav" && attribute(node, "class") === "toc");
  assert(menu, "missing home menu");
  const menuLinks = nodes(menu).filter(node => node.tagName === "a");
  const icons = new Set();
  for (const { path, title } of contents) {
    const url = new URL(path.slice(1), base);
    const link = menuLinks.find(node => attribute(node, "href") === url.pathname);
    assert(link && homeText.includes(title) && homeText.includes(url.href), `missing readable menu link: ${title}`);
    const image = nodes(link).find(node => node.tagName === "img");
    const src = attribute(image, "src");
    assert(src && attribute(image, "alt") === "", `missing decorative menu icon: ${title}`);
    assert(!icons.has(src), `duplicate menu icon: ${title}`);
    icons.add(src);
  }
  const learning = readablePage(read(join(outDir, "learn/index.html")), base.href);
  const learningNodes = nodes(parse(read(join(outDir, "learn/index.html"))));
  const learningNav = learningNodes.find(node => node.tagName === "nav" && attribute(node, "aria-label") === "언어 학습");
  const navLabels = nodes(learningNav).filter(node => node.tagName === "a").map(node => nodes(node).filter(child => child.nodeName === "#text").map(child => child.value).join(""));
  assert.deepEqual(navLabels, ["전체", "힌디어", "타밀어"], "learning navigation must keep Korean-only labels");
  assert(learningNodes.some(node => node.tagName === "h1" && attribute(node, "class") === "learning-heading"), "learning page must retain an accessible heading without visual space");
  const map = learningNodes.find(node => attribute(node, "class") === "learning-map-silhouette");
  assert(map && attribute(map, "aria-hidden") === "true", "learning map must be decorative");
  const positions = ["hindi", "tamil"].map(id => {
    const location = learningNodes.find(node => attribute(node, "class")?.split(" ").includes(`learning-location-${id}`));
    const style = attribute(location, "style");
    const left = Number(style?.match(/left:([\d.]+)%/)?.[1]);
    const top = Number(style?.match(/top:([\d.]+)%/)?.[1]);
    assert(Number.isFinite(left) && Number.isFinite(top), `missing static map position: ${id}`);
    return { left, top };
  });
  assert(positions[0].left < positions[1].left && positions[0].top < positions[1].top,
    "Hindi must be west and north of Tamil on the learning map");
  for (const [id, title] of [["hindi", "힌디어"], ["tamil", "타밀어"]]) {
    const language = JSON.parse(readFileSync("data/content/languages.json", "utf8")).find(row => row.id === id);
    assert(learning.includes(language.native), `learning hub is missing native name: ${id}`);
    assert(learning.includes(title) && learning.includes(`/learn/${id}`), `learning hub is missing ${id}`);
    const html = read(join(outDir, `learn/${id}/index.html`));
    assert(readablePage(html, base.href).includes(`# ${title}`), `missing learning page title: ${id}`);
    assert(read(join(outDir, `learn/${id}/index.md`)).includes(`# ${title}`), `missing learning page text: ${id}`);
    assert(readablePage(html, base.href).includes(language.native), `missing learning native name: ${id}`);
    assert(read(join(outDir, `learn/${id}/index.md`)).includes(language.native), `missing native name in text: ${id}`);
    assert(html.includes(`rel="canonical" href="${base}learn/${id}/"`), `incorrect learning canonical: ${id}`);
  }
  console.log(`PASS: ${checkedLinks} internal links/assets and ${checkedAliases} static aliases; chained legacy routes resolve to canonical pages.`);
}
