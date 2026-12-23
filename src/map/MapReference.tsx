import cities from "../../data/content/cities.json";
import rivers from "../../data/content/rivers.json";
import landforms from "../../data/content/landforms.json";
import census from "../../data/content/mother-tongues.json";
import neighbors from "../../data/content/neighbors.json";
import states from "../../data/content/states.json" with { type: "json" };
import { details, instituteList } from "./indiaModel";
import { DetailCard, seasonMarks } from "./details";
import { ReligionReference } from "../pages/ReligionReference";
import { quizGuide } from "./quiz";

/** Always in the HTML, including when the map's selected panel changes. */
export function MapReference() {
  return <details className="map-reference" id="map-reference">
    <summary>지도 정보 전체 보기</summary>
    <section>
      <h2>지도 퀴즈</h2>
      {quizGuide.map(line => <p key={line}>{line}</p>)}
    </section>
    <section aria-labelledby="institute-reference-title">
      <h2 id="institute-reference-title">세종학당 {instituteList.length}곳</h2>
      {instituteList.map(institute => <details key={institute.id} id={`institute-${institute.id}`}>
        <summary>
          {institute.names.ko} · {institute.city.ko}
          {institute.notice && ` · ${institute.notice.symbol} ${institute.notice.label}`}
        </summary>
        <DetailCard detail={details.get(institute.id)!} />
        {institute.locationNote ? <p>{institute.locationNote}</p> : null}
        {institute.sources.length > 0 && <ul className="institute-sources">
          {institute.sources.map(source => <li key={source.url}>
            <a href={source.url}>{source.title}</a>
            <span>{source.accessed}</span>
          </li>)}
        </ul>}
      </details>)}
    </section>
    <section aria-labelledby="state-reference-title">
      <h2 id="state-reference-title">주·연방직할지</h2>
      <p>주요도시는 규모·경제·여행에서 널리 알려진 도시를 고른 것이며, 공식 지정이나 인구 순위가 아닙니다. 주도 칸에 적은 도시는 주요도시에 다시 적지 않습니다.</p>
      {states.map(state => <article key={state.id} id={`state-${state.id}`}>
        <DetailCard detail={details.get(state.id)!} />
        {Object.entries(seasonMarks).filter(([mark]) => state.capital.includes(mark)).map(([mark, meaning]) => <p key={mark}>{mark} {meaning}</p>)}
        {state.emblem && <p>{state.emblem.caption} · {state.emblem.credit} · {state.emblem.license} · <a href={state.emblem.source}>문장 출처</a></p>}
        <ul>{state.sources.map(source => <li key={source.url}><a href={source.url}>{source.title}</a> · {source.accessed}</li>)}</ul>
      </article>)}
    </section>
    {([
      ["cities", "도시", cities],
      ["rivers", "강", rivers],
      ["landforms", "지형", landforms],
    ] as const).map(([key, title, entries]) => <section key={key}>
      <h2>{title} {entries.length}곳</h2>
      {entries.map(entry => <article key={entry.id} id={`${key}-${encodeURIComponent(entry.id)}`}>
        <h3>{entry.names.ko}</h3>
        <p>{details.get(entry.id)!.subtitle}</p>
        <p>{entry.summary}</p>
      </article>)}
    </section>)}
    <section id="neighbor-reference">
      <h2>지도에 표시한 주변 나라</h2>
      <p>{neighbors.map(neighbor => neighbor.shortLabel).join(" · ")}</p>
    </section>
    <section aria-labelledby="mother-tongue-reference-title">
      <h2 id="mother-tongue-reference-title">지역별 모어 분포 · {census.year}년</h2>
      <p>각 조사 지역에서 데이터에 수록된 모어 항목과 비율입니다. 학당 수강생이나 현재 주민의 언어 비율을 뜻하지 않습니다. 아래 수치는 데이터의 소수 자릿수를 유지했습니다.</p>
      <p><a href="https://censusindia.gov.in/census.website/data/census-tables">인도 인구조사 원자료</a></p>
      {census.profiles.map((profile, index) => <details key={profile.area + index} id={`mother-tongues-${index}`}>
        <summary>{profile.area} · {census.year}년</summary>
        <dl>{profile.languages.map(language => <div key={language.name}>
          <dt>{language.name}</dt><dd>{language.sharePct}%</dd>
        </div>)}</dl>
      </details>)}
    </section>
    <ReligionReference />
  </details>;
}
