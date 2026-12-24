import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { parse, serializeOuter } from "parse5";
import { readablePage } from "./readable-html.mjs";
import { geoContains } from "d3-geo";
import adminData from "../src/map/adminData.ts";
import { arrangeDial, calendarDial, compactDial, compareFestivalDates, festivalTiming, layoutDial, wideDial } from "../src/site/festivalDial.ts";

const data = name => JSON.parse(readFileSync(`data/content/${name}.json`, "utf8"));
const normalize = value => String(value).replace(/\s+/g, " ").trim();
const seasonMarks = { "☀️": "여름 주도", "❄️": "겨울 주도" };

export function verifyContentFields(outDir) {
  let fields = 0;
  function page(path) {
    const html = readFileSync(join(outDir, path, "index.html"), "utf8");
    const markdown = readFileSync(join(outDir, path, "index.md"), "utf8");
    const nodes = new Map();
    function visit(node) {
      const id = node.attrs?.find(attr => attr.name === "id")?.value;
      if (id) { assert(!nodes.has(id), `${path}: duplicate id ${id}`); nodes.set(id, node); }
      for (const child of node.childNodes ?? []) visit(child);
    }
    visit(parse(html, { scriptingEnabled: false }));
    return id => {
      const node = nodes.get(id);
      assert(node, `${path}: missing static record ${id}`);
      const text = readablePage(`<main>${serializeOuter(node)}</main>`, "https://baggychani.github.io/Sejong_India/");
      assert(normalize(markdown).includes(normalize(text)), `${path}: ${id} missing from Markdown`);
      return {
        text: normalize(text),
        expect(value) {
          assert(normalize(text).includes(normalize(value)), `${path} / ${id}: missing ${value}`);
          fields += 1;
        },
      };
    };
  }

  const map = page("bharat/map");
  const institutes = data("institutes");
  const states = data("states");
  const admin = adminData.features;
  const stateIds = new Set(states.map(state => state.id));
  assert.equal(stateIds.size, states.length, "duplicate state record");
  assert.deepEqual([...stateIds].sort(), admin.map(feature => feature.properties.iso_3166_2).sort(), "state content must cover every mapped administrative area");
  const staticHtml = parse(readFileSync(join(outDir, "bharat/map/index.html"), "utf8"), { scriptingEnabled: false });
  const allNodes = node => [node, ...(node.childNodes ?? []).flatMap(allNodes)];
  const attr = (node, key) => node.attrs?.find(attribute => attribute.name === key)?.value;
  const nodes = allNodes(staticHtml);
  function checkDescription(node, itemData, record, hasLinks = false) {
    const description = allNodes(node).find(child => attr(child, "class") === "detail-description");
    assert.equal(Boolean(description), Boolean(itemData.description?.length), `${itemData.id}: description box must follow source data`);
    if (description) {
      assert.equal(description.tagName, "div", `${itemData.id}: description must be always visible`);
      assert(!allNodes(description).some(child => ["details", "summary", "button"].includes(child.tagName)), `${itemData.id}: description must not have disclosure controls`);
      const list = description.childNodes.find(child => child.tagName === "ul");
      assert(list, `${itemData.id}: description must be a bullet list`);
      const items = list.childNodes.filter(child => child.tagName === "li");
      assert.equal(items.length, itemData.description.length, `${itemData.id}: each source paragraph needs one bullet`);
      itemData.description.forEach((item, index) => {
        record.expect(item.text);
        const itemText = allNodes(items[index]).filter(child => child.nodeName === "#text").map(child => child.value).join("");
        assert.equal(itemText, item.text, `${itemData.id}: bullet text must preserve the complete source paragraph`);
        const keywords = item.keywords ?? [];
        assert(keywords.length >= 1 && keywords.length <= 2, `${itemData.id}: use one or two keywords per paragraph`);
        assert.equal(new Set(keywords).size, keywords.length, `${itemData.id}: duplicate keyword`);
        const marks = allNodes(items[index]).filter(child => child.tagName === "strong" && attr(child, "class") === "description-keyword");
        assert.equal(marks.length, keywords.length, `${itemData.id}: emphasize each keyword only once`);
        for (const keyword of keywords) {
          assert(keyword && item.text.includes(keyword), `${itemData.id}: keyword must occur in its paragraph`);
          const mark = marks.find(child => child.childNodes.map(text => text.value ?? "").join("") === keyword);
          assert(mark, `${itemData.id}: missing keyword emphasis: ${keyword}`);
          const before = items[index].childNodes.slice(0, items[index].childNodes.indexOf(mark));
          const prefix = before.flatMap(allNodes).filter(child => child.nodeName === "#text").map(child => child.value).join("");
          assert.equal(prefix.length, item.text.indexOf(keyword), `${itemData.id}: emphasize the first occurrence of ${keyword}`);
        }
      });
      const siblings = description.parentNode.childNodes.filter(child => child.tagName);
      const previous = siblings[siblings.indexOf(description) - 1];
      if (hasLinks) {
        assert.equal(attr(previous, "class"), "detail-links", `${itemData.id}: keep institute links above its description`);
        assert.equal(siblings[siblings.indexOf(previous) - 1]?.tagName, "dl", `${itemData.id}: links must follow the facts`);
      } else {
        assert.equal(previous?.tagName, "dl", `${itemData.id}: description must follow the facts, outside the table`);
      }
      assert(!allNodes(description).some(child => /^h[1-6]$/.test(child.tagName)), `${itemData.id}: description must not have an added heading`);
    }
  }

  for (const state of states) {
    const record = map(`state-${state.id}`);
    record.expect(state.capital);
    if (state.capitalNote) {
      // 비고는 주도 칸에 문장으로 붙이지 않고 ? 버튼의 설명으로만 제공한다.
      record.expect(state.capitalNote);
      const note = allNodes(nodes.find(node => attr(node, "id") === `state-${state.id}`)).find(node => attr(node, "class") === "fact-note");
      assert.equal(attr(note, "aria-label"), `비고: ${state.capitalNote}`, `${state.id}: capital note must be a ? button`);
    }
    for (const city of state.majorCities ?? []) record.expect(city);
    const node = nodes.find(node => attr(node, "id") === `state-${state.id}`);
    if (state.names) {
      const subtitle = allNodes(node).find(child => attr(child, "class") === "detail-subtitle");
      const names = subtitle.childNodes.map(child => child.value ?? "").join("").split(" · ");
      assert.equal(new Set(names).size, names.length, `${state.id}: repeated spelling in subtitle`);
      for (const [language, name] of Object.entries(state.names)) {
        if (language !== "ko") assert(names.includes(name), `${state.id}: missing ${language} name in subtitle`);
      }
    }
    const labels = allNodes(node).filter(node => node.tagName === "dt").map(node => allNodes(node).filter(child => child.nodeName === "#text").map(child => child.value).join(""));
    assert(["주도", "행정 중심지"].includes(labels[0]), `${state.id}: capital must precede mother tongues`);
    assert.equal(labels.includes("주요도시"), Boolean(state.majorCities?.length), `${state.id}: major cities must be conditional`);
    if (state.majorCities?.length) assert.equal(labels[1], "주요도시");
    // 계절 주도는 글자가 아닌 표식으로 적고, 표식의 뜻은 같은 레코드 안에서 글로 읽혀야 한다.
    assert(!/여름|겨울/.test(state.capital), `${state.id}: seasonal capitals use ☀️/❄️ marks, not words`);
    for (const [mark, meaning] of Object.entries(seasonMarks)) if (state.capital.includes(mark)) record.expect(`${mark} ${meaning}`);
    for (const city of state.majorCities ?? []) assert(!state.capital.includes(city), `${state.id}: ${city} is already listed as a capital`);
    if (state.emblem) {
      const emblem = allNodes(node).find(node => node.tagName === "img" && attr(node, "alt") === state.emblem.caption);
      assert(attr(emblem, "src")?.includes("/assets/"), `${state.id}: emblem asset missing`);
      for (let ancestor = emblem.parentNode; ancestor; ancestor = ancestor.parentNode) {
        assert.notEqual(ancestor.tagName, "a", `${state.id}: emblem must not be a link`);
      }
      for (const value of [state.emblem.caption, state.emblem.source, state.emblem.credit, state.emblem.license]) record.expect(value);
    }
    checkDescription(node, state, record);
  }
  const instituteList = nodes.find(node => attr(node, "class") === "institute-list");
  assert(instituteList, "missing institute list in the initial map HTML");
  const instituteRows = allNodes(instituteList).filter(node => node.tagName === "button");
  assert.deepEqual(instituteRows.map(row => attr(row, "data-id")), institutes.map(institute => institute.id));
  for (const [index, institute] of institutes.entries()) {
    const record = map(`institute-${institute.id}`);
    const node = nodes.find(node => attr(node, "id") === `institute-${institute.id}`);
    checkDescription(node, institute, record, true);
    const marks = allNodes(instituteRows[index]).filter(node => attr(node, "class") === "recruitment-mark");
    assert.equal(marks.length, institute.inRecruitmentNotice ? 1 : 0, `${institute.id}: wrong recruitment mark in list`);
    assert.equal(record.text.includes("★ 이번 공고에 포함된 학당"), Boolean(institute.inRecruitmentNotice), `${institute.id}: wrong recruitment mark in reference`);
    if (institute.inRecruitmentNotice) {
      const [mark] = marks;
      assert.equal(mark.parentNode.tagName, "strong");
      assert.equal(attr(mark, "role"), "img");
      assert.equal(mark.childNodes[0].value, "★");
      assert.equal(attr(mark, "aria-label"), "이번 공고에 포함된 학당");
      assert.equal(attr(mark, "title"), attr(mark, "aria-label"));
      record.expect(`${institute.names.ko} · ${institute.city.ko} · ★ ${attr(mark, "aria-label")}`);
    }
    assert(stateIds.has(institute.stateId), `${institute.id}: unknown state link`);
    assert(geoContains(admin.find(feature => feature.properties.iso_3166_2 === institute.stateId), [institute.lon, institute.lat]), `${institute.id}: institute point lies outside its assigned state`);
    const stateName = admin.find(feature => feature.properties.iso_3166_2 === institute.stateId).properties.name_ko;
    record.expect(`${[institute.city.ko, institute.city.en, institute.city.hi, institute.city.ta].filter(Boolean).join(" · ")} | ${stateName}`);
    for (const value of [
      ...Object.values(institute.names), ...Object.values(institute.operator), ...Object.values(institute.city),
      institute.address, institute.locationNote, institute.homepage,
    ].filter(Boolean)) record.expect(value);
    record.expect(`주거지원비 ${institute.allowances.housingManwon}만 원`);
    record.expect(`특수지 근무수당 ${institute.allowances.hardshipManwon === null ? "미확인" : `${institute.allowances.hardshipManwon}만 원`}`);
    record.expect(encodeURIComponent(institute.mapsQuery));
    for (const source of institute.sources) {
      record.expect(source.title); record.expect(source.url); record.expect(source.accessed);
    }
  }
  for (const group of ["cities", "rivers", "landforms"]) {
    for (const item of data(group)) {
      const record = map(`${group}-${encodeURIComponent(item.id)}`);
      for (const name of Object.values(item.names)) record.expect(name);
      record.expect(item.summary);
    }
  }
  const census = data("mother-tongues");
  for (const [index, profile] of census.profiles.entries()) {
    const record = map(`mother-tongues-${index}`);
    record.expect(profile.area); record.expect(`${census.year}년`);
    for (const language of profile.languages) record.expect(`${language.name} ${language.sharePct}%`);
  }

  const list = page("bharat/languages");
  const languages = data("languages");
  const festival = page("bharat/festivals");
  const festivalHtml = readFileSync(join(outDir, "bharat/festivals/index.html"), "utf8");
  assert(festivalHtml.split("</head>")[0].includes("FestivalPage-"), "festival CSS must load before hydration");
  const rendered = allNodes(parse(festivalHtml));
  const dates = data("festivals").sort(compareFestivalDates);
  assert(dates.length && new Set(dates.map(item => item.id)).size === dates.length);
  const calendar = calendarDial(dates.map(item => item.date));
  const grouped = calendar.slots.some(item => item.slot === null);
  const leap = calendarDial(["2026-01-29", "2027-01-29", "2028-02-29", "2028-12-31"]);
  assert.equal(leap.days, 366);
  assert.equal(leap.degrees[0], leap.degrees[1]);
  assert(leap.slots[1].slot === null && leap.degrees[2] < leap.months[2].start);
  const pending = ["2027-03", "2027-02", "2027-03-28", "2027-03-06"].map(date => ({ date }));
  const ordered = pending.sort(compareFestivalDates).map(item => item.date);
  assert.deepEqual(ordered, ["2027-02", "2027-03-06", "2027-03-28", "2027-03"]);
  const tentative = calendarDial(ordered);
  assert.equal(tentative.slots[0].slot, tentative.months[1].middle);
  assert.equal(tentative.slots[3].slot, null);
  assert.equal(tentative.degrees[3], tentative.months[2].middle);
  assert.deepEqual(festivalTiming("2027-03"), { when: "2027년 일정 미정 (예년 3월)", day: null, weekday: null });
  for (const [i, angle] of calendar.degrees.entries()) {
    const month = new Date(dates[i].date).getUTCMonth();
    assert(angle >= calendar.months[month].start && angle < (calendar.months[month + 1]?.start ?? 360));
  }
  const buttons = rendered.filter(node => attr(node, "data-festival"));
  assert(!rendered.some(node => ["festival-turn", "festival-bar", "festival-nav"].includes(attr(node, "class"))));
  assert(!attr(rendered.find(node => attr(node, "class") === "festival-model"), "title"));
  // Check the actual CSS positions in addition to exercising clustered dates
  // on either side of New Year and the overflow layout with larger datasets.
  const ring = rendered.filter(button => attr(button, "class") === "festival-stop");
  const extra = buttons.filter(button => attr(button, "class") === "festival-extra");
  const panels = rendered.filter(node => attr(node, "class") === "festival-month-dialog");
  assert(!rendered.some(node => attr(node, "class") === "festival-grid"));
  assert(ring.length && ring.length - panels.length + extra.length === dates.length);
  assert.equal(ring.filter(button => attr(button, "data-active") === "true").length, 1);
  assert.equal(ring.length, grouped ? new Set(calendar.monthNumbers).size : dates.length);
  assert.equal(Boolean(panels.length), grouped);
  for (const trigger of ring) {
    const month = Number(attr(trigger, "data-month"));
    const members = dates.filter(item => Number(item.date.slice(5, 7)) === month);
    assert(members.length);
    if (!grouped || members.length === 1) {
      assert(members.some(item => item.id === attr(trigger, "data-festival")));
      continue;
    }
    const panel = panels.find(node => attr(node, "id") === attr(trigger, "aria-controls"));
    assert(panel?.tagName === "dialog" && attr(trigger, "aria-haspopup") === "dialog");
    assert.equal(attr(panel, "open"), undefined);
    const choices = allNodes(panel).filter(node => attr(node, "data-festival"));
    assert.deepEqual(choices.map(node => attr(node, "data-festival")), members.map(item => item.id));
    assert.deepEqual(allNodes(panel).filter(node => node.tagName === "time").map(node => attr(node, "datetime")),
      members.map(item => item.date));
    const count = allNodes(trigger).find(node => attr(node, "class") === "festival-total");
    assert.equal(Number(count.childNodes[0].value), members.length);
    assert.equal(attr(trigger, "data-active"), String(choices.some(node => attr(node, "aria-pressed") === "true")));
  }
  const centres = ring.map(button => {
    const values = [...attr(button, "style").matchAll(/(?:left|top):([.\d]+)%/g)].map(match => Number(match[1]));
    assert.equal(values.length, 2);
    return values;
  });
  for (const [i, [x, y]] of centres.entries()) for (const [u, v] of centres.slice(i + 1)) {
    assert(Math.hypot(x - u, y - v) * 2.9 >= 48, "dial buttons overlap on a 290px calendar");
  }
  const arrange = angles => arrangeDial(angles, angles.map(a => Math.floor(a / 30) * 30 + 15));
  for (const angles of [[14, 25, 130], [1, 63, 357], [50, 50], [25, 40, 54, 270]]) {
    const slots = arrange(angles);
    assert(slots.every(slot => slot !== null));
    for (let i = 0; i < slots.length; i++) {
      const gap = (slots[(i + 1) % slots.length] - slots[i] + 360) % 360;
      assert(gap >= 23, "dial wrap or cluster overlaps");
    }
  }
  for (let day = 0; day < 365; day++) {
    const a = (day + .5) * 360 / 365;
    const [left, right] = arrange([a, a]);
    assert(left !== null && right !== null && Math.abs(right - left - 23) < 1e-6);
  }
  assert.deepEqual(arrange([12, 150, 305]), [12, 150, 305]);
  assert.deepEqual(arrange([1, 2, 3, 4, 201]), [null, null, null, 15, 195]);
  // A cluster spanning late summer through New Year must still fit both orbits.
  const crowded = [14, 25, 62, 78, 88, 119, 145, 223, 234, 253, 271, 288, 307, 323, 354];
  for (const { gap } of [compactDial, wideDial]) {
    const slots = arrangeDial(crowded, crowded.map(a => Math.floor(a / 30) * 30 + 15), gap);
    assert(slots.every((angle, i) => angle !== null &&
      (slots[(i + 1) % slots.length] - angle + 360) % 360 >= gap), "lost or overlapping festival on the dial");
  }
  const dense = arrange(Array.from({ length: 45 }, (_, i) => i * 8));
  assert.deepEqual(dense.filter(slot => slot !== null), Array.from({ length: 12 }, (_, i) => 15 + 30 * i));
  // A shared date and consecutive days must be individually selectable even
  // when one ring runs out of room. The calendar order stays chronological.
  const shared = [14, 25, 62, 78, 83, 88, 91, 119, 145, 174, 223, 234, 234, 243, 253, 271, 287, 288, 307, 323, 353];
  const layout = angles => layoutDial(angles, angles.map(a => Math.floor(a / 30) * 30 + 15));
  const placed = layout(shared);
  assert.equal(placed.length, shared.length);
  assert(placed.every(({ slot }, i) => slot !== null && Math.abs(slot - shared[i]) <= 16));
  assert.notEqual(placed[11].inner, placed[12].inner);
  for (const [dial, width, minimum] of [[compactDial, 290, 48], [wideDial, 352, 52]]) {
    const positions = placed.map(({ inner, slot, wideSlot }) => {
      const angle = (dial === compactDial ? slot : wideSlot) * Math.PI / 180;
      const radius = (inner ? dial.inner : dial.outer) * width / 640;
      return [radius * Math.sin(angle), radius * Math.cos(angle)];
    });
    for (const [i, [x, y]] of positions.entries()) for (const [u, v] of positions.slice(i + 1)) {
      assert(Math.hypot(x - u, y - v) >= minimum, "two-ring festival targets overlap");
    }
  }
  assert.deepEqual(layout(Array.from({ length: 45 }, (_, i) => i * 8)).map(item => item.slot), dense);
  const byFestival = new Map(buttons.map(node => [attr(node, "data-festival"), node]));
  for (const group of [ring.filter(node => attr(node, "data-festival")), ...panels.map(panel => allNodes(panel).filter(node => attr(node, "data-festival")))]) {
    const ids = group.map(node => attr(node, "data-festival"));
    assert.deepEqual(ids, dates.filter(item => ids.includes(item.id)).map(item => item.id));
  }
  assert.equal(byFestival.size, dates.length);
  assert.equal(buttons.filter(node => attr(node, "aria-pressed") === "true").length, 1);
  const current = rendered.find(node => attr(node, "data-current"));
  const stories = rendered.filter(node => attr(node, "class") === "festival-story");
  assert.deepEqual(stories.map(node => attr(node, "id")), ["festival-" + attr(current, "data-current")]);
  const staticRecords = allNodes(parse(festivalHtml, { scriptingEnabled: false }));
  const faiths = data("religion-pages");
  const faithGroups = data("religions").groups;
  const assets = readdirSync(join(outDir, "assets"));
  for (const item of dates) {
    const id = "festival-" + item.id;
    const record = festival(id);
    const parts = allNodes(staticRecords.find(node => attr(node, "id") === id));
    const button = byFestival.get(item.id);
    assert.equal(button.tagName, "button");
    assert.equal(attr(button, "aria-controls"), "festival-selection");
    assert.equal(attr(button, "aria-pressed"), String(item.id === attr(current, "data-current")));
    assert(attr(button, "aria-label").includes(item.native));
    assert.match(item.date, /^\d{4}-(0[1-9]|1[0-2])(-\d{2})?$/);
    const time = parts.find(node => node.tagName === "time");
    assert.equal(attr(time, "datetime"), item.date);
    if (item.date.length === 7) {
      const expected = `${item.date.slice(0, 4)}년 일정 미정 (예년 ${Number(item.date.slice(5))}월)`;
      record.expect(expected);
      assert.equal(time.childNodes.map(n => n.value).join("").trim(), expected);
      assert(attr(button, "aria-label").includes(expected));
      if (extra.includes(button)) assert(serializeOuter(button).includes("미정"));
    } else {
      const date = new Date(item.date);
      assert.equal(date.toISOString().slice(0, 10), item.date);
      record.expect("일월화수목금토"[date.getUTCDay()] + "요일");
    }
    const language = languages.find(entry => entry.id === item.languageId);
    const region = admin.find(entry => entry.properties.iso_3166_2 === item.stateId);
    assert(language && region && item.native && item.ko && item.en && item.holiday && item.summary && item.theme);
    const regionNative = states.find(state => state.id === item.stateId)?.names?.[language.tag]
      ?? region.properties["name_" + language.tag];
    assert(regionNative, id + ": missing name for region in " + language.ko);
    record.expect(regionNative);
    assert.equal(Boolean(item.place), Boolean(item.placeNative), id + ": include the local place name");
    assert(item.sources.length);
    if (item.theme === "국가 기념일" || ["외교가의 봄", "망고의 계절", "우르두어의 축제"].includes(item.theme)) {
      assert.deepEqual(item.religionIds, [], id + ": civic holidays should not imply a religious affiliation");
      assert(!record.text.includes("/bharat/religions/"));
      if (item.theme !== "국가 기념일") {
        assert(item.tradition, id + ": missing cultural background");
        record.expect(item.tradition);
      }
    } else assert(item.religionIds.length, id + ": missing religious background");
    const sceneList = parts.find(node => attr(node, "class") === "festival-scenes");
    assert(item.scenes.length && sceneList?.tagName === "dl", id + ": missing festival scenes");
    const scenes = allNodes(sceneList).filter(node => node.tagName === "div");
    assert.equal(scenes.length, item.scenes.length);
    for (const [j, scene] of item.scenes.entries()) {
      assert(scene.label && scene.text);
      assert.deepEqual(allNodes(scenes[j]).filter(node => node.nodeName === "#text").map(node => node.value),
        [scene.label, scene.text], id + ": scene out of order or missing");
      record.expect(scene.label + " " + scene.text);
    }
    for (const text of [item.native, regionNative, item.placeNative].filter(Boolean)) {
      assert(parts.some(node => attr(node, "lang") === language.tag && node.childNodes.some(n => n.value === text)),
        id + ": missing local script with correct language: " + text);
    }
    record.expect(language.ko);
    record.expect("/bharat/languages/" + language.id);
    record.expect(region.properties.name_ko);
    record.expect("/bharat/map?place=" + item.stateId);
    if (item.note) record.expect(item.holiday + " " + item.note);
    for (const key of item.religionIds) {
      const faith = faiths.find(entry => entry.id === key || entry.censusGroup === key);
      if (faith) {
        record.expect(faith.ko);
        record.expect("/bharat/religions/" + faith.id);
      } else {
        const group = faithGroups.find(entry => entry.id === key);
        assert(group && !["other", "not-stated"].includes(key), id + ": unknown religion " + key);
        record.expect(group.name);
        const fact = parts.find(node => attr(node, "class") === "festival-facts");
        assert(allNodes(fact).some(node => node.nodeName === "#text" && node.value === group.name
          && node.parentNode.tagName === "dd"), id + ": missing unlinked religion name");
        assert(!record.text.includes("/bharat/religions/" + key));
      }
    }
    if (existsSync("src/assets/festivals/" + item.id + ".webp")) {
      assert(allNodes(button).some(node => node.tagName === "img" && attr(node, "src").includes("/assets/" + item.id + "-")));
      assert(assets.some(file => file.startsWith(item.id + "-spin-") && file.endsWith(".webp")), id + ": missing turntable");
    }
  }
  console.log(`PASS: ${dates.length} festival selections, dates, local names, religion, language and map links verified.`);
  for (const language of languages) {
    for (const record of [list(`language-${language.id}`), page(`bharat/languages/${language.id}`)(`language-${language.id}`)]) {
      record.expect(language.family);
      record.expect(language.census2011GroupSpeakers == null ? "자료 없음" : `${language.census2011GroupSpeakers.toLocaleString("ko-KR")}명`);
      record.expect(`헌법 제8부속서 등재 ${language.scheduled ? "예" : "아니요"}`);
      record.expect(`지정 고전어 ${language.classical ? "예" : "아니요"}`);
    }
  }
  function checkMembers(id, predicate) {
    const record = list(id);
    for (const language of languages) {
      const url = new RegExp(`/bharat/languages/${language.id}\\)`);
      assert.equal(url.test(record.text), predicate(language), `${id}: incorrect membership for ${language.id}`);
    }
  }
  checkMembers("language-constitution", language => language.scheduled);
  checkMembers("language-classical", language => language.classical);
  for (const family of new Set(languages.map(language => language.family))) {
    checkMembers(`family-${family}`, language => language.family === family);
  }
  const home = readFileSync(join(outDir, "index.md"), "utf8");
  assert(!/^# .* {2,}.*$/m.test(home), "home heading contains repeated spaces");
  console.log(`PASS: ${fields} source fields preserved in static HTML and Markdown: ${institutes.length} institutes, ${languages.length} languages, ${census.profiles.length} mother-tongue profiles, cities, rivers and landforms; exact tab memberships verified.`);
}
