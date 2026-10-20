/** Team themes, shared with adamsuk/eastleakefc (src/content/themes.ts). */
export const THEMES = ["bantams", "ladies", "robins"] as const;

export type ThemeId = (typeof THEMES)[number];

export const THEME_KEY = "eastleake-theme";

/** The query parameter that carries a theme in a shared link, e.g. `?theme=ladies`. */
export const THEME_PARAM = "theme";

export const THEME_LABEL: Record<ThemeId, string> = {
  bantams: "Bantams",
  ladies: "Ladies",
  robins: "Robins",
};

/** Browser chrome colour. Matches the page ground of each theme. */
export const THEME_COLOR: Record<ThemeId, string> = {
  bantams: "#0d0d0d",
  ladies: "#1c1016",
  robins: "#f5f5f5",
};

/** Each team's crest, copied from adamsuk/eastleakefc (public/images). It is the theme switch. */
export const THEME_CREST: Record<ThemeId, string> = {
  bantams: "/images/bantams.webp",
  ladies: "/images/ladies.png",
  robins: "/images/robins.png",
};

export function isThemeId(value: string | null | undefined): value is ThemeId {
  return value === "bantams" || value === "ladies" || value === "robins";
}

export function nextTheme(theme: ThemeId): ThemeId {
  return THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length];
}

/**
 * The theme named by `?theme=`, or null when there is none or it is not one of
 * ours. Case and surrounding spaces are forgiven, as on the club site.
 */
export function themeFromParam(value: unknown): ThemeId | null {
  const theme = typeof value === "string" ? value.trim().toLowerCase() : "";
  return isThemeId(theme) ? theme : null;
}

/**
 * Runs before paint so the page never flashes the wrong theme. A ?theme= value
 * wins and is remembered; otherwise the saved choice; otherwise Bantams.
 */
export const THEME_BOOT = `(function(){var t='bantams',c=${JSON.stringify(THEME_COLOR)};try{var q=(new URLSearchParams(location.search).get('theme')||'').trim().toLowerCase();var s=localStorage.getItem('${THEME_KEY}');if(q==='bantams'||q==='ladies'||q==='robins')t=q;else if(s==='bantams'||s==='ladies'||s==='robins')t=s;else if(s==='light')t='robins';localStorage.setItem('${THEME_KEY}',t)}catch(e){}document.documentElement.dataset.theme=t;var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute('content',c[t])})();`;

export function applyTheme(theme: ThemeId) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_COLOR[theme]);
  try {
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* Private mode: the theme still applies for this page. */
  }
}
