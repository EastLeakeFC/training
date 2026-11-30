import { useEffect, useState } from "react";
import { Copy, Mail, MessageCircle, Printer, Share2 } from "lucide-react";
import {
  encodeSession,
  formatDuration,
  shareText,
  totalMinutes,
  type Session,
} from "@/lib/session";
import { PITCH_CHANGE_EVENT, collectPitchEdits, pitchKeyFromStorage } from "@/lib/pitch";
import { fitBudget } from "@/lib/pitch-share";
import { lookupDrill } from "@/lib/session-store";

/** Room for pitch edits in the link; WhatsApp and email both cope well below this. */
const PITCH_EDITS_LIMIT = 6000;

/** The session link, carrying this device's edits to the session's pitches (`p`). */
function shareUrl(session: Session, name?: string) {
  const theme = document.documentElement.dataset.theme;
  const edits = fitBudget(
    collectPitchEdits(session.items.map((item) => item.slug)),
    PITCH_EDITS_LIMIT,
  );
  const query =
    encodeSession(session, name) +
    (edits.encoded ? `&p=${edits.encoded}` : "") +
    (theme ? `&theme=${theme}` : "");
  return { url: `${window.location.origin}/session?${query}`, dropped: edits.dropped };
}

/** Share (phones only), WhatsApp, Email, Copy and Print. The message is the plan plus a link to it. */
export function ShareButtons({ session, name }: { session: Session; name?: string }) {
  const [canShare, setCanShare] = useState(false);
  const [copied, setCopied] = useState(false);
  const [text, setText] = useState("");
  const [editsDropped, setEditsDropped] = useState(false);
  const [pitchVersion, setPitchVersion] = useState(0);

  useEffect(() => {
    setCanShare(typeof navigator.share === "function");
  }, []);

  // Rebuild the message when the session or any saved pitch changes.
  useEffect(() => {
    const bump = () => setPitchVersion((n) => n + 1);
    const onStorage = (event: StorageEvent) => {
      if (pitchKeyFromStorage(event.key)) bump();
    };
    window.addEventListener(PITCH_CHANGE_EVENT, bump);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(PITCH_CHANGE_EVENT, bump);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  useEffect(() => {
    const { url, dropped } = shareUrl(session, name);
    setText(shareText(session, lookupDrill, url, name));
    setEditsDropped(dropped);
  }, [session, name, pitchVersion]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const subject = `${name || "Training session"} (${formatDuration(totalMinutes(session))})`;
  const button =
    "inline-flex min-h-10 items-center gap-1.5 rounded-full border border-line bg-bg px-3.5 text-sm font-semibold text-ink motion-safe:transition-colors hover:border-accent";

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      window.prompt("Copy the session", text);
    }
  }

  return (
    <section aria-label="Send the session" className="mt-4 print:hidden">
      <div className="flex flex-wrap items-center gap-2">
        {canShare ? (
          <button
            type="button"
            onClick={() => void navigator.share({ title: subject, text }).catch(() => {})}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-accent px-3.5 text-sm font-semibold text-accent-ink"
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
      {editsDropped ? (
        <p className="mt-2 text-sm text-muted">
          Some pitch edits were too big to include in the link.
        </p>
      ) : null}
    </section>
  );
}
