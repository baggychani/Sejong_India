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
      const linked = grouped && current.month === item.month ? current : item;
      const [x, y] = polar(item.degrees, 229);
      const [startX, startY] = polar(linked.degrees, 229);
      const [endX, endY] = polar(item.slot ?? item.degrees, radius(compactDial, item) / compactScale);
      const [wideX, wideY] = polar(item.wideSlot ?? item.degrees, radius(wideDial, item) / wideScale);
      return <g key={item.id} strokeWidth={item === current ? 2.5 : 1.5}>
        {item.slot !== null && <>
          <path className="dial-compact" d={`M${startX} ${startY}L${endX} ${endY}`} />
          <path className="dial-wide" d={`M${startX} ${startY}L${wideX} ${wideY}`} />
        </>}
        {item.day !== null && <circle cx={x} cy={y} r={item === current ? 4.6 : 3.2} fill="currentColor" stroke="#1c1423" />}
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

const grouped = festivals.some(item => item.slot === null);
const stops = festivals.filter(item => item.slot !== null).map(marker => ({
  marker, options: grouped ? festivals.filter(item => item.month === marker.month) : [marker],
}));

type Selection = { current: Festival; choose: (item: Festival) => void };
function label(item: Festival) {
  return item.ko + " · " + item.native + " · " + item.when;
}

function CalendarStop({ marker, options, current, choose }: Selection & typeof stops[number]) {
  const modal = useRef<HTMLDialogElement>(null);
  const multiple = options.length > 1;
  const year = options[0].date.slice(0, 4);
  const sameYear = options.every(item => item.date.startsWith(year));
  const active = options.includes(current);
  const cover = active ? current : marker;
  const month = marker.month + 1 + "월";
  const id = "festival-month-" + (marker.month + 1);
  const [x, y] = polar(marker.slot!, radius(compactDial, marker) * 100 / 640);
  const [wideX, wideY] = polar(marker.wideSlot!, radius(wideDial, marker) * 100 / 640);

  function open(button: HTMLButtonElement) {
    if (!multiple) return choose(marker);
    const dialog = modal.current!;
    const rect = button.getBoundingClientRect();
    dialog.style.setProperty("--from-x", rect.left + rect.width / 2 - window.innerWidth / 2 + "px");
    dialog.style.setProperty("--from-y", rect.top + rect.height / 2 - window.innerHeight / 2 + "px");
    dialog.showModal();
    const focused = dialog.querySelector<HTMLButtonElement>(active ? '[aria-pressed="true"]' : ".festival-extra");
    focused?.focus({ preventScroll: true });
    if (focused) {
      const list = focused.parentElement!;
      list.scrollTop = focused.offsetTop - (list.clientHeight - focused.offsetHeight) / 2;
    }
  }

  return <>
    <button className="festival-stop" type="button"
      style={{
        "--left": 50 + x + "%", "--top": 50 + y + "%",
        "--wide-x": 50 + wideX + "%", "--wide-y": 50 + wideY + "%",
      } as CSSProperties}
      data-festival={multiple ? undefined : marker.id} data-month={marker.month + 1}
      data-active={active} aria-pressed={multiple ? undefined : active}
      aria-haspopup={multiple ? "dialog" : undefined}
      aria-controls={multiple ? id : "festival-selection"}
      aria-label={multiple ? month + " 축제 " + options.length + "개" + (active ? " · 선택됨 " + label(current) : "") : label(marker)}
      onClick={event => open(event.currentTarget)}>
      <img src={cover.poster} alt="" width="80" height="80" draggable="false"/>
      {multiple && <span className="festival-total" style={x < 0 ? { left: "-4%", right: "auto" } : undefined} aria-hidden="true">{options.length}</span>}
      <span aria-hidden="true" className={x > 0 ? "festival-tip to-left" : "festival-tip"}>
        {multiple ? month + " 축제 " + options.length + "개" : <>{marker.ko} <bdi lang={marker.language.tag}>{marker.native}</bdi></>}
      </span>
    </button>
    {multiple && <dialog className="festival-month-dialog" ref={modal} id={id} aria-labelledby={id + "-title"}
      onClick={event => {
        if (event.currentTarget === event.target) event.currentTarget.close();
      }}
      onKeyDown={event => {
        event.stopPropagation();
        const keys = ["ArrowUp", "ArrowLeft", "ArrowDown", "ArrowRight"];
        if (!keys.includes(event.key)) return;
        event.preventDefault();
        const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>(".festival-extra")];
        const at = buttons.findIndex(node => node === document.activeElement);
        const shift = keys.indexOf(event.key) < 2 ? -1 : 1;
        buttons[at < 0 ? 0 : (at + shift + buttons.length) % buttons.length].focus();
      }}>
      <div className="festival-month-panel">
        <header>
          <h2 id={id + "-title"}>{sameYear && year + "년 "}{month}의 축제</h2>
          <button type="button" aria-label="목록 닫기" onClick={() => modal.current?.close()}><Icon name="close" /></button>
        </header>
        <div className="festival-choices">
          {options.map(item => <button key={item.id} className="festival-extra" type="button"
            data-festival={item.id} aria-pressed={item === current} aria-label={label(item)} aria-controls="festival-selection"
            onClick={() => { modal.current?.close(); choose(item); }}>
            <img src={item.poster} alt="" width="64" height="64" draggable="false"/>
            <span className="festival-caption">{item.ko}<bdi lang={item.language.tag}>{item.native}</bdi></span>
            <time dateTime={item.date}>
              <span>{sameYear ? item.weekday ?? "일정" : item.date.slice(0, 4) + "년"}</span>
              {item.day === null ? "미정" : item.day + "일"}
            </time>
          </button>)}
        </div>
      </div>
    </dialog>}
  </>;
}

function Wheel({ current, choose }: Selection) {
  return <div className="festival-calendar">
    <div className="festival-wheel" data-rings={doubleRing ? 2 : 1}
      style={{ "--compact-scale": compactScale, "--wide-scale": wideScale } as CSSProperties}>
      <Dial current={current} />
      {current.day !== null && <div className="festival-needle" aria-hidden="true" style={{ transform: "rotate(" + current.degrees + "deg)" }} />}
      <div className="festival-sparks" key={"sparks-" + current.id} aria-hidden="true">
        {Array.from({ length: 28 }, (_, i) => {
          const [x, y] = polar(137.5 * i, 20 + (i % 5) * 2.4);
          return <i key={i} style={{ left: 50 + x + "%", top: 50 + y + "%", animationDelay: i % 7 * .21 + "s" }} />;
        })}
      </div>
      {current.poster && current.spin
        ? <FestivalModel key={current.id} name={current.ko} poster={current.poster} spin={current.spin} />
        : <span className="festival-monogram" lang={current.language.tag}>{current.native}</span>}
      <div className="festival-orbit" role="group" aria-label="월별 축제 선택">
        {stops.map(stop => <CalendarStop key={stop.marker.id} {...stop} current={current} choose={choose} />)}
      </div>
    </div>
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
      <p className="festival-date"><time dateTime={item.date}>{item.when}{item.weekday && " " + item.weekday}</time>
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
      {(item.religions.length > 0 || item.tradition) && <div><dt>종교·문화</dt><dd>
        {item.religions.map((religion, i) => <Fragment key={religion.id}>{i > 0 && " · "}
          {religion.href ? <Link to={religion.href}>{religion.ko}</Link> : religion.ko}</Fragment>)}
        {item.tradition && (item.religions.length
          ? <span className="festival-tradition">{item.tradition}</span> : item.tradition)}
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
        <p>원형 달력에는 1월부터 12월까지 시계 방향으로 축제를 배치했습니다. 날짜는 해당 연도의 공휴일이나 행사 일정 기준이며, 지도에는 대표 지역을 표시했습니다. 일정 미정 행사는 예년 개최 월에 배치했습니다. 선택 휴일은 직원이 지정된 목록에서 골라 쉬는 날입니다.</p>
        {festivals.filter(item => item !== current).map(item => <FestivalStory key={item.id} item={item} />)}
      </section>
    </noscript>
  </section>;
}
