import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { mapSection, siteTitle } from "../site/sections";
import { usePageTitle } from "../site/title";
import { Icon } from "../site/Icon";
import { MapView } from "../map/MapView";
import { DetailCard } from "../map/details";
import { MapReference } from "../map/MapReference";
import { QuizPanel, quizMapState } from "../map/QuizPanel";
import { answerQuestion, makeQuiz, missedQuestions, nextQuestion, startQuiz, type QuizRun } from "../map/quiz";
import {
  adminShapes,
  cityPoints,
  countryGeometryOnly,
  details,
  fitGeometry,
  instituteList,
  institutePoints,
  landformShapes,
  mapConfig,
  neighborShapes,
  partCallouts,
  quizRegions,
  riverShapes,
  stateRows,
  territoryRows,
  type RegionRow,
} from "../map/indiaModel";

const quizNames = new Map(quizRegions.map(region => [region.id, region.name]));
const newQuiz = () => startQuiz(makeQuiz(quizRegions));
type Directory = "institutes" | "states" | "territories";
const directories = {
  states: { title: "주", rows: stateRows },
  territories: { title: "연방직할지", rows: territoryRows },
} as const;

export function MapPage() {
  const [quiz, setQuiz] = useState<QuizRun | null>(null);
  const quizButton = useRef<HTMLButtonElement>(null);
  const [visible, setVisible] = useState(
    () => new Set(mapConfig.layers.filter((layer) => layer.visible).map((layer) => layer.id)),
  );
  const [params, setParams] = useSearchParams();
  const requestedPlace = params.get("place");
  const selectedId = requestedPlace && details.has(requestedPlace) ? requestedPlace : null;
  const [stateSelectionEnabled, setStateSelectionEnabled] = useState(true);
  const selectingStates = visible.has("admin") && stateSelectionEnabled;
  const [directory, setDirectory] = useState<Directory>("institutes");
  const panel = useRef<HTMLElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const lastPlaceId = useRef<string | null>(null);

  usePageTitle(`${mapSection.title} · ${siteTitle}`);

  useEffect(() => {
    if (!selectedId || !instituteList.some(institute => institute.id === selectedId)) return;
    setVisible(current => current.has("sejong") ? current : new Set(current).add("sejong"));
  }, [selectedId]);

  useEffect(() => {
    if (!panel.current) return;
    // URL 변경이 반영되어 목록이 다시 렌더링된 뒤에만 초점을 돌려준다.
    const previousId = lastPlaceId.current;
    lastPlaceId.current = selectedId;
    if (!selectedId) {
      if (!previousId) return;
      panel.current.scrollTop = 0;
      const rows = panel.current.querySelectorAll<HTMLButtonElement>("button[data-id]");
      const target = Array.from(rows).find(row => row.dataset.id === previousId);
      (target ?? rows[0])?.focus();
      return;
    }
    panel.current.scrollTop = 0;
    closeButton.current?.focus({ preventScroll: true });
    if (window.matchMedia("(max-width: 800px)").matches) {
      panel.current.scrollIntoView({ block: "start" });
    }
  }, [selectedId]);

  function openPlace(id: string) {
    setParams(current => {
      const next = new URLSearchParams(current);
      next.set("place", id);
      return next;
    });
  }

  function clearPlace() {
    setParams(current => {
      const next = new URLSearchParams(current);
      next.delete("place");
      return next;
    }, { replace: true });
  }

  function showDirectory(next: Directory) {
    setDirectory(next);
    clearPlace();
  }

  function toggle(id: string) {
    setVisible((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const selected = selectedId ? details.get(selectedId) : undefined;
  const answer = (id: string) => setQuiz(run => run && answerQuestion(run, id));
  function closeQuiz() {
    setQuiz(null);
    requestAnimationFrame(() => quizButton.current?.focus({ preventScroll: true }));
  }

  return (
    <>
    <div className={quiz ? "map-page is-quiz" : "map-page"} onKeyDown={event => {
      if (!quiz || event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
      if (event.key === "Escape") closeQuiz();
      const question = quiz.questions[quiz.index];
      if (question?.kind === "name" && /^[1-4]$/.test(event.key)) {
        answer(question.choices[Number(event.key) - 1]);
      }
    }}>
      <MapView
        fit={fitGeometry}
        country={countryGeometryOnly}
        neighbors={neighborShapes}
        areas={landformShapes}
        boundaries={adminShapes}
        lines={riverShapes}
        points={[...cityPoints, ...institutePoints]}
        visibleLayers={visible}
        selectingStates={selectingStates}
        onToggleStateSelection={() => {
          if (!visible.has("admin")) setVisible((current) => new Set(current).add("admin"));
          setStateSelectionEnabled(!selectingStates);
        }}
        quiz={quiz ? quizMapState(quiz, quizNames, answer) : undefined}
        quizButton={quizButton}
        onStartQuiz={() => {
          if (selectedId) clearPlace();
          setQuiz(newQuiz());
        }}
        selectedId={quiz ? null : selectedId}
        callouts={quiz || !selectedId ? [] : partCallouts.get(selectedId) ?? []}
        onSelect={(id) => {
          if (id) openPlace(id);
          else clearPlace();
        }}
        projection={mapConfig.projection}
        layers={mapConfig.layers.map((layer) => ({
          id: layer.id,
          label: layer.label,
          pressed: visible.has(layer.id),
        }))}
        onToggleLayer={toggle}
      />
      <aside ref={panel} className="detail" aria-label={quiz ? "지도 퀴즈" : "장소 정보"}>
        {quiz ? (
          <QuizPanel run={quiz} names={quizNames} onPick={answer}
            onNext={() => setQuiz(run => run && nextQuestion(run))}
            onRestart={() => setQuiz(newQuiz())}
            onRetry={() => setQuiz(startQuiz(missedQuestions(quiz)))}
            onClose={closeQuiz}
            onOpenPlace={(id) => { setQuiz(null); openPlace(id); }} />
        ) : selected ? (
          <>
            <div className="detail-nav">
              <button ref={closeButton} className="back-to-list" onClick={() => showDirectory("institutes")}><Icon name="back" />학당 목록</button>
              {selected.eyebrow === "주" && <button className="back-to-list" onClick={() => showDirectory("states")}><Icon name="back" />주 목록</button>}
              {selected.eyebrow === "연방직할지" && <button className="back-to-list" onClick={() => showDirectory("territories")}><Icon name="back" />연방직할지 목록</button>}
            </div>
            <DetailCard key={selected.id} detail={selected} />
          </>
        ) : directory === "institutes" ? (
          <>
            <header className="list-heading"><h1>인도 세종학당</h1><span>{instituteList.length}곳</span></header>
            <ul className="institute-list">
              {instituteList.map((institute) => (
                <li key={institute.id}>
                  <button
                    type="button"
                    data-id={institute.id}
                    onClick={() => {
                      setVisible((current) => current.has("sejong") ? current : new Set(current).add("sejong"));
                      openPlace(institute.id);
                    }}
                  >
                    <i className="row-pin"><Icon name="pin" /></i>
                    <div>
                      <strong>
                        {institute.names.ko}{" "}
                        {institute.notice && (
                          <span className="recruitment-mark" role="img" aria-label={institute.notice.label} title={institute.notice.label}>
                            {institute.notice.symbol}
                          </span>
                        )}
                      </strong>
                      <span>{institute.place}</span>
                    </div>
                    <Icon name="arrow" />
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <RegionDirectory
            title={directories[directory].title}
            rows={directories[directory].rows}
            onOpen={openPlace}
          />
        )}
      </aside>
    </div>
    <noscript><MapReference /></noscript>
    </>
  );
}

function RegionDirectory({ title, rows, onOpen }: { title: string; rows: RegionRow[]; onOpen: (id: string) => void }) {
  return (
    <div className="region-directory">
      <header className="list-heading"><h1>{title}</h1><span>{rows.length}곳</span></header>
      <ul className="region-list">
        {rows.map(row => (
          <li key={row.id}>
            <button type="button" data-id={row.id} onClick={() => onOpen(row.id)}>
              <strong>{row.title}</strong>
              <span>{row.capital}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
