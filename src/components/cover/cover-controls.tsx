"use client";

import type { ReactNode } from "react";

/*
 * Small form controls for the cover studio's inspector. They keep the panel
 * consistent and the designer component readable.
 */

export function InspectorSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-3 border-t border-[#1d241d]/10 pt-3">
      <p className="text-[0.65rem] font-bold tracking-[0.14em] text-[#66705f] uppercase">
        {title}
      </p>
      {children}
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="grid auto-cols-fr grid-flow-col gap-1 rounded-lg bg-[#e9e1d3]/70 p-0.5">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => onChange(option.value)}
          className={`rounded-md px-2 py-1.5 text-[0.7rem] font-semibold transition ${
            value === option.value
              ? "bg-white text-[#1d241d] shadow-sm"
              : "text-[#66705f] hover:text-[#1d241d]"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function SliderRow({
  label,
  value,
  min,
  max,
  step = 1,
  format = (v) => String(v),
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  format?: (value: number) => string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block">
      <span className="flex items-center justify-between text-[0.7rem] font-semibold text-[#1d241d]">
        {label}
        <span className="font-mono text-[0.65rem] font-normal text-[#66705f]">
          {format(value)}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1 w-full accent-[#b15636]"
      />
    </label>
  );
}

export function ColorRow({
  label,
  color,
  opacity,
  onColorChange,
  onOpacityChange,
}: {
  label: string;
  color: string;
  /** 0–1. Omit to hide the opacity slider. */
  opacity?: number;
  onColorChange: (color: string) => void;
  onOpacityChange?: (opacity: number) => void;
}) {
  return (
    <div className="flex items-center gap-2.5">
      <input
        type="color"
        value={color}
        onChange={(e) => onColorChange(e.target.value)}
        className="h-7 w-7 shrink-0 cursor-pointer rounded border border-[#1d241d]/15 bg-transparent p-0"
        aria-label={label}
      />
      <div className="min-w-0 flex-1">
        <p className="text-[0.7rem] font-semibold text-[#1d241d]">{label}</p>
        {onOpacityChange && opacity !== undefined && (
          <div className="flex items-center gap-2">
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(opacity * 100)}
              onChange={(e) => onOpacityChange(Number(e.target.value) / 100)}
              className="w-full accent-[#b15636]"
              aria-label={`${label} — krycie`}
            />
            <span className="w-8 text-right font-mono text-[0.65rem] text-[#66705f]">
              {Math.round(opacity * 100)}%
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

const ANGLE_PRESETS = [
  { angle: 180, label: "↓", title: "Z góry na dół" },
  { angle: 0, label: "↑", title: "Z dołu do góry" },
  { angle: 90, label: "→", title: "Od lewej do prawej" },
  { angle: 270, label: "←", title: "Od prawej do lewej" },
  { angle: 135, label: "↘", title: "Po skosie" },
];

/** Direction picker shared by element and cover gradients. */
export function AnglePicker({
  angle,
  onChange,
}: {
  angle: number;
  onChange: (angle: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[0.7rem] font-semibold text-[#1d241d]">
        <span>Kierunek</span>
        <span className="font-mono text-[0.65rem] font-normal text-[#66705f]">{angle}°</span>
      </div>
      <div className="flex gap-1">
        {ANGLE_PRESETS.map((preset) => (
          <button
            key={preset.angle}
            type="button"
            title={preset.title}
            onClick={() => onChange(preset.angle)}
            className={`flex-1 rounded-md border py-1 text-sm transition ${
              angle === preset.angle
                ? "border-[#1d241d] bg-[#1d241d] text-white"
                : "border-[#1d241d]/15 bg-white text-[#52604e] hover:border-[#b15636]"
            }`}
          >
            {preset.label}
          </button>
        ))}
      </div>
      <input
        type="range"
        min={0}
        max={359}
        value={angle}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[#b15636]"
        aria-label="Kąt gradientu"
      />
    </div>
  );
}

/** Live swatch of a CSS background, so a gradient can be judged at a glance. */
export function FillSwatch({ background }: { background: string }) {
  return (
    <div
      className="h-10 w-full rounded-md border border-[#1d241d]/15"
      style={{
        backgroundImage: `${background.startsWith("linear-gradient") ? background : `linear-gradient(${background}, ${background})`}, repeating-conic-gradient(#e9e1d3 0% 25%, #ffffff 0% 50%)`,
        backgroundSize: "auto, 10px 10px",
      }}
    />
  );
}
