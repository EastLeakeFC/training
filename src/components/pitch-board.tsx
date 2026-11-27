import { type CSSProperties, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Circle,
  Minus,
  MousePointer2,
  RotateCcw,
  Scan,
  Square,
  Trash2,
  Triangle,
  Type,
} from "lucide-react";
import {
  BIB_COLORS,
  arrowDash,
  arrowPath,
  bibFill,
  coneFill,
  lineStroke,
  fillOpacity,
  clearPitchOverride,
  PITCH_CHANGE_EVENT,
  pitchKeyFromStorage,
  readPitchOverride,
  writePitchOverride,
  type BibColor,
  type Diagram,
  type DrillLayout,
  type PitchItem,
} from "@/lib/pitch";

type Tool = "select" | "player" | "ball" | "cone" | "goal" | "zone" | "arrow" | "text";

const TOOLS: { id: Tool; label: string }[] = [
  { id: "select", label: "Move" },
  { id: "player", label: "Player" },
  { id: "ball", label: "Ball" },
  { id: "cone", label: "Cone" },
  { id: "goal", label: "Goal" },
  { id: "zone", label: "Zone" },
  { id: "arrow", label: "Arrow" },
  { id: "text", label: "Text" },
];

const DARK_BIBS = new Set<string>(["green", "blue", "purple", "red"]);

function newId() {
  return `m${Math.random().toString(36).slice(2, 8)}`;
}

/** How far outside the pitch line items may go on the current board, in pitch percent. */
let boardMargin = 0;

function clamp(value: number) {
  return Math.min(100 + boardMargin, Math.max(-boardMargin, value));
}

/** Room around the pitch so markers on the touchline or in a corner draw in full. */
const EDGE = 4;

/**
 * Items are stored in pitch percent (0–100 on both axes). The board draws them in
 * a viewBox that is `100 * ratio` wide, so the pitch keeps the sheet's shape and
 * players stay round. Only x-like values scale.
 */
function toView(item: PitchItem, ratio: number): PitchItem {
  const k = ratio;
  switch (item.type) {
    case "player":
    case "ball":
    case "cone":
    case "marker":
      return { ...item, x: item.x * k };
    case "goal":
    case "zone":
    case "ring":
      return { ...item, x: item.x * k, w: item.w * k };
    case "line":
      return { ...item, x: item.x * k, x2: item.x2 * k };
    case "arrow":
      return {
        ...item,
        x: item.x * k,
        x2: item.x2 * k,
        ...(item.cx !== undefined ? { cx: item.cx * k } : {}),
        ...(item.via ? { via: item.via.map(([x, y]) => [x * k, y] as [number, number]) } : {}),
      };
    case "outline":
      return { ...item, points: item.points.map(([x, y]) => [x * k, y] as [number, number]) };
    case "minigoal":
    case "text":
      return { ...item, x: item.x * k };
    default:
      return item;
  }
}

/**
 * `readOnly` draws the pitch as the coach last left it (saved edits included)
 * with no edit controls, at a height that fits a printed page.
 */
export function PitchBoard({
  slug,
  layout,
  title,
  readOnly = false,
}: {
  slug: string;
  layout: Diagram;
  title?: string;
  readOnly?: boolean;
}) {
  const [items, setItems] = useState<PitchItem[]>(layout.items);
  const [editing, setEditing] = useState(false);
  const [tool, setTool] = useState<Tool>("select");
  const [color, setColor] = useState<BibColor>("red");
  const [selected, setSelected] = useState<string | null>(null);
  const [trace, setTrace] = useState(false);
  const [draft, setDraft] = useState<PitchItem | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ id: string; x: number; y: number; item: PitchItem } | null>(null);
  const latest = useRef(items);
  const arrowStart = useRef<{ x: number; y: number } | null>(null);
  latest.current = items;
  const viewRatio = useRef(1);
  /** Screen pixels per viewBox unit, so text can keep a readable minimum size on a phone. */
  const [unitPx, setUnitPx] = useState(4);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const width = svg.getBoundingClientRect().width;
      if (width > 0) setUnitPx(width / (viewRatio.current * (100 + (EDGE + boardMargin) * 2)));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(svg);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const saved = readPitchOverride(slug);
    setItems(saved ?? layout.items);
    setEditing(false);
    setSelected(null);
    setTool("select");
    setDraft(null);
    setTrace(false);
  }, [slug, layout.items]);

  // A shared session can save edits for this pitch while it's on screen (or
  // another tab can). Redraw from storage then, unless the coach is mid-edit.
  const editingRef = useRef(editing);
  editingRef.current = editing;
  useEffect(() => {
    const reload = (key: string | null) => {
      if (key !== slug || editingRef.current) return;
      setItems(readPitchOverride(slug) ?? layout.items);
    };
    const onChange = (event: Event) => reload((event as CustomEvent<string>).detail);
    const onStorage = (event: StorageEvent) => reload(pitchKeyFromStorage(event.key));
    window.addEventListener(PITCH_CHANGE_EVENT, onChange);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(PITCH_CHANGE_EVENT, onChange);
      window.removeEventListener("storage", onStorage);
    };
  }, [slug, layout.items]);

  function commit(next: PitchItem[]) {
    setItems(next);
    writePitchOverride(slug, next);
  }

  function localPoint(event: React.PointerEvent) {
    const svg = svgRef.current;
    if (!svg) return { x: 0, y: 0 };
    const matrix = svg.getScreenCTM();
    if (!matrix) return { x: 0, y: 0 };
    const point = svg.createSVGPoint();
    point.x = event.clientX;
    point.y = event.clientY;
    const local = point.matrixTransform(matrix.inverse());
    return { x: clamp(local.x / viewRatio.current), y: clamp(local.y) };
  }

  function onBackgroundDown(event: React.PointerEvent) {
    if (!editing) return;
    const point = localPoint(event);
    try {
      svgRef.current?.setPointerCapture(event.pointerId);
    } catch {
      /* The point is already known; capture is only for drags that leave the pitch. */
    }
    if (tool === "select") {
      setSelected(null);
      return;
    }
    if (tool === "player" || tool === "ball" || tool === "cone") {
      const item: PitchItem =
        tool === "player"
          ? { id: newId(), type: "player", x: point.x, y: point.y, color }
          : tool === "ball"
            ? { id: newId(), type: "ball", x: point.x, y: point.y }
            : { id: newId(), type: "cone", x: point.x, y: point.y };
      commit([...items, item]);
      setSelected(item.id);
      return;
    }
    if (tool === "text") {
      const text = window.prompt("Text to put on the pitch")?.trim();
      if (!text) return;
      const item: PitchItem = { id: newId(), type: "text", x: point.x, y: point.y, text, pill: true };
      commit([...items, item]);
      setSelected(item.id);
      setTool("select");
      return;
    }
    if (tool === "arrow") {
      if (!arrowStart.current) {
        arrowStart.current = point;
        setDraft({ id: "draft", type: "arrow", x: point.x, y: point.y, x2: point.x, y2: point.y });
      } else {
        const start = arrowStart.current;
        arrowStart.current = null;
        setDraft(null);
        const item: PitchItem = { id: newId(), type: "arrow", x: start.x, y: start.y, x2: point.x, y2: point.y };
        commit([...items, item]);
        setSelected(item.id);
      }
      return;
    }
    const item: PitchItem =
      tool === "goal"
        ? { id: "draft", type: "goal", x: point.x, y: point.y, w: 0, h: 0 }
        : { id: "draft", type: "zone", x: point.x, y: point.y, w: 0, h: 0 };
    setDraft(item);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* Drag still tracks while the pointer stays over the pitch. */
    }
  }

  function onBackgroundMove(event: React.PointerEvent) {
    if (!draft || (draft.type !== "goal" && draft.type !== "zone" && draft.type !== "arrow")) return;
    const point = localPoint(event);
    if (draft.type === "arrow") {
      setDraft({ ...draft, x2: point.x, y2: point.y });
      return;
    }
    setDraft({ ...draft, w: point.x - draft.x, h: point.y - draft.y });
  }

  function onBackgroundUp() {
    if (!draft || draft.type === "arrow") return;
    if (draft.type !== "goal" && draft.type !== "zone") return;
    const w = draft.w;
    const h = draft.h;
    const x = w < 0 ? draft.x + w : draft.x;
    const y = h < 0 ? draft.y + h : draft.y;
    const width = Math.abs(w);
    const height = Math.abs(h);
    setDraft(null);
    if (width < 3 || height < 3) return;
    const item: PitchItem = { ...draft, id: newId(), x, y, w: width, h: height };
    commit([...items, item]);
    setSelected(item.id);
    setTool("select");
  }

  function onItemDown(event: React.PointerEvent, item: PitchItem) {
    event.stopPropagation();
    if (!editing || tool !== "select") return;
    setSelected(item.id);
    const point = localPoint(event);
    drag.current = { id: item.id, x: point.x, y: point.y, item };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* Drag still tracks while the pointer stays over the pitch. */
    }
  }

  function onItemMove(event: React.PointerEvent) {
    const active = drag.current;
    if (!active) return;
    const point = localPoint(event);
    const dx = point.x - active.x;
    const dy = point.y - active.y;
    setItems((current) => {
      const next = current.map((item) => {
        if (item.id !== active.id) return item;
        const origin0 = active.item;
        if (item.type === "outline") {
          if (origin0.type !== "outline") return item;
          return { ...item, points: origin0.points.map(([x, y]) => [clamp(x + dx), clamp(y + dy)] as [number, number]) };
        }
        if (origin0.type === "outline") return item;
        if (item.type === "player" || item.type === "ball" || item.type === "cone" || item.type === "marker" || item.type === "text") {
          if (origin0.type !== item.type) return item;
          return { ...item, x: clamp(origin0.x + dx), y: clamp(origin0.y + dy) };
        }
        if (item.type === "goal" || item.type === "zone" || item.type === "ring" || item.type === "minigoal") {
          const origin = active.item;
          if (origin.type !== "goal" && origin.type !== "zone" && origin.type !== "ring" && origin.type !== "minigoal")
            return item;
          return { ...item, x: clamp(origin.x + dx), y: clamp(origin.y + dy) };
        }
        const origin = active.item;
        if (origin.type !== "line" && origin.type !== "arrow") return item;
        return {
          ...item,
          x: clamp(origin.x + dx),
          y: clamp(origin.y + dy),
          x2: clamp(origin.x2 + dx),
          y2: clamp(origin.y2 + dy),
          ...(origin.type === "arrow" && origin.cx !== undefined && origin.cy !== undefined
            ? { cx: clamp(origin.cx + dx), cy: clamp(origin.cy + dy) }
            : {}),
          ...(origin.type === "arrow" && origin.via
            ? { via: origin.via.map(([x, y]) => [clamp(x + dx), clamp(y + dy)] as [number, number]) }
            : {}),
        };
      });
      latest.current = next;
      return next;
    });
  }

  function onItemUp() {
    if (!drag.current) return;
    drag.current = null;
    writePitchOverride(slug, latest.current);
  }

  function removeSelected() {
    if (!selected) return;
    commit(items.filter((item) => item.id !== selected));
    setSelected(null);
  }

  function recolor(next: BibColor) {
    setColor(next);
    if (!selected) return;
    commit(
      items.map((item) => (item.id === selected && item.type === "player" ? { ...item, color: next } : item)),
    );
  }

  function retext(id: string, text: string) {
    commit(items.map((item) => (item.id === id && item.type === "text" ? { ...item, text } : item)));
  }

  function reset() {
    clearPitchOverride(slug);
    setItems(layout.items);
    setSelected(null);
  }

  const shown = draft ? [...items, draft] : items;
  const ratio = layout.shape === "diamond" ? 1 : layout.ratio || 1.45;
  viewRatio.current = ratio;
  const margin = layout.margin ?? 0;
  boardMargin = margin;
  const pad = EDGE + margin;
  const viewWidth = 100 * ratio;
  const empty = items.length === 0;
  const counts = countItems(items);
  const selectedText = editing ? items.find((item) => item.id === selected && item.type === "text") : undefined;

  return (
    <section className="min-w-0 rounded-card border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-sm font-bold tracking-widest text-muted uppercase">{title ?? "Pitch"}</h2>
          <p className="mt-1 text-sm text-muted">{counts || "Nothing mapped yet"}</p>
        </div>
        {readOnly ? null : (
        <button
          type="button"
          onClick={() => {
            setEditing((value) => !value);
            setTrace(false);
            setTool("select");
            setDraft(null);
            arrowStart.current = null;
          }}
          className={
            editing
              ? "min-h-11 rounded-full bg-ink px-4 text-sm font-semibold text-surface"
              : "min-h-11 rounded-full bg-accent px-4 text-sm font-semibold text-accent-ink"
          }
        >
          {editing ? "Done" : empty ? "Map this pitch" : "Edit pitch"}
        </button>
        )}
      </div>

      {editing ? (
        <p className="mt-2 text-sm text-pretty text-muted">
          Drag a marker to correct it. Add what the scan missed. Trace puts the original diagram underneath. Changes
          stay on this device.
        </p>
      ) : null}

      {/*
        On desktop a portrait pitch sized to the column width grows very tall
        (1,500px+ for Dribble or Pass), so cap its height to the viewport by
        limiting width to height × aspect. Mobile is untouched.
      */}
      <div
        className={
          readOnly
            ? "pitch-readonly relative mx-auto mt-3 w-full"
            : "relative mx-auto mt-3 w-full lg:max-w-[calc(max(100svh_-_15rem,26rem)*var(--board-ar))]"
        }
        style={
          {
            aspectRatio: `${viewWidth + pad * 2 * ratio} / ${100 + pad * 2}`,
            "--board-ar": (viewWidth + pad * 2 * ratio) / (100 + pad * 2),
          } as CSSProperties
        }
      >
        <svg
          ref={svgRef}
          viewBox={`${-pad * ratio} ${-pad} ${viewWidth + pad * 2 * ratio} ${100 + pad * 2}`}
          className="absolute inset-0 h-full w-full touch-none overflow-visible"
          onPointerDown={readOnly ? undefined : onBackgroundDown}
          onPointerMove={readOnly ? undefined : onBackgroundMove}
          onPointerUp={readOnly ? undefined : onBackgroundUp}
        >
          {trace && layout.trace ? (
            <image href={layout.trace} x="0" y="0" width={viewWidth} height="100" preserveAspectRatio="none" />
          ) : null}
          <PitchSurface
            shape={layout.shape}
            width={viewWidth}
            ghost={trace && Boolean(layout.trace)}
            patternId={`${slug}-grass`}
          />
          {shown.map((item) => (
            <PitchMark
              key={item.id}
              item={toView(item, ratio)}
              selected={item.id === selected && editing}
              ghost={trace && Boolean(layout.trace)}
              netId={`${slug}-grass-net`}
              unitPx={unitPx}
              viewWidth={viewWidth}
              markerId={`${slug}-${item.id}`}
              onPointerDown={readOnly ? undefined : (event) => onItemDown(event, item)}
              onPointerMove={readOnly ? undefined : onItemMove}
              onPointerUp={readOnly ? undefined : onItemUp}
            />
          ))}
        </svg>
      </div>

      {editing ? (
        <div className="mt-3 space-y-3">
          <div className="max-w-full overflow-x-auto">
            <div className="flex w-max gap-2">
            {TOOLS.map((entry) => (
              <button
                key={entry.id}
                type="button"
                aria-pressed={tool === entry.id}
                onClick={() => {
                  setTool(entry.id);
                  arrowStart.current = null;
                  setDraft(null);
                }}
                className={
                  tool === entry.id
                    ? "inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-ink px-3 text-sm font-semibold text-surface"
                    : "inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full border border-line px-3 text-sm font-medium text-ink"
                }
              >
                <ToolIcon tool={entry.id} />
                {entry.label}
              </button>
            ))}
            </div>
          </div>
          {selectedText && selectedText.type === "text" ? (
            <label className="flex flex-wrap items-center gap-2 text-sm text-muted">
              Text
              <input
                type="text"
                value={selectedText.text}
                onChange={(event) => retext(selectedText.id, event.target.value)}
                className="min-h-11 min-w-0 flex-1 rounded-full border border-line bg-surface px-4 text-ink"
              />
            </label>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            {BIB_COLORS.map((bib) => (
              <button
                key={bib}
                type="button"
                aria-label={bib}
                onClick={() => recolor(bib)}
                className="size-11 rounded-full border-2"
                style={{
                  background: bibFill(bib),
                  borderColor: color === bib ? "var(--color-ink)" : "var(--color-line)",
                }}
              />
            ))}
            <button
              type="button"
              onClick={() => setTrace((value) => !value)}
              disabled={!layout.trace}
              className={
                trace
                  ? "inline-flex min-h-11 items-center gap-2 rounded-full bg-accent px-3 text-sm font-semibold text-accent-ink"
                  : "inline-flex min-h-11 items-center gap-2 rounded-full border border-line px-3 text-sm font-medium text-ink disabled:opacity-40"
              }
            >
              <Scan className="size-4" aria-hidden="true" />
              Trace
            </button>
            <button
              type="button"
              onClick={removeSelected}
              disabled={!selected}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line px-3 text-sm font-medium text-ink disabled:opacity-40"
            >
              <Trash2 className="size-4" aria-hidden="true" />
              Delete
            </button>
            <button
              type="button"
              onClick={reset}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line px-3 text-sm font-medium text-ink"
            >
              <RotateCcw className="size-4" aria-hidden="true" />
              Reset
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function ToolIcon({ tool }: { tool: Tool }) {
  const className = "size-4";
  if (tool === "select") return <MousePointer2 className={className} aria-hidden="true" />;
  if (tool === "player") return <Circle className={className} aria-hidden="true" />;
  if (tool === "ball") return <Circle className={`${className} fill-current`} aria-hidden="true" />;
  if (tool === "cone") return <Triangle className={className} aria-hidden="true" />;
  if (tool === "goal" || tool === "zone") return <Square className={className} aria-hidden="true" />;
  if (tool === "arrow") return <ArrowRight className={className} aria-hidden="true" />;
  if (tool === "text") return <Type className={className} aria-hidden="true" />;
  return <Minus className={className} aria-hidden="true" />;
}

function countItems(items: PitchItem[]) {
  const labels: [PitchItem["type"], string, string][] = [
    ["player", "player", "players"],
    ["ball", "ball", "balls"],
    ["cone", "cone", "cones"],
    ["marker", "marker", "markers"],
    ["goal", "goal", "goals"],
    ["zone", "zone", "zones"],
    ["arrow", "arrow", "arrows"],
    ["line", "line", "lines"],
  ];
  return labels
    .map(([type, one, many]) => {
      const count = items.filter((item) => item.type === type).length;
      if (!count) return "";
      return `${count} ${count === 1 ? one : many}`;
    })
    .filter(Boolean)
    .join(" · ");
}

function PitchSurface({
  shape,
  width,
  ghost,
  patternId,
}: {
  shape: DrillLayout["shape"];
  width: number;
  ghost: boolean;
  patternId: string;
}) {
  const fill = ghost ? "transparent" : `url(#${patternId})`;
  const edge = (
    <defs>
      <pattern id={patternId} width="7" height="100" patternUnits="userSpaceOnUse">
        <rect width="7" height="100" fill="var(--color-pitch)" />
        <rect width="3.5" height="100" fill="var(--color-pitch-stripe)" />
      </pattern>
      <pattern id={`${patternId}-net`} width="1.8" height="1.8" patternUnits="userSpaceOnUse">
        <path d="M0 1.8 L1.8 0 M0 0 L1.8 1.8" stroke="var(--color-pitch-line)" strokeWidth="0.12" />
      </pattern>
    </defs>
  );
  if (shape === "diamond") {
    return (
      <g>
        {edge}
        <polygon
          points={`${width / 2},1.5 ${width - 1.5},50 ${width / 2},98.5 1.5,50`}
          fill={fill}
          stroke="var(--color-pitch-line)"
          strokeWidth="0.8"
        />
      </g>
    );
  }
  return (
    <g>
      {edge}
      <rect
        x="0.6"
        y="0.6"
        width={width - 1.2}
        height="98.8"
        rx="1.2"
        fill={fill}
        stroke="var(--color-pitch-line)"
        strokeWidth="0.8"
      />
    </g>
  );
}

function PitchMark({
  item,
  selected,
  ghost,
  netId,
  markerId,
  unitPx,
  viewWidth,
  onPointerDown,
  onPointerMove,
  onPointerUp,
}: {
  item: PitchItem;
  selected: boolean;
  ghost: boolean;
  netId: string;
  markerId: string;
  unitPx: number;
  viewWidth: number;
  onPointerDown?: (event: React.PointerEvent) => void;
  onPointerMove?: (event: React.PointerEvent) => void;
  onPointerUp?: (event: React.PointerEvent) => void;
}) {
  const ring = selected ? "var(--color-accent)" : "var(--color-pitch-line)";
  const handlers = { onPointerDown, onPointerMove, onPointerUp };
  if (item.type === "player") {
    return (
      <g {...handlers}>
        <circle cx={item.x} cy={item.y} r="4.4" fill="transparent" />
        {ghost ? null : (
          <ellipse cx={item.x} cy={item.y + 2.5} rx="2.1" ry="0.65" fill="var(--color-pitch-deep)" opacity="0.45" />
        )}
        <circle cx={item.x} cy={item.y} r="3.05" fill={bibFill(item.color)} stroke={ring} strokeWidth={selected ? 0.7 : 0.4} />
        {item.label ? (
          <text x={item.x} y={item.y + 0.9} textAnchor="middle" fontSize="2.2" fontWeight="700" fill={DARK_BIBS.has(item.color) ? "var(--color-bib-white)" : "var(--color-bib-black)"}>
            {item.label}
          </text>
        ) : null}
      </g>
    );
  }
  if (item.type === "text") {
    return <PitchText item={item} selected={selected} unitPx={unitPx} viewWidth={viewWidth} handlers={handlers} />;
  }
  if (item.type === "ball") {
    return (
      <g {...handlers}>
        <circle cx={item.x} cy={item.y} r="3" fill="transparent" />
        <circle cx={item.x} cy={item.y} r="1.35" fill="var(--color-bib-white)" stroke="var(--color-ink)" strokeWidth="0.25" />
        <circle cx={item.x} cy={item.y} r="0.38" fill="var(--color-ink)" />
      </g>
    );
  }
  if (item.type === "marker") {
    const fill = coneFill(item.color ?? "white");
    const stroke = selected ? ring : "var(--color-pitch-deep)";
    return item.shape === "square" ? (
      <g {...handlers}>
        <circle cx={item.x} cy={item.y} r="2.4" fill="transparent" />
        <rect x={item.x - 1} y={item.y - 0.8} width="2" height="1.6" fill={fill} stroke={stroke} strokeWidth="0.25" />
      </g>
    ) : (
      <g {...handlers}>
        <circle cx={item.x} cy={item.y} r="2.4" fill="transparent" />
        <circle cx={item.x} cy={item.y} r="0.95" fill={fill} stroke={stroke} strokeWidth="0.25" />
      </g>
    );
  }
  if (item.type === "cone") {
    return (
      <polygon
        {...handlers}
        points={`${item.x},${item.y - 2.5} ${item.x - 1.8},${item.y + 1.7} ${item.x + 1.8},${item.y + 1.7}`}
        fill={coneFill(item.color)}
        stroke={selected ? ring : "var(--color-pitch-deep)"}
        strokeWidth="0.3"
      />
    );
  }
  if (item.type === "goal") {
    return (
      <g {...handlers}>
        <rect
          x={item.x}
          y={item.y}
          width={item.w}
          height={item.h}
          fill={`url(#${netId})`}
          stroke="var(--color-pitch-line)"
          strokeWidth="0.7"
        />
        {selected ? (
          <rect x={item.x} y={item.y} width={item.w} height={item.h} fill="none" stroke="var(--color-accent)" strokeWidth="0.8" />
        ) : null}
      </g>
    );
  }
  if (item.type === "minigoal") {
    return (
      <g {...handlers} transform={`rotate(${item.angle} ${item.x} ${item.y})`}>
        <rect
          x={item.x - item.w / 2}
          y={item.y - item.h / 2}
          width={item.w}
          height={item.h}
          fill={`url(#${netId})`}
          stroke={selected ? "var(--color-accent)" : "var(--color-pitch-line)"}
          strokeWidth="0.6"
        />
      </g>
    );
  }
  if (item.type === "outline") {
    const points = item.points.map(([x, y]) => `${x},${y}`).join(" ");
    const stroke = selected ? "var(--color-accent)" : lineStroke(item.tone, "light");
    return (
      <g {...handlers}>
        <polygon points={points} fill="transparent" stroke="transparent" strokeWidth="2.5" />
        <polygon
          points={points}
          fill={item.fill ? (item.tone && item.tone !== "dark" ? lineStroke(item.tone, "light") : "var(--color-pitch-line)") : "none"}
          fillOpacity={item.fill ? fillOpacity(item.tone, "outline") : undefined}
          stroke={stroke}
          strokeWidth="0.5"
          strokeDasharray={item.dashed ? "1.4 0.9" : undefined}
        />
      </g>
    );
  }
  if (item.type === "ring") {
    return (
      <ellipse
        {...handlers}
        cx={item.x + item.w / 2}
        cy={item.y + item.h / 2}
        rx={item.w / 2}
        ry={item.h / 2}
        fill={item.fill ? lineStroke(item.tone, "light") : "none"}
        fillOpacity={item.fill ? fillOpacity(item.tone, "ring") : undefined}
        stroke={selected ? "var(--color-accent)" : item.tone ? lineStroke(item.tone, "light") : "var(--color-pitch-line)"}
        strokeWidth="0.45"
        strokeDasharray={item.dashed ? "1.4 0.9" : undefined}
      />
    );
  }
  if (item.type === "zone") {
    return (
      <rect
        {...handlers}
        x={item.x}
        y={item.y}
        width={item.w}
        height={item.h}
        fill="var(--color-pitch-line)"
        fillOpacity="0.08"
        stroke={selected ? "var(--color-accent)" : "var(--color-pitch-line)"}
        strokeWidth="0.55"
        strokeDasharray="1.6 1.1"
      />
    );
  }
  const stroke = selected
    ? "var(--color-accent)"
    : lineStroke(item.tone, item.type === "arrow" ? "blue" : "light");
  const isArrow = item.type === "arrow";
  const kind = isArrow ? item.kind : undefined;
  const d = isArrow ? arrowPath(item.x, item.y, item.x2, item.y2, kind, item.cx, item.cy, item.via) : `M${item.x},${item.y} L${item.x2},${item.y2}`;
  return (
    <g {...handlers}>
      <line x1={item.x} y1={item.y} x2={item.x2} y2={item.y2} stroke="transparent" strokeWidth="3" />
      <path
        d={d}
        fill="none"
        stroke={stroke}
        strokeWidth={isArrow ? "0.6" : "0.45"}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeDasharray={isArrow ? arrowDash(kind) : item.type === "line" && item.dashed === false ? undefined : "1.4 0.9"}
        markerEnd={isArrow ? `url(#${markerId})` : undefined}
      />
      {isArrow ? (
        <defs>
          <marker
            id={markerId}
            viewBox="0 0 6 6"
            markerWidth="4.2"
            markerHeight="4.2"
            refX="5"
            refY="3"
            orient="auto"
            markerUnits="strokeWidth"
          >
            <path d="M0,0.4 L6,3 L0,5.6 Z" fill={stroke} />
          </marker>
        </defs>
      ) : null}
    </g>
  );
}

/** Smallest on-screen letter height, in CSS pixels, so labels stay readable on a phone. */
const MIN_TEXT_PX = 11;

function PitchText({
  item,
  selected,
  unitPx,
  viewWidth,
  handlers,
}: {
  item: Extract<PitchItem, { type: "text" }>;
  selected: boolean;
  unitPx: number;
  viewWidth: number;
  handlers: Pick<React.SVGProps<SVGGElement>, "onPointerDown" | "onPointerMove" | "onPointerUp">;
}) {
  const size = Math.max(item.size ?? 3, MIN_TEXT_PX / Math.max(unitPx, 0.1));
  const lines = item.text.split("\n");
  const longest = Math.max(...lines.map((line) => line.length), 1);
  // Rough text box; letters average about 0.56 of their height wide.
  const boxW = longest * size * 0.56 + size * (item.pill ? 0.9 : 0.2);
  const boxH = lines.length * size * 1.15 + size * (item.pill ? 0.35 : 0);
  const angle = item.angle ?? 0;
  const rad = (angle * Math.PI) / 180;
  const halfW = (Math.abs(Math.cos(rad)) * boxW + Math.abs(Math.sin(rad)) * boxH) / 2;
  const halfH = (Math.abs(Math.sin(rad)) * boxW + Math.abs(Math.cos(rad)) * boxH) / 2;
  // Keep the whole label on the board (the pitch plus any off-pitch margin).
  const mx = boardMargin * (viewWidth / 100);
  const x = Math.min(viewWidth + mx - halfW, Math.max(halfW - mx, item.x));
  const y = Math.min(100 + boardMargin - halfH, Math.max(halfH - boardMargin, item.y));
  const fill = item.tone ? lineStroke(item.tone, "light") : "var(--color-pitch-line)";
  const top = y - ((lines.length - 1) * size * 1.15) / 2;
  return (
    <g {...handlers} transform={angle ? `rotate(${angle} ${x} ${y})` : undefined} style={{ cursor: "default" }}>
      <rect
        x={x - boxW / 2}
        y={y - boxH / 2}
        width={boxW}
        height={boxH}
        rx={item.pill ? boxH / 2 : 0}
        fill={item.pill ? "var(--color-pitch-deep)" : "transparent"}
        fillOpacity={item.pill ? 0.72 : 0}
        stroke={selected ? "var(--color-accent)" : "none"}
        strokeWidth="0.5"
      />
      <text
        x={x}
        y={top}
        textAnchor="middle"
        dominantBaseline="central"
        fontSize={size}
        fontWeight="700"
        fill={fill}
        paintOrder="stroke"
        stroke={item.pill ? "none" : "var(--color-pitch-deep)"}
        strokeWidth={item.pill ? undefined : size * 0.18}
        strokeLinejoin="round"
        style={{ userSelect: "none" }}
      >
        {lines.map((line, index) => (
          <tspan key={index} x={x} dy={index === 0 ? 0 : size * 1.15}>
            {line}
          </tspan>
        ))}
      </text>
    </g>
  );
}
