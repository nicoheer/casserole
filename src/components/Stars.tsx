import { type KeyboardEvent, type PointerEvent, useId, useRef, useState } from "react";
import { starsText } from "../lib/format.ts";

const STAR = "M12 2.300l2.950 6.250 6.850.850-5.050 4.700 1.300 6.800L12 17.550 5.950 20.900l1.300-6.800L2.200 9.400l6.850-.850z";

function Row({ value }: { value: number }) {
  const id = useId();
  return (
    <svg className="stars-svg" viewBox="0 0 120 24" aria-hidden="true">
      <defs>
        <clipPath id={id}><rect x="0" y="0" width={value * 12} height="24" /></clipPath>
      </defs>
      <g className="star-off">{[0, 1, 2, 3, 4].map((i) => <path key={i} d={STAR} transform={`translate(${i * 24})`} />)}</g>
      <g className="star-on" clipPath={`url(#${id})`}>{[0, 1, 2, 3, 4].map((i) => <path key={i} d={STAR} transform={`translate(${i * 24})`} />)}</g>
    </svg>
  );
}

/** Fünf Sterne in halben Schritten, also 1 bis 10. Nochmals auf denselben Wert tippen löscht. */
export function StarInput({ value, onChange, onPreview, label = "Deine Bewertung", describe }: {
  value: number | null; onChange: (v: number | null) => void;
  /** Meldet den Wert schon während des Ziehens */
  onPreview?: (v: number | null) => void; label?: string; describe?: (v: number | null) => string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [preview, setValue] = useState<number | null>(null);
  const setPreview = (v: number | null) => {
    setValue(v);
    onPreview?.(v);
  };
  const dragging = useRef(false);

  const at = (e: PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    return Math.min(10, Math.max(1, Math.ceil(((e.clientX - r.left) / r.width) * 10)));
  };
  const onKey = (e: KeyboardEvent) => {
    const v = value ?? 0;
    const next = { ArrowRight: v + 1, ArrowUp: v + 1, ArrowLeft: v - 1, ArrowDown: v - 1, Home: 1, End: 10, Delete: 0, Backspace: 0 }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    onChange(next < 1 ? null : Math.min(10, next));
  };
  return (
    <div
      ref={ref}
      className="stars stars-input"
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={10}
      aria-valuenow={value ?? 0}
      aria-valuetext={describe ? describe(value) : value ? `${starsText(value)} Sterne, ${value} von 10` : "Noch nicht bewertet"}
      onKeyDown={onKey}
      onPointerDown={(e) => {
        dragging.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        setPreview(at(e));
      }}
      onPointerMove={(e) => (dragging.current || e.pointerType === "mouse") && setPreview(at(e))}
      onPointerUp={(e) => {
        if (!dragging.current) return;
        dragging.current = false;
        const v = at(e);
        setPreview(null);
        onChange(v === value ? null : v);
      }}
      onPointerCancel={() => {
        dragging.current = false;
        setPreview(null);
      }}
      onPointerLeave={() => !dragging.current && setPreview(null)}
    >
      <Row value={preview ?? value ?? 0} />
    </div>
  );
}

/** Ein Stern mit Zahl, für die Übersicht */
export function StarBadge({ value }: { value: number }) {
  return (
    <span className="star-badge" aria-label={`Bewertung ${starsText(value)} von 5`}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={STAR} /></svg>
      {starsText(value)}
    </span>
  );
}
