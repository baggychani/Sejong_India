import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { geoCentroid } from "d3-geo";
import { lessonPlanForm } from "../src/site/lessonPlanForm.ts";
import { readablePage } from "./readable-html.mjs";
import { answerQuestion, makeQuiz, missedQuestions, nextQuestion, quizGuide, quizWeight, startQuiz, QUIZ_LENGTH } from "../src/map/quiz.ts";
import { positionLabels, positionSpots } from "../src/map/quizLayout.ts";
import adminData from "../src/map/adminData.ts";

// 난수를 고정해 같은 검사가 매번 같은 문제지를 본다.
function seeded(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

function verifyReview(questions) {
  let run = startQuiz(questions);
  assert.equal(nextQuestion(run), run, "unanswered questions cannot be skipped");
  assert.equal(answerQuestion(run, "invalid"), run, "only listed choices can be picked");
  const mistakes = [questions[1], questions.at(-1)];
  for (const question of questions) {
    const wrong = question.kind === "name" ? question.choices.find(id => id !== question.id) : questions[0].id;
    run = answerQuestion(run, mistakes.includes(question) ? wrong : question.id);
    assert.equal(answerQuestion(run, question.id), run, "the first answer stands");
    run = nextQuestion(run);
  }
  assert.equal(run.index, questions.length);
  assert.equal(nextQuestion(run), run);
  assert.equal(answerQuestion(run, questions[0].id), run);
  assert.deepEqual(missedQuestions(run), mistakes);
  const retry = startQuiz(missedQuestions(run));
  assert.deepEqual(retry.picks, []);
  assert.equal(retry.index, 0);
  const last = nextQuestion(answerQuestion(retry, mistakes[0].id));
  assert.equal(last.questions[last.index].kind, "locate");
  const perfect = nextQuestion(answerQuestion(last, mistakes[1].id));
  assert.equal(perfect.index, perfect.questions.length);
  assert.deepEqual(missedQuestions(perfect), []);
}

function verifyMapLayout(regions) {
  const size = { width: 320, height: 248 };
  const names = new Map(regions.map(region => [region.id, region.name]));
  const spots = regions.slice().sort((a, b) => b.name.length - a.name.length).slice(0, QUIZ_LENGTH)
    .map(({ id }, i) => ({ id, x: 305 + i, y: 20 + i, small: i < 5 }));
  const pins = positionSpots(spots, size);
  assert.equal(pins.length, 5);
  for (const [i, pin] of pins.entries()) {
    assert(pin.x >= 12 && pin.x <= size.width - 12 && pin.y >= 12 && pin.y <= size.height - 12);
    assert(pins.slice(0, i).every(p => Math.hypot(pin.x - p.x, pin.y - p.y) >= 24), "touch targets overlap");
  }
  const labels = positionLabels(spots, names, size);
  assert.equal(labels.length, QUIZ_LENGTH);
  for (const [i, label] of labels.entries()) {
    assert(label.x >= label.width / 2 && label.x <= size.width - label.width / 2);
    assert(label.y >= 11 && label.y <= size.height - 11);
    assert(labels.slice(0, i).every(p => Math.abs(p.y - label.y) >= 22 || Math.abs(p.x - label.x) >= (p.width + label.width) / 2), "labels overlap");
  }
}

export function verifyQuiz(outDir) {
  const admin = adminData.features;
  const regions = admin.map(feature => {
    const [lon, lat] = geoCentroid(feature);
    return { id: feature.properties.iso_3166_2, name: feature.properties.name_ko, lon, lat };
  });
  assert.equal(new Set(regions.map(region => region.name)).size, regions.length, "quiz answers need distinct names");
  assert.equal(regions.find(region => region.id === "IN-KL").name, "케랄람", "quiz prompts, choices and results must use the current state name");
  const ids = new Set(regions.map(region => region.id));
  const asked = new Map();
  const ROUNDS = 3000;
  for (let round = 0; round < ROUNDS; round++) {
    const quiz = makeQuiz(regions, seeded(round + 1));
    assert.equal(quiz.length, QUIZ_LENGTH);
    assert.equal(new Set(quiz.map(question => question.id)).size, QUIZ_LENGTH, "a quiz must not ask the same region twice");
    assert.deepEqual(quiz.map(question => question.kind), [...Array(5).fill("name"), ...Array(5).fill("locate")], "five naming questions, then five locating questions");
    for (const question of quiz) {
      assert(ids.has(question.id));
      asked.set(question.id, (asked.get(question.id) ?? 0) + 1);
      if (question.kind !== "name") continue;
      assert.equal(new Set(question.choices).size, 4, "four distinct choices");
      assert(question.choices.includes(question.id), "the answer must be among the choices");
      assert(question.choices.every(id => ids.has(id)));
    }
  }
  assert.equal(asked.size, regions.length, "every state and territory can be asked");
  // 우선순위가 낮은 곳은 나오긴 하되 다른 곳의 절반보다 덜 나와야 한다.
  const usual = regions.filter(region => quizWeight(region.id) === 1).map(region => asked.get(region.id));
  const average = usual.reduce((sum, count) => sum + count, 0) / usual.length;
  for (const region of regions.filter(region => quizWeight(region.id) < 1)) {
    assert(asked.get(region.id) > 0 && asked.get(region.id) < average / 2, `${region.id}: low-priority regions must appear less often`);
  }
  assert(Math.min(...usual) > average * 0.8, "ordinary regions should be asked about equally often");
  verifyReview(makeQuiz(regions, seeded(77)));
  verifyMapLayout(regions);
  const html = readFileSync(join(outDir, "bharat/map/index.html"), "utf8");
  assert.match(html, /<button[^>]*class="quiz-toggle"[^>]*>\s*퀴즈 풀기\s*<\/button>/, "map quiz must start with a text-only button");
  const mapText = readablePage(html, "https://example.org/");
  const mapMarkdown = readFileSync(join(outDir, "bharat/map/index.md"), "utf8");
  for (const line of quizGuide) {
    assert(mapText.includes(line) && mapMarkdown.includes(line), `quiz instructions missing: ${line}`);
  }
  // 교안 양식: 책장의 종이 한 장이 양식 페이지로 이어지고, 양식의 칸 이름이 글로 읽혀야 한다.
  const shelf = readFileSync(join(outDir, "lessons/index.html"), "utf8");
  assert(shelf.includes(`/lessons/${lessonPlanForm.slug}"`) && shelf.includes('class="plan-sheet-link"'), "lesson plan sheet missing from the shelf");
  const formText = readablePage(readFileSync(join(outDir, `lessons/${lessonPlanForm.slug}/index.html`), "utf8"), "https://example.org/");
  const formMarkdown = readFileSync(join(outDir, `lessons/${lessonPlanForm.slug}/index.md`), "utf8");
  for (const value of [lessonPlanForm.title, lessonPlanForm.context, lessonPlanForm.source, ...lessonPlanForm.header.flatMap(cell => [cell.label, cell.value]), ...lessonPlanForm.rows,
    lessonPlanForm.materials.label, ...lessonPlanForm.materials.who, ...lessonPlanForm.columns, ...lessonPlanForm.stages].filter(Boolean)) {
    assert(formText.includes(value) && formMarkdown.includes(value), `lesson plan form is missing ${value}`);
  }
  console.log(`PASS: ${QUIZ_LENGTH} distinct questions (5 naming, 5 locating) cover all ${regions.length} regions. Review, map labels, touch targets and static instructions verified.`);
}
