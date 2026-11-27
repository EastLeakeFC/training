import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { createPortal } from "react-dom";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { ExternalLink, Menu, X } from "lucide-react";
import { defaultSearch, type BoardSearch } from "@/lib/catalog";
import { useSession } from "@/lib/session-store";
import {
  THEME_LABEL,
  THEME_PARAM,
  applyTheme,
  isThemeId,
  nextTheme,
  themeFromParam,
  type ThemeId,
} from "@/lib/theme";

/**
 * The header follows adamsuk/eastleakefc (src/components/SiteHeader.tsx and
 * the .site-header rules in src/site.css): name on the left; links, the team
 * crest that switches theme, and a menu button below 880px on the right.
 */

const CLUB_SITE = "https://eastleakefc.co.uk/";

function useTheme(): ThemeId {
  const [theme, setTheme] = useState<ThemeId>("bantams");
  useEffect(() => {
    const read = () => {
      const current = document.documentElement.dataset.theme;
      if (isThemeId(current)) setTheme(current);
    };
    read();
    const observer = new MutationObserver(read);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => observer.disconnect();
  }, []);
  return theme;
}

/**
 * The theme also lives in the address, as `?theme=bantams|robins`, so a
 * shared link opens in the same theme. When the address arrives without it, it
 * is put back with a replace; when it carries a different valid theme (Back to
 * an earlier one, say), the page follows the address. Same as the club site.
 */
function ThemeSwitch({ theme }: { theme: ThemeId }) {
  const navigate = useNavigate();
  const search = useRouterState({ select: (state) => state.location.search as Record<string, unknown> });
  const raw = search[THEME_PARAM];
  const upcoming = nextTheme(theme);

  useEffect(() => {
    const current = document.documentElement.dataset.theme;
    if (!isThemeId(current)) return;
    const linked = themeFromParam(raw);
    if (linked && linked !== current) {
      applyTheme(linked);
      if (raw === linked) return;
    }
    const wanted = linked ?? current;
    if (raw === wanted) return;
    void navigate({
      to: ".",
      search: (prev: Record<string, unknown>) => ({ ...prev, [THEME_PARAM]: wanted }),
      replace: true,
      resetScroll: false,
    } as never);
  }, [raw, navigate]);

  function switchTheme() {
    applyTheme(upcoming);
    void navigate({
      to: ".",
      search: (prev: Record<string, unknown>) => ({ ...prev, [THEME_PARAM]: upcoming }),
      replace: true,
      resetScroll: false,
    } as never);
  }

  return (
    <button type="button" className="theme-switch" onClick={switchTheme}>
      <span className="theme-crest" aria-hidden="true" />
      <span className="sr-only">
        {THEME_LABEL[theme]} theme. Switch to {THEME_LABEL[upcoming]}.
      </span>
    </button>
  );
}

function ClubSiteLink({ theme, className, onClick }: { theme: ThemeId; className: string; onClick?: () => void }) {
  return (
    <a
      className={className}
      href={`${CLUB_SITE}?${THEME_PARAM}=${theme}`}
      target="_blank"
      rel="noopener noreferrer"
      onClick={onClick}
    >
      Club site
      <ExternalLink className="external-mark" aria-hidden="true" />
      <span className="sr-only"> opens in a new tab</span>
    </a>
  );
}

/** Going back to the board keeps the shortlist the coach had picked. */
const keepShortlist = (prev: Partial<BoardSearch>): BoardSearch => ({ ...defaultSearch, ...prev });

function DrillsLink({ className, onClick }: { className: string; onClick?: () => void }) {
  return (
    <Link
      to="/"
      className={className}
      search={keepShortlist}
      activeOptions={{ exact: true, includeSearch: false }}
      onClick={onClick}
    >
      Drills
    </Link>
  );
}

/** Count badge appears once the session has something in it. */
function SessionLink({ className, onClick }: { className: string; onClick?: () => void }) {
  const count = useSession().items.length;
  return (
    <Link to="/session" className={className} activeProps={{ className: "active" }} onClick={onClick}>
      Session
      {count > 0 ? (
        <span className="session-count" aria-label={`, ${count} ${count === 1 ? "activity" : "activities"}`}>
          {count}
        </span>
      ) : null}
    </Link>
  );
}

export function SiteHeader() {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const closedAt = useRef(0);
  const onDrillPage = pathname.startsWith("/drills/");

  function closeMenu() {
    closedAt.current = performance.now();
    flushSync(() => setOpen(false));
  }

  function toggleMenu() {
    if (performance.now() - closedAt.current < 700) return;
    setOpen((value) => !value);
  }

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open]);

  // A drill page sits under Drills, so the link stays marked there too.
  const linkClass = onDrillPage ? "nav-link active" : "nav-link";

  return (
    <header className="site-header">
      <a className="skip" href="#content">
        Skip to content
      </a>
      <div className="wrap bar">
        <Link to="/" search={keepShortlist} className="brand" aria-label="East Leake FC training board, home">
          <span className="brand-name">
            East Leake FC <span className="brand-sub">Training</span>
          </span>
        </Link>
        <div className="bar-end">
          <nav className="desktop-nav" aria-label="Primary">
            <DrillsLink className={linkClass} />
            <SessionLink className="nav-link" />
            <ClubSiteLink theme={theme} className="nav-link" />
          </nav>
          <ThemeSwitch theme={theme} />
          <button
            type="button"
            className="menu-button"
            aria-expanded={open}
            aria-controls="site-menu"
            onClick={toggleMenu}
          >
            {open ? <X size={22} aria-hidden="true" /> : <Menu size={22} aria-hidden="true" />}
            <span className="sr-only">{open ? "Close menu" : "Open menu"}</span>
          </button>
        </div>
      </div>
      {open
        ? createPortal(
            <nav id="site-menu" className="mobile-nav" aria-label="Menu">
              <DrillsLink className={linkClass} onClick={closeMenu} />
              <SessionLink className="nav-link" onClick={closeMenu} />
              <ClubSiteLink theme={theme} className="nav-link" onClick={closeMenu} />
            </nav>,
            document.body,
          )
        : null}
    </header>
  );
}
