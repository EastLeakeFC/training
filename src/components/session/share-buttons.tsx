import { useEffect, useState } from "react";
import { Copy, Mail, MessageCircle, Printer, Share2 } from "lucide-react";
import {
  encodeSession,
  formatDuration,
  shareText,
  totalMinutes,
  type Session,
} from "@/lib/session";
import { lookupDrill } from "@/lib/session-store";

function shareUrl(session: Session) {
  const theme = document.documentElement.dataset.theme;
  const query = encodeSession(session) + (theme ? `&theme=${theme}` : "");
  return `${window.location.origin}/session?${query}`;
}

/** Share (phones only), WhatsApp, Email, Copy and Print. The message is the plan plus a link to it. */
export function ShareButtons({ session }: { session: Session }) {
  const [canShare, setCanShare] = useState(false);
  const [copied, setCopied] = useState(false);
  const [text, setText] = useState("");

  useEffect(() => {
    setCanShare(typeof navigator.share === "function");
  }, []);

  useEffect(() => {
    setText(shareText(session, lookupDrill, shareUrl(session)));
  }, [session]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const subject = `Training session (${formatDuration(totalMinutes(session))})`;
  const button =
    "inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-bg px-4 text-sm font-semibold text-ink motion-safe:transition-colors hover:border-accent";

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      window.prompt("Copy the session", text);
    }
  }

  return (
    <section aria-label="Send the session" className="mt-6 print:hidden">
      <div className="flex flex-wrap gap-2">
        {canShare ? (
          <button
            type="button"
            onClick={() => void navigator.share({ title: subject, text }).catch(() => {})}
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-accent px-4 text-sm font-semibold text-accent-ink"
          >
            <Share2 className="size-4" aria-hidden="true" />
            Share…
          </button>
        ) : null}
        <a
          href={`https://wa.me/?text=${encodeURIComponent(text)}`}
          target="_blank"
          rel="noreferrer"
          className={button}
        >
          <MessageCircle className="size-4" aria-hidden="true" />
          WhatsApp
        </a>
        <a
          href={`mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`}
          className={button}
        >
          <Mail className="size-4" aria-hidden="true" />
          Email
        </a>
        <button type="button" onClick={() => void copy()} className={button}>
          <Copy className="size-4" aria-hidden="true" />
          <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
        </button>
        <button type="button" onClick={() => window.print()} className={button}>
          <Printer className="size-4" aria-hidden="true" />
          Print
        </button>
      </div>
    </section>
  );
}
