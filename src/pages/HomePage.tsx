import { Link } from "react-router";
import { contents, siteTitle } from "../site/sections";
import { usePageTitle } from "../site/title";
import { geoConicEqualArea, geoPath } from "d3-geo";
import type { GeoGeometryObjects } from "d3-geo";
import country from "../../data/processed/india-country.json";
import institutes from "../../data/content/institutes.json";
import indiaGate from "../assets/india-gate.webp";
import ksifLogo from "../assets/ksif-logo.png";
import autoRickshaw from "../assets/menu/auto-rickshaw.webp";
import speechBubbles from "../assets/menu/speech-bubbles.webp";
import microphone from "../assets/menu/microphone.webp";
import lessonPlan from "../assets/menu/lesson-plan.webp";
import books from "../assets/menu/books.webp";

const menuIcons = {
  map: autoRickshaw,
  learn: speechBubbles,
  study: microphone,
  lessons: lessonPlan,
  library: books,
};

const countryGeometryOnly = country.features[0].geometry as GeoGeometryObjects;
const projection = geoConicEqualArea().parallels([15, 32]).rotate([-82.5, 0])
  .fitExtent([[12, 9], [210, 218]], countryGeometryOnly);
const silhouette = geoPath(projection)(countryGeometryOnly) ?? "";

export function HomePage() {
  usePageTitle(`${siteTitle}!`);

  return (
    <article className="home">
      <div className="home-cover">
        <h1>세종학당 <span>인도 가보기</span> 프로젝트!</h1>
        <div className="home-art">
          <svg className="home-india" viewBox="0 0 225 230" aria-hidden="true">
            <path d={silhouette} fill="#fbe1a7" stroke="#ab733e" strokeWidth="1.3" strokeLinejoin="round"/>
            {institutes.map(point => {
              const at = projection([point.lon, point.lat]);
              return at && <circle key={point.id} cx={at[0]} cy={at[1]} r="3.4" fill="#aa4232" stroke="#fff6df" strokeWidth="1.3"/>;
            })}
          </svg>
          <img className="home-gate" src={indiaGate} width="576" height="576" alt="뉴델리의 인디아 게이트 미니어처" />
        </div>
      </div>
      <nav className="toc" aria-label="메뉴">
        {contents.map((item) => (
          <Link key={item.id} to={item.path}>
            <img src={menuIcons[item.id]} alt="" width="38" height="38" />
            <strong>{item.title}{item.id === "map" && <> <span lang="hi">भारत</span></>}</strong>
          </Link>
        ))}
      </nav>
      <footer className="home-credit">
      <a className="recruitment-link" href="https://www.ksif.or.kr/cop/bbs/selectBoardList.do?bbsId=BBSMSTR_000000000001&menuNo=30101710" target="_blank" rel="noreferrer" aria-label="세종학당재단 파견교원 채용">
        <img src={ksifLogo} alt="세종학당재단" />
        <span>파견교원 채용</span>
        <span aria-hidden="true">↗</span>
      </a>
      <small>© 2026 배기찬</small></footer>
    </article>
  );
}
