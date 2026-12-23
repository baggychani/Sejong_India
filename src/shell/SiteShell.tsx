import type { ReactNode } from "react";
import { NavLink, Link, useLocation } from "react-router";
import { contents, siteTitle } from "../site/sections";
import indiaGateIcon from "../assets/india-gate-icon.png";

export function SiteShell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const isHome = pathname === "/";
  return (
    <div className="site">
      {!isHome && <header className="site-header">
        <Link to="/" className="brand">
          <img src={indiaGateIcon} alt="" width="34" height="34" />{siteTitle}
        </Link>
        <nav aria-label="메뉴">
          {contents.map((item) => (
            <NavLink key={item.id} to={item.path}>
              {item.title}
            </NavLink>
          ))}
        </nav>
      </header>}
      <main className="site-main">{children}</main>
    </div>
  );
}
