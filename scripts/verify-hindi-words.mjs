import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "parse5";
import { aksharaRoman, KEPT_FINAL_A, LETTERS, MARK_NOTES, readWord, SILENT_RULES } from "../src/learn/devanagari.ts";
import { readablePage } from "./readable-html.mjs";
import { hintBudget, makeWordQuiz, similarWords } from "../src/learn/wordQuiz.ts";

export function verifyHindiWords(outDir) {
  const words = JSON.parse(readFileSync("data/content/hindi-words.json", "utf8"));
  assert.equal(new Set(words.map(word => word.id)).size, words.length, "duplicate Hindi word id");
  assert.equal(new Set(words.map(word => word.word)).size, words.length, "duplicate Hindi word");
  for (const word of words) {
    assert(/^[\p{Script=Devanagari}\s]+$/u.test(word.word), `${word.id}: word must be Devanagari`);
    assert(!/\p{Script=Hangul}|\p{Script=Devanagari}/u.test(word.roman), `${word.id}: romanization must be Latin`);
    assert(/\p{Script=Hangul}/u.test(word.meaning), `${word.id}: meaning must be Korean`);
    // 글자를 나눈 결과를 다시 이으면 원본 낱말과 로마자가 그대로 나와야 한다.
    const reading = readWord(word.word, word.roman);
    assert.equal(reading.map(group => group.map(akshara => akshara.text).join("")).join(" "), word.word.normalize("NFC"), `${word.id}: letters lost while splitting`);
    assert.equal(reading.map(group => group.map(aksharaRoman).join("")).join(" "), word.roman.normalize("NFC"), `${word.id}: romanization does not follow the letters`);
  }
  // 대표 사례: नमस्ते = न + म + स्ते, 그리고 स्ते = स् + त + े
  const [namaste] = readWord("नमस्ते", "namaste");
  assert.deepEqual(namaste.map(akshara => [akshara.text, aksharaRoman(akshara)]), [["न", "na"], ["म", "ma"], ["स्ते", "ste"]]);
  assert.deepEqual(namaste[2].parts.map(part => [part.kind, part.roman]), [["half", "s"], ["consonant", "t"], ["sign", "e"]]);
  // 발음하지 않는 기본 모음: नाम = nām (끝의 a는 소리 나지 않는다)
  const [nam] = readWord("नाम", "nām");
  assert.deepEqual(nam[1].parts.map(part => [part.kind, Boolean(part.silent)]), [["consonant", false], ["inherent", true]]);
  assert.throws(() => readWord("नाम", "nom"), /does not match/);
  // 묵음 a 규칙: 단어 끝 / 모음-자음-a-자음-모음 / 자음이 뭉치면 남김
  const rules = (word, roman) => readWord(word, roman)[0].flatMap(akshara => akshara.parts.filter(part => part.silent).map(part => part.rule));
  assert.deepEqual(rules("नाम", "nām"), ["final"]);
  assert.deepEqual(rules("लड़का", "laṛkā"), ["medial"]);
  assert.deepEqual(rules("नमस्ते", "namaste"), []);
  // 아누스와라 판정: 뒤 파열음과 같은 자리의 콧소리 / 그 밖의 자음·단어 끝은 앞 모음을 콧소리로
  const verdicts = (word, roman) => readWord(word, roman)[0].flatMap(akshara => akshara.parts.flatMap(part => part.verdict ? [part.verdict] : []));
  assert.deepEqual(verdicts("मिलेंगे", "mileṃge"), ["뒤 자음이 /g/이므로 같은 자리(연구개음)의 /ṅ/(ङ)으로 발음한다."]);
  assert.deepEqual(verdicts("पंजाब", "paṃjāb"), ["뒤 자음이 /j/이므로 같은 자리(경구개음)의 /ñ/(ञ)으로 발음한다."]);
  assert.deepEqual(verdicts("ठंडा", "ṭhaṃḍā"), ["뒤 자음이 /ḍ/이므로 같은 자리(권설음)의 /ṇ/(ण)으로 발음한다."]);
  assert.deepEqual(verdicts("हिंदी", "hiṃdī"), ["뒤 자음이 /d/이므로 같은 자리(치음)의 /n/(न)으로 발음한다."]);
  assert.deepEqual(verdicts("लंबा", "laṃbā"), ["뒤 자음이 /b/이므로 같은 자리(양순음)의 /m/(म)으로 발음한다."]);
  assert.deepEqual(verdicts("संसार", "saṃsār"), ["뒤 자음 /s/가 입을 완전히 막지 않는 소리(마찰음)이므로 앞의 모음을 콧소리로 발음한다."]);
  assert.deepEqual(verdicts("संयम", "saṃyam"), ["뒤 자음 /y/가 입을 완전히 막지 않는 소리(접근음)이므로 앞의 모음을 콧소리로 발음한다."]);
  assert.deepEqual(verdicts("नहीं", "nahīṃ"), ["단어의 끝이므로 앞의 모음을 콧소리로 발음한다."]);
  // 남는 끝 /a/: 끝 자음 묶음의 마지막이 y·r·l·v이면 남고, 막는 소리로 끝나면 빠진다.
  assert.deepEqual(verdicts("छात्र", "chātra"), ["끝 자음 묶음 /tr/의 마지막이 /r/이므로 /a/를 약하게 발음한다."]);
  assert.deepEqual(verdicts("वाक्य", "vākya"), ["끝 자음 묶음 /ky/의 마지막이 /y/이므로 /a/를 약하게 발음한다."]);
  assert.deepEqual(verdicts("शब्द", "śabd"), []);
  assert.deepEqual(verdicts("दोस्त", "dost"), []);
  // 단어장의 아누스와라는 모두 판정이 나야 하고, 그 판정이 읽기 경로에도 있어야 한다.
  const judged = words.flatMap(word => readWord(word.word, word.roman).flat().flatMap(akshara => akshara.parts
    .filter(part => part.kind === "mark" && part.glyph.endsWith("ं"))
    .map(part => { assert(part.verdict, `${word.id}: anusvara sound not judged`); return `${akshara.text}: ${part.verdict}`; })));

  // 단어장에서 끝 /a/가 남는 단어는 모두 규칙으로 설명되어야 한다.
  for (const word of words) for (const group of readWord(word.word, word.roman)) {
    const end = group.at(-1).parts.find(part => part.kind === "inherent" && !part.silent);
    if (end && group.length > 1) assert(end.verdict, `${word.id}: word-final /a/ is kept without a rule`);
    if (end?.verdict) judged.push(`${group.at(-1).text}: ${end.verdict}`);
  }
  // 반대 방향: 모음-자음-a-자음-모음 자리의 a는 빠져야 한다(कृपया = kṛpyā, संतरा = saṃtrā).
  const spokenVowel = akshara => akshara.parts.some(part => ["vowel", "sign"].includes(part.kind) || (part.kind === "inherent" && !part.silent));
  const single = akshara => akshara.parts.filter(part => ["half", "consonant"].includes(part.kind)).length === 1 && akshara.parts[0].kind === "consonant";
  for (const word of words) for (const group of readWord(word.word, word.roman)) {
    for (let index = 1; index < group.length - 1; index++) {
      const [before, akshara, after] = group.slice(index - 1, index + 2);
      const medial = akshara.parts.find(part => part.kind === "inherent");
      if (medial && !medial.silent && single(akshara) && akshara.parts.length === 2 && spokenVowel(before) && single(after) && spokenVowel(after)) {
        assert.fail(`${word.id}: ${akshara.text} keeps a medial /a/ that the vowel-consonant-a-consonant-vowel rule drops`);
      }
    }
  }
  const page = readablePage(readFileSync(join(outDir, "learn/hindi/words/index.html"), "utf8"), "https://example.org/");
  for (const word of words) for (const value of [word.word, word.roman, word.meaning]) assert(page.includes(value.normalize("NFC")) || page.includes(value), `${word.id}: ${value} missing from the reading path`);
  for (const rule of [...Object.values(SILENT_RULES), KEPT_FINAL_A, ...Object.values(MARK_NOTES)]) assert(page.includes(rule), `letter note missing from the reading path: ${rule}`);
  for (const verdict of judged) assert(page.includes(verdict), `letter verdict missing from the reading path: ${verdict}`);
  assert(readFileSync(join(outDir, "learn/hindi/index.html"), "utf8").includes('/learn/hindi/words"'), "Hindi page must link to the word study page");
  // 단어 퀴즈: 문항 수만큼 겹치지 않게, 앞 절반은 뜻 고르기·뒤 절반은 낱말 고르기, 보기 넷은 서로 구별되어야 한다.
  assert.deepEqual([5, 10, 25, 26, 50, 100].map(hintBudget), [5, 5, 5, 6, 10, 20], "hint budget: at least five, one per five questions rounded up");
  const meaningOf = new Map(words.map(word => [word.id, word.meaning]));
  let seed = 7;
  const random = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  for (const size of [5, 10, 37, words.length]) for (let round = 0; round < 40; round++) {
    const quiz = makeWordQuiz(words, size, random);
    assert.equal(quiz.length, size);
    assert.equal(new Set(quiz.map(question => question.id)).size, size, "a word quiz must not repeat a word");
    assert.deepEqual(quiz.map(question => question.kind), quiz.map((_, index) => index < Math.ceil(size / 2) ? "meaning" : "word"));
    for (const question of quiz) {
      assert(question.choices.includes(question.id) && new Set(question.choices).size === 4, `${question.id}: four distinct choices with the answer`);
      assert.equal(new Set(question.choices.map(id => meaningOf.get(id))).size, 4, `${question.id}: choices must differ in meaning`);
      for (const id of question.choices) assert(id === question.id || !similarWords(id, question.id), `${question.id}: near-synonym ${id} offered as a wrong choice`);
    }
  }
  const retry = makeWordQuiz(words, 3, random, ["nam", "pani", "ghar"]);
  assert.deepEqual(retry.map(question => question.id).sort(), ["ghar", "nam", "pani"], "retry asks only the missed words");
  const hindi = readFileSync(join(outDir, "learn/hindi/index.html"), "utf8");
  assert(hindi.includes('/learn/hindi/words/quiz"'), "Hindi page must link to the word quiz");
  const quizHtml = readFileSync(join(outDir, "learn/hindi/words/quiz/index.html"), "utf8");
  assert(quizHtml.includes("wq-setup"), "word quiz page must be prerendered with its setup screen");
  const quizText = readFileSync(join(outDir, "learn/hindi/words/quiz/index.md"), "utf8");
  for (const label of ["시간 제한", "제한 없음", "문항당", "퀴즈 전체", "퀴즈 시작"]) {
    assert(readablePage(quizHtml, "https://example.org/").includes(label) && quizText.includes(label), `quiz setup option missing from HTML or text: ${label}`);
  }
  // 데바나가리 익히기: 글자표의 모든 글자와 로마자가 연습을 시작하지 않아도 글로 읽혀야 한다.
  const scriptHtml = readFileSync(join(outDir, "learn/hindi/script/index.html"), "utf8");
  const script = readablePage(scriptHtml, "https://example.org/");
  const notes = JSON.parse(readFileSync("data/content/hindi-letter-notes.json", "utf8"));
  assert.equal(new Set(notes.map(note => note.glyph)).size, notes.length, "letter explanations must have unique glyphs");
  const walk = node => [node, ...(node.childNodes ?? []).flatMap(walk)];
  const attr = (node, name) => node.attrs?.find(item => item.name === name)?.value;
  const nodes = walk(parse(scriptHtml, { scriptingEnabled: false }));
  const tiles = nodes.filter(node => attr(node, "class")?.split(" ").includes("sc-tile"));
  for (const tile of tiles) {
    const glyph = tile.childNodes.find(node => node.tagName === "b")?.childNodes.map(node => node.value ?? "").join("");
    const trigger = tile.childNodes.find(node => attr(node, "popovertarget"));
    assert.equal(Boolean(trigger), notes.some(note => note.glyph === glyph), `${glyph}: help must be attached only to a letter with an explanation`);
    if (trigger) {
      assert.equal(trigger.tagName, "button", `${glyph}: help must be keyboard accessible`);
      const panel = nodes.find(node => attr(node, "id") === attr(trigger, "popovertarget"));
      assert(panel && attr(panel, "popover") === "auto" && attr(panel, "role") === "dialog", `${glyph}: help must target a dismissible explanation panel`);
      for (let parent = trigger.parentNode; parent; parent = parent.parentNode) assert.notEqual(parent.tagName, "button", "help buttons must not be nested in buttons");
    }
  }
  // 반대 방향: 설명이 있는 글자는 글자표에 그 칸이 있어 ? 로 열 수 있어야 한다(점 찍은 글자의 조합 순서 등).
  const tileGlyphs = new Set(tiles.filter(tile => tile.childNodes.some(node => attr(node, "popovertarget")))
    .map(tile => tile.childNodes.find(node => node.tagName === "b")?.childNodes.map(node => node.value ?? "").join("")));
  for (const note of notes) assert(tileGlyphs.has(note.glyph), `${note.id}: explanation has no tile to open it from (${note.glyph})`);
  // Reading content is complete but must not add visible paragraphs in normal browsing.
  const visibleNodes = walk(parse(scriptHtml, { scriptingEnabled: true }));
  for (const note of notes) assert(!visibleNodes.some(node => attr(node, "id") === `hindi-letter-note-${note.id}`), "letter reading fallback leaked into the visible page");
  for (const [glyph, roman] of [...Object.entries(LETTERS.vowels), ...Object.entries(LETTERS.consonants)]) {
    assert(script.includes(glyph) && script.includes(roman), `script page is missing ${glyph} ${roman}`);
  }
  for (const [base, roman] of Object.entries(LETTERS.dotted)) assert(script.includes(base + "़") && script.includes(roman), `script page is missing the dotted letter ${base}़ ${roman}`);
  for (const sign of Object.keys(LETTERS.signs)) assert(script.includes("क" + sign), `script page is missing the sign on क: ${sign}`);
  assert(hindi.includes('/learn/hindi/script"'), "Hindi page must link to the script page");
  assert(hindi.indexOf('/learn/hindi/script"') < hindi.indexOf('/learn/hindi/words"'), "script practice comes before the word deck");
  console.log(`PASS: ${words.length} Hindi words split into letters that rebuild the word and its romanization; study page linked and readable without JavaScript.`);
}
