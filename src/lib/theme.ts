/** Team themes, shared with adamsuk/eastleakefc (src/content/themes.ts). */
export const THEMES = ["bantams", "robins"] as const;

export type ThemeId = (typeof THEMES)[number];

export const THEME_KEY = "eastleake-theme";

/** The query parameter that carries a theme in a shared link, e.g. `?theme=robins`. */
export const THEME_PARAM = "theme";

export const THEME_LABEL: Record<ThemeId, string> = {
  bantams: "Bantams",
  robins: "Robins",
};

/** Browser chrome colour. Matches the page ground of each theme. */
export const THEME_COLOR: Record<ThemeId, string> = {
  bantams: "#0d0d0d",
  robins: "#f5f5f5",
};

// Use the actual crests — SVG favicons are ignored or cached too aggressively by many browsers.
export const THEME_FAVICON: Record<ThemeId, string> = {
  bantams: "/images/bantams.webp",
  robins: "/images/robins.png",
};

export const THEME_TOUCH: Record<ThemeId, string> = {
  bantams: "/images/bantams.webp",
  robins: "/images/robins.png",
};

export function isThemeId(value: string | null | undefined): value is ThemeId {
  return value === "bantams" || value === "robins";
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

function faviconHref(theme: ThemeId) {
  return `${THEME_FAVICON[theme]}?t=${theme}`;
}

function setFavicon(theme: ThemeId) {
  let icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (!icon) {
    icon = document.createElement("link");
    icon.rel = "icon";
    document.head.appendChild(icon);
  }
  icon.type = theme === "bantams" ? "image/webp" : "image/png";
  icon.href = faviconHref(theme);

  const apple = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
  if (apple) apple.href = THEME_TOUCH[theme];
}

/**
 * Runs before paint so the page never flashes the wrong theme. A ?theme= value
 * wins and is remembered; otherwise the saved choice; otherwise Bantams.
 */
export const THEME_BOOT = `(function(){var t='bantams',c=${JSON.stringify(THEME_COLOR)},f=${JSON.stringify(THEME_FAVICON)},a=${JSON.stringify(THEME_TOUCH)};try{var q=(new URLSearchParams(location.search).get('theme')||'').trim().toLowerCase();var s=localStorage.getItem('${THEME_KEY}');if(q==='bantams'||q==='robins')t=q;else if(s==='bantams'||s==='robins')t=s;else if(s==='light')t='robins';localStorage.setItem('${THEME_KEY}',t)}catch(e){}document.documentElement.dataset.theme=t;var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute('content',c[t]);var i=document.querySelector('link[rel="icon"]');if(!i){i=document.createElement('link');i.rel='icon';document.head.appendChild(i)}i.type=t==='bantams'?'image/webp':'image/png';i.href=f[t]+'?t='+t;var p=document.querySelector('link[rel="apple-touch-icon"]');if(p)p.href=a[t]})();`;

export function applyTheme(theme: ThemeId) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_COLOR[theme]);
  setFavicon(theme);
  try {
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    /* Private mode: the theme still applies for this page. */
  }
}
