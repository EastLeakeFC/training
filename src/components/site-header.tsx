import { Link } from "@tanstack/react-router";

export function SiteHeader() {
  return (
    <header className="bg-header text-surface">
      <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
        <Link
          to="/"
          search={(prev) => ({
            e: prev.e ?? "",
            phase: prev.phase ?? "all",
            match: prev.match ?? "all",
            q: prev.q ?? "",
          })}
          className="flex items-center gap-3 rounded-md"
        >
          <img
            src="/crest.webp"
            alt=""
            width={48}
            height={56}
            className="h-12 w-auto"
          />
          <span>
            <span className="block font-display text-base font-bold leading-tight">East Leake FC</span>
            <span className="block text-sm text-on-dark">Training board</span>
          </span>
        </Link>
      </div>
    </header>
  );
}
