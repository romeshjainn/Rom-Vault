"use client";

import { useRef, useState } from "react";
import type { Quad } from "@/components/scanner/perspective";
import { isConvex } from "@/components/scanner/perspective";

type CornerEditorProps = {
  src: string;
  width: number;
  height: number;
  quad: Quad;
  onChange: (quad: Quad) => void;
};

const NAMES = ["top left", "top right", "bottom right", "bottom left"];

export function CornerEditor({ src, width, height, quad, onChange }: CornerEditorProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [dragging, setDragging] = useState<number | null>(null);
  const hit = Math.max(width, height) * 0.06;
  const dot = Math.max(width, height) * 0.016;

  function toUnit(event: React.PointerEvent) {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    const scale = Math.min(rect.width / width, rect.height / height);
    const left = rect.left + (rect.width - width * scale) / 2;
    const top = rect.top + (rect.height - height * scale) / 2;
    return {
      x: Math.min(1, Math.max(0, (event.clientX - left) / (width * scale))),
      y: Math.min(1, Math.max(0, (event.clientY - top) / (height * scale))),
    };
  }

  function move(index: number, point: { x: number; y: number }) {
    const next = quad.map((p, i) => (i === index ? point : p)) as Quad;
    if (isConvex(next)) onChange(next);
  }

  const points = quad.map((p) => `${p.x * width},${p.y * height}`).join(" ");

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${width} ${height}`}
      role="group"
      aria-label="Page corners"
      className="mx-auto h-full max-h-full w-full max-w-full touch-none select-none"
    >
      <image href={src} width={width} height={height} />
      <polygon points={points} className="fill-primary/15 stroke-primary" strokeWidth={dot * 0.4} strokeLinejoin="round" />
      {quad.map((p, index) => (
        <g
          key={NAMES[index]}
          role="slider"
          tabIndex={0}
          aria-label={`Move ${NAMES[index]} corner`}
          aria-valuetext={`${Math.round(p.x * 100)}% across, ${Math.round(p.y * 100)}% down`}
          className="cursor-grab outline-none focus-visible:[&>circle:last-child]:stroke-ring"
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            setDragging(index);
          }}
          onPointerMove={(event) => {
            if (dragging !== index) return;
            const point = toUnit(event);
            if (point) move(index, point);
          }}
          onPointerUp={() => setDragging(null)}
          onPointerCancel={() => setDragging(null)}
          onKeyDown={(event) => {
            const step = event.shiftKey ? 0.04 : 0.01;
            const delta = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
            if (!delta) return;
            event.preventDefault();
            move(index, { x: Math.min(1, Math.max(0, p.x + delta[0])), y: Math.min(1, Math.max(0, p.y + delta[1])) });
          }}
        >
          <circle cx={p.x * width} cy={p.y * height} r={hit} className="fill-transparent" />
          <circle cx={p.x * width} cy={p.y * height} r={dot} className="fill-card stroke-primary" strokeWidth={dot * 0.4} />
        </g>
      ))}
    </svg>
  );
}
