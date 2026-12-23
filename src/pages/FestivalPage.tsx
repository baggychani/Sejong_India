import { Fragment, useId, useRef, type CSSProperties } from "react";
import { Link, useSearchParams } from "react-router";
import { Icon } from "../site/Icon";
import { usePageTitle } from "../site/title";
import { siteTitle } from "../site/sections";
import { days, festivals, indiaShape, months, type Festival } from "../site/festivals";
import { compactDial, wideDial } from "../site/festivalDial";
import { FestivalModel } from "./FestivalModel";
import "../styles/festivals.css";

// Twelve divisions follow the actual lengths of the months. Use a single path
// for the small graduation marks to keep the initial HTML compact.
function polar(degrees: number, radius: number) {
  const phi = degrees * Math.PI / 180;
  return [Number((Math.sin(phi) * radius).toFixed(3)), Number((-Math.cos(phi) * radius).toFixed(3))];
}
const ticks = Array.from({ length: days }, (_, i) => {
  const deg = i * 360 / days;
  return "M" + polar(deg, 225) + "L" + polar(deg, 231);
}).join("");
const doubleRing = festivals.some(item => item.inner);
const compactScale = doubleRing ? compactDial.scale : 1;
const wideScale = doubleRing ? wideDial.scale : 1;
function radius(layout: typeof compactDial, item: Festival) {
  return doubleRing ? (item.inner ? layout.inner : layout.outer) : layout.radius;
}

function Dial({ current }: { current: Festival }) {
  const petal = useId();
  return <svg className="festival-engraving" aria-hidden="true" viewBox="-320 -320 640 640" fill="none" stroke="currentColor">
    <defs>
      <g id={petal}>
        <path d="M0-105Q-49-139 0-194Q49-139 0-105Z M0-117Q-33-145 0-183Q33-145 0-117Z" />
        <path d="M0-193Q5-183 18-181Q30-179 26-166Q21-155 15-163Q11-170 18-170M0-193Q-5-183-18-181Q-30-179-26-166Q-21-155-15-163Q-11-170-18-170" />
        <circle cy="-172" r="2" fill="currentColor" />
      </g>
    </defs>
    <g className="festival-petals">
      {Array.from({ length: 24 }, (_, i) => <use key={i} href={"#" + petal} transform={"rotate(" + i * 15 + ")"} />)}
    </g>
    <g strokeOpacity=".42">
      <circle r="197" /><circle r="222"/><circle r="234"/>
      <g strokeDasharray="1 6" strokeWidth="2">
        {doubleRing ? <>
          <circle className="dial-compact" r={compactDial.inner / compactScale} />
          <circle className="dial-compact" r={compactDial.outer / compactScale} />
          <circle className="dial-wide" r={wideDial.inner / wideScale} />
          <circle className="dial-wide" r={wideDial.outer / wideScale} />
        </> : <circle r="273"/>}
      </g>
    </g>
    <path d={ticks} strokeOpacity=".7" />
    {festivals.map(item => {
      const [x, y] = polar(item.degrees, 229);
      const [endX, endY] = polar(item.slot ?? item.degrees, radius(compactDial, item) / compactScale);
      const [wideX, wideY] = polar(item.wideSlot ?? item.degrees, radius(wideDial, item) / wideScale);
      return <g key={item.id} strokeWidth={item === current ? 2.5 : 1.5}>
        {item.slot !== null && <>
          <path className="dial-compact" d={`M${x} ${y}L${endX} ${endY}`} />
          <path className="dial-wide" d={`M${x} ${y}L${wideX} ${wideY}`} />
        </>}
        <circle cx={x} cy={y} r={item === current ? 4.6 : 3.2} fill="currentColor" stroke="#1c1423" />
      </g>;
    })}
    {months.map(({ start, middle }, i) => {
      const [x, y] = polar(middle, 210);
      return <g key={i}>
        <g transform={"rotate(" + start + ")"}>
          <path d="M0-238V-222M-3-209L0-214L3-209L0-204Z" fill="currentColor" strokeWidth=".8" />
          <path d="M-4-242L0-247L4-242L0-237Z" strokeOpacity=".6" />
        </g>
        <text x={x} y={y} dy=".34em" textAnchor="middle" stroke="none" fill="currentColor">{i + 1}월</text>
      </g>;
    })}
  </svg>;
}

const onDial = festivals.filter(item => item.slot !== null);
const overflow = festivals.filter(item => item.slot === null);

function Wheel({ current, choose }: { current: Festival; choose: (item: Festival) => void }) {
  function option(item: Festival) {
    const [x, y] = polar(item.slot ?? item.degrees, radius(compactDial, item) * 100 / 640);
    const [wideX, wideY] = polar(item.wideSlot ?? item.degrees, radius(wideDial, item) * 100 / 640);
    const label = item.ko + " · " + item.native + " · " + item.when;
    return <button className={item.slot === null ? "festival-extra" : "festival-stop"} type="button" key={item.id}
      style={item.slot === null ? undefined : {
        "--left": 50 + x + "%", "--top": 50 + y + "%",
        "--wide-x": 50 + wideX + "%", "--wide-y": 50 + wideY + "%",
      } as CSSProperties}
      aria-pressed={item === current} aria-label={label} aria-controls="festival-selection"
      onClick={() => choose(item)} data-festival={item.id}>
      {item.poster ? <img src={item.poster} alt="" width="80" height="80" draggable="false"/> : item.slot === null ? null : item.ko}
      <span aria-hidden="true" className={item.slot === null ? "festival-caption" : x > 0 ? "festival-tip to-left" : "festival-tip"}>
        {item.slot === null && <time dateTime={item.date}>{item.date.slice(5).replace("-", ".")}</time>}
        {item.ko} <bdi lang={item.language.tag}>{item.native}</bdi>
      </span>
    </button>;
  }
  return <div className="festival-calendar">
    <div className="festival-wheel" data-rings={doubleRing ? 2 : 1}
      style={{ "--compact-scale": compactScale, "--wide-scale": wideScale } as CSSProperties}>
      <Dial current={current} />
      <div className="festival-needle" aria-hidden="true" style={{ transform: "rotate(" + current.degrees + "deg)" }} />
      <div className="festival-sparks" key={"sparks-" + current.id} aria-hidden="true">
        {Array.from({ length: 28 }, (_, i) => {
          const [x, y] = polar(137.5 * i, 20 + (i % 5) * 2.4);
          return <i key={i} style={{ left: 50 + x + "%", top: 50 + y + "%", animationDelay: i % 7 * .21 + "s" }} />;
        })}
      </div>
      {current.poster && current.spin
        ? <FestivalModel key={current.id} name={current.ko} poster={current.poster} spin={current.spin} />
        : <span className="festival-monogram" lang={current.language.tag}>{current.native}</span>}
      <div className="festival-orbit" role="group" aria-label="월별 축제 선택">{onDial.map(option)}</div>
    </div>
    {overflow.length > 0 && <div className="festival-grid" role="group" aria-label="같은 달의 다른 축제">
      {overflow.map(option)}
    </div>}
  </div>;
}

function Location({ item }: { item: Festival }) {
  const [x, y] = item.center;
  return <Link className="festival-location" to={"/bharat/map?place=" + item.stateId}>
    <span>{item.region} <bdi lang={item.language.tag}>{item.regionNative}</bdi></span>
    {item.place && <span>{item.place} <bdi lang={item.language.tag}>{item.placeNative}</bdi></span>}
    <svg className="festival-locator" viewBox="0 0 120 122" width="120" height="122" aria-hidden="true">
      <path d={indiaShape} fill="currentColor" fillOpacity=".12" stroke="currentColor" strokeWidth=".8"/>
      <path d={item.shape} fill="currentColor" stroke="currentColor" />
      <circle cx={x} cy={y} r="7" stroke="currentColor" fill="none" />
      <circle cx={x} cy={y} r="3" fill="currentColor" stroke="#131327" strokeWidth="1.6" />
    </svg>
  </Link>;
}

function FestivalSources({ item }: { item: Festival }) {
  const modal = useRef<HTMLDialogElement>(null);
  const id = "sources-" + item.id;

  function showSources() {
    const dialog = modal.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
    dialog.querySelector(".festival-source-panel")?.scrollTo(0, 0);
  }

  return <>
    <button type="button" className="festival-sources" aria-label="출처" aria-haspopup="dialog"
      aria-controls={id} onClick={showSources}>
      <Icon name="learn" /><span aria-hidden="true">출처</span>
    </button>
    <dialog className="festival-source-dialog" ref={modal} id={id} aria-labelledby={id + "-title"}
      onKeyDown={event => event.stopPropagation()}
      onClick={event => {
        if (event.currentTarget === event.target) event.currentTarget.close();
      }}>
      <div className="festival-source-panel">
        <header>
          {item.poster && <img src={item.poster} alt="" width="64" height="64" />}
          <div>
            <h2 id={id + "-title"}>{item.ko} 출처</h2>
            <bdi lang={item.language.tag}>{item.native}</bdi>
          </div>
          <button type="button" aria-label="출처 닫기" onClick={() => modal.current?.close()}><Icon name="close" /></button>
        </header>
        <ul>{item.sources.map(source => <li key={source.url}>
          <a href={source.url} target="_blank" rel="noreferrer">{source.title}
            <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor"
              strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 16 16 4M5 4h11v11" />
            </svg>
          </a>
        </li>)}</ul>
      </div>
    </dialog>
  </>;
}

function FestivalStory({ item }: { item: Festival }) {
  return <article id={"festival-" + item.id} className="festival-story">
    <header>
      <p className="festival-date"><time dateTime={item.date}>{item.when} {item.weekday}</time>
        <span aria-hidden="true" />{item.theme}</p>
      <h1>{item.ko}</h1>
      <div className="festival-names">
        <bdi lang={item.language.tag}>{item.native}</bdi>
        <Link to={"/bharat/languages/" + item.languageId}>{item.language.ko}</Link>
        <span lang="en">{item.en}</span>
      </div>
    </header>
    <p className="festival-storyline">{item.summary}</p>
    <dl className="festival-scenes">
      {item.scenes.map(scene => <div key={scene.label}>
        <dt>{scene.label}</dt><dd>{scene.text}</dd>
      </div>)}
    </dl>
    <dl className="festival-facts">
      <div><dt>대표 지역</dt><dd><Location item={item} /></dd></div>
      {item.religions.length > 0 && <div><dt>종교·문화</dt><dd>
        {item.religions.map((religion, i) => <Fragment key={religion.id}>{i > 0 && " · "}
          {religion.href ? <Link to={religion.href}>{religion.ko}</Link> : religion.ko}</Fragment>)}
        {item.tradition && <span className="festival-tradition">{item.tradition}</span>}
      </dd></div>}
      <div><dt>공휴일</dt><dd><span>{item.holiday}</span>{item.note && <small>{item.note}</small>}</dd></div>
    </dl>
    <FestivalSources item={item} />
  </article>;
}

export function FestivalPage() {
  usePageTitle("축제 · " + siteTitle);
  const [params, setParams] = useSearchParams();
  const current = festivals.find(item => item.id === params.get("festival"))
    ?? festivals.find(item => item.id === "diwali") ?? festivals[0];
  const index = festivals.indexOf(current);
  const choose = (item: Festival) => setParams({ festival: item.id }, { replace: true });
  const step = (offset: number) => choose(festivals[(index + offset + festivals.length) % festivals.length]);
  return <section className="festival-page" data-current={current.id}
    onKeyDown={event => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        event.preventDefault();
        step(event.key === "ArrowRight" ? 1 : -1);
      }
    }}>
    <div className="festival-stage">
      <Wheel current={current} choose={choose} />
      <div className="festival-selection" id="festival-selection" aria-live="polite">
        <FestivalStory item={current} key={current.id} />
      </div>
    </div>
    <noscript>
      <section className="festival-reference">
        <p>원형 달력에는 1월부터 12월까지 시계 방향으로 축제를 배치했습니다. 날짜는 각 항목에 적힌 기관의 공휴일 기준이며, 지도에는 축제와 관련된 대표 지역을 표시했습니다.</p>
        {festivals.filter(item => item !== current).map(item => <FestivalStory key={item.id} item={item} />)}
      </section>
    </noscript>
  </section>;
}
