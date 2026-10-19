import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { THEME_LABEL, applyTheme, isThemeId, nextTheme, type ThemeId } from "@/lib/theme";

function ThemeSwitch() {
  const [theme, setTheme] = useState<ThemeId>("bantams");

  useEffect(() => {
    const current = document.documentElement.dataset.theme;
    if (isThemeId(current)) setTheme(current);
  }, []);

  const next = nextTheme(theme);
  return (
    <button
      type="button"
      onClick={() => {
        applyTheme(next);
        setTheme(next);
      }}
      aria-label={`Theme: ${THEME_LABEL[theme]}. Switch to ${THEME_LABEL[next]}`}
      className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-[15px] font-semibold text-muted hover:text-ink"
    >
      <span aria-hidden="true" className="h-3 w-3 rounded-full bg-accent" />
      {THEME_LABEL[theme]}
    </button>
  );
}

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 h-16 border-b border-line bg-header backdrop-blur-[16px]">
      <div className="mx-auto flex h-full w-[min(1080px,calc(100%-40px))] items-center gap-3">
        <Link
          to="/"
          search={(prev) => ({
            e: prev.e ?? "",
            phase: prev.phase ?? "all",
            match: prev.match ?? "all",
            q: prev.q ?? "",
          })}
          className="flex min-w-0 items-center gap-[10px] text-ink no-underline"
        >
          <img src="/crest.webp" alt="" width={48} height={56} className="h-10 w-auto" />
          <span className="min-w-0">
            <span className="block truncate font-display text-base font-extrabold leading-tight tracking-[-0.03em]">
              East Leake FC
            </span>
            <span className="block text-sm text-muted">Training board</span>
          </span>
        </Link>
        <div className="ml-auto flex flex-none items-center">
          <ThemeSwitch />
        </div>
      </div>
    </header>
  );
}
