import { useEffect } from "react";
import {
  createRootRoute,
  HeadContent,
  Outlet,
  retainSearchParams,
  Scripts,
} from "@tanstack/react-router";
import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequestUrl } from "@tanstack/react-start/server";
import { SiteFooter } from "@/components/site-footer";
import { installErrorLog } from "@/lib/error-log";
import appCss from "../styles.css?url";
import { THEME_BOOT, themeFromParam, type ThemeId } from "@/lib/theme";

const APP_NAME = "East Leake FC Training";
const DESCRIPTION =
  "Pick the coaching elements you want to work on and shortlist East Leake FC drills that match.";

/**
 * Share cards (WhatsApp, iMessage, Facebook) need an absolute og:image, and the
 * board runs on production, branch previews and localhost. So the origin comes
 * from the request on the server and from the address bar in the browser.
 */
const siteOrigin = createIsomorphicFn()
  .server(() => getRequestUrl().origin)
  .client(() => window.location.origin);

export const Route = createRootRoute({
  // `?theme=` rides along on every in-app link, as on the club site.
  validateSearch: (search: Record<string, unknown>): { theme?: ThemeId } => {
    const theme = themeFromParam(search.theme);
    return theme ? { theme } : {};
  },
  search: {
    middlewares: [retainSearchParams(["theme"])],
  },
  loader: () => ({ origin: siteOrigin() }),
  head: ({ loaderData }) => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: APP_NAME },
      { name: "description", content: DESCRIPTION },
      { name: "theme-color", content: "#0d0d0d" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "apple-mobile-web-app-title", content: APP_NAME },
      { name: "mobile-web-app-capable", content: "yes" },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: APP_NAME },
      { property: "og:title", content: APP_NAME },
      { property: "og:description", content: DESCRIPTION },
      ...(loaderData?.origin
        ? [
            { property: "og:image", content: `${loaderData.origin}/og.jpg` },
            { property: "og:image:width", content: "1200" },
            { property: "og:image:height", content: "630" },
          ]
        : []),
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "icon", type: "image/png", href: "/favicon-bantams.png" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap",
      },
      { rel: "stylesheet", href: appCss },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "apple-touch-icon", href: "/icons/icon-192.png" },
    ],
  }),
  component: RootDocument,
});

function RootDocument() {
  useEffect(() => {
    installErrorLog();
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        /* Registration is best-effort. */
      });
    }
  }, []);
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
      </head>
      <body className="flex min-h-screen flex-col">
        <Outlet />
        <SiteFooter />
        <Scripts />
        {/* Cloudflare Web Analytics */}
        <script
          type="module"
          src="https://static.cloudflareinsights.com/beacon.min.js"
          data-cf-beacon='{"token": "c22ec78e9ed54671b2d776bf525faa2e"}'
        />
      </body>
    </html>
  );
}
