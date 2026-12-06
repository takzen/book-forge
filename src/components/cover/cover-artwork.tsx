import type { CSSProperties } from "react";

export type CoverElement = {
  id: string;
  type: "text" | "image";
  content?: string;
  /** Percentages of the cover box. `y` is the top edge; ignored when anchored to the bottom. */
  x: number;
  y: number;
  width: number;
  /**
   * "bottom" pins the element flush to the cover's lower edge, so a caption
   * band stays in place however tall its padding or text makes it. Positioning
   * by the top edge made such bands grow downward off the cover.
   */
  anchor?: "top" | "bottom";
  /** Gap between a bottom-pinned element and the cover edge, in px relative to `COVER_REFERENCE_WIDTH`. */
  anchorOffset?: number;
  /**
   * Percentage of the cover height. Only used by images with `fit: "cover"`;
   * text boxes always size to their content.
   */
  height?: number;
  /** "natural" keeps the image's own proportions, "cover" fills the box and crops. */
  fit?: "natural" | "cover";
  /** Type size in px, relative to `COVER_REFERENCE_WIDTH`. */
  fontSize?: number;
  fontFamily?: "serif" | "sans" | "mono";
  fontWeight?: "normal" | "bold";
  fontStyle?: "normal" | "italic";
  textTransform?: "none" | "uppercase" | "lowercase";
  textAlign?: "left" | "center" | "right";
  /** Unitless line height. */
  lineHeight?: number;
  color?: string;
  /** 0–1. Soft drop shadow that keeps light text readable over busy artwork. */
  textShadow?: number;
  /**
   * Fill behind the element. With `backgroundColor2` set it becomes a linear
   * gradient from `backgroundColor` to `backgroundColor2`.
   */
  backgroundColor?: string;
  backgroundColor2?: string;
  /** Gradient direction in CSS degrees: 180 runs top → bottom. */
  backgroundAngle?: number;
  /** 0–1 opacity of each end of the fill. */
  backgroundOpacity?: number;
  backgroundOpacity2?: number;
  /** Inner spacing in px, relative to `COVER_REFERENCE_WIDTH`. */
  paddingTop?: number;
  paddingBottom?: number;
  paddingX?: number;
  /** px, relative to `COVER_REFERENCE_WIDTH`. */
  letterSpacing?: number;
  opacity?: number;
  borderWidth?: number;
  borderColor?: string;
  /** px, relative to `COVER_REFERENCE_WIDTH`. 0 gives square corners. */
  borderRadius?: number;
  zIndex: number;
};

export type CoverDesignState = {
  backgroundType: "color" | "gradient" | "image";
  backgroundColor: string;
  /**
   * Structured gradient: `backgroundColor` → `backgroundColor2` at
   * `backgroundAngle`. Takes precedence over the raw `backgroundGradient`
   * string, which templates still use.
   */
  backgroundColor2?: string;
  backgroundAngle?: number;
  backgroundGradient: string;
  backgroundImageUrl: string;
  hasBorder: boolean;
  borderColor: string;
  /** px, relative to `COVER_REFERENCE_WIDTH`. */
  borderMargin: number;
  borderWidth: number;
  elements: CoverElement[];
};

/**
 * Every px value in a design is authored against a cover this wide. Rendering
 * at any other width scales by `width / COVER_REFERENCE_WIDTH`, which is what
 * keeps the editor canvas and the exported PNG identical — the export used to
 * hard-code a 3.8× factor that only matched when the editor happened to be at
 * its full 420px.
 */
export const COVER_REFERENCE_WIDTH = 420;

export const COVER_ASPECT: Record<string, { widthMm: number; heightMm: number }> = {
  a5: { widthMm: 148, heightMm: 210 },
  "six-by-nine": { widthMm: 152.4, heightMm: 228.6 },
  a4: { widthMm: 210, heightMm: 297 },
};

export function getCoverAspect(format: string) {
  return COVER_ASPECT[format] ?? COVER_ASPECT.a5;
}

/** Pixel height of a cover rendered at `width` for the given book format. */
export function getCoverHeight(format: string, width: number) {
  const { widthMm, heightMm } = getCoverAspect(format);
  return Math.round((width * heightMm) / widthMm);
}

const FONT_CLASSES: Record<string, string> = {
  serif: "font-serif",
  sans: "font-sans",
  mono: "font-mono",
};

/** Default pill padding, matching what designs made before it was adjustable used. */
export const DEFAULT_PADDING = { top: 4, bottom: 4, x: 12 };

/** `#rgb` / `#rrggbb` + alpha → `rgba()`. Anything else is passed through. */
export function withAlpha(color: string, alpha = 1): string {
  const hex = color.trim().replace(/^#/, "");
  const full =
    hex.length === 3
      ? hex
          .split("")
          .map((c) => c + c)
          .join("")
      : hex;

  if (!/^[0-9a-f]{6}$/i.test(full)) {
    return color;
  }

  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  const a = Math.min(1, Math.max(0, alpha));
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

/** CSS `background` value for an element's fill, or undefined when it has none. */
export function elementBackground(element: CoverElement): string | undefined {
  if (!element.backgroundColor) {
    return undefined;
  }

  const start = withAlpha(element.backgroundColor, element.backgroundOpacity ?? 1);

  if (element.backgroundColor2) {
    const end = withAlpha(element.backgroundColor2, element.backgroundOpacity2 ?? 1);
    return `linear-gradient(${element.backgroundAngle ?? 180}deg, ${start}, ${end})`;
  }

  return start;
}

export function coverBackgroundStyle(design: CoverDesignState): CSSProperties {
  if (design.backgroundType === "gradient") {
    if (design.backgroundColor2) {
      return {
        backgroundImage: `linear-gradient(${design.backgroundAngle ?? 180}deg, ${design.backgroundColor}, ${design.backgroundColor2})`,
      };
    }
    if (design.backgroundGradient) {
      return { backgroundImage: design.backgroundGradient };
    }
  }
  if (design.backgroundType === "image" && design.backgroundImageUrl) {
    return {
      backgroundImage: `url(${design.backgroundImageUrl})`,
      backgroundSize: "cover",
      backgroundPosition: "center",
      backgroundColor: design.backgroundColor,
    };
  }
  return { backgroundColor: design.backgroundColor };
}

type CoverArtworkProps = {
  design: CoverDesignState;
  /** Scale factor applied to every px-authored value. 1 = reference width. */
  scale?: number;
  /** Rendered around the selected element inside the editor. */
  renderElementOverlay?: (element: CoverElement) => React.ReactNode;
  onElementMouseDown?: (event: React.MouseEvent, elementId: string) => void;
};

/**
 * The cover artwork itself — shared verbatim by the design canvas and by the
 * off-screen page the PNG export screenshots. Because both render this exact
 * component, the export cannot drift from the preview.
 */
export function CoverArtwork({
  design,
  scale = 1,
  renderElementOverlay,
  onElementMouseDown,
}: CoverArtworkProps) {
  return (
    <>
      {design.elements.map((element) => {
        const familyClass = FONT_CLASSES[element.fontFamily ?? "sans"] ?? "font-sans";
        const isCoverImage = element.type === "image" && element.fit === "cover";
        const pinnedToBottom = element.anchor === "bottom";
        const background = elementBackground(element);
        const shadow = element.textShadow ?? 0;
        const tracking = (element.letterSpacing ?? 0) * scale;
        // Letter-spacing is also applied after the last glyph, which pushes
        // centred text off-centre by half the tracking. Matching it on the left
        // puts the visible line back in the middle.
        const trackingCompensation =
          element.textAlign === "center" || element.textAlign === undefined
            ? tracking
            : 0;
        const paddingX = background ? (element.paddingX ?? DEFAULT_PADDING.x) * scale : 0;

        const border: CSSProperties = element.borderWidth
          ? {
              borderWidth: `${element.borderWidth * scale}px`,
              borderColor: element.borderColor,
              borderStyle: "solid",
            }
          : {};

        return (
          <div
            key={element.id}
            onMouseDown={
              onElementMouseDown
                ? (event) => onElementMouseDown(event, element.id)
                : undefined
            }
            data-element-id={element.id}
            style={{
              left: `${element.x}%`,
              top: pinnedToBottom ? undefined : `${element.y}%`,
              bottom: pinnedToBottom ? `${(element.anchorOffset ?? 0) * scale}px` : undefined,
              width: `${element.width}%`,
              height: isCoverImage ? `${element.height ?? 100 - element.y}%` : undefined,
              zIndex: element.zIndex,
              opacity: element.opacity ?? 1,
            }}
            className={`absolute ${onElementMouseDown ? "group cursor-move" : ""}`}
          >
            {renderElementOverlay?.(element)}

            {element.type === "text" && (
              <p
                style={{
                  fontSize: `${(element.fontSize ?? 20) * scale}px`,
                  lineHeight: element.lineHeight ?? 1.25,
                  color: element.color,
                  fontWeight: element.fontWeight,
                  fontStyle: element.fontStyle,
                  textTransform: element.textTransform,
                  textAlign: element.textAlign,
                  letterSpacing: `${tracking}px`,
                  textShadow:
                    shadow > 0
                      ? `0 ${1.5 * scale}px ${10 * scale}px rgba(0, 0, 0, ${0.75 * shadow})`
                      : undefined,
                  background,
                  borderRadius: `${(element.borderRadius ?? 0) * scale}px`,
                  paddingTop: background
                    ? `${(element.paddingTop ?? DEFAULT_PADDING.top) * scale}px`
                    : 0,
                  paddingBottom: background
                    ? `${(element.paddingBottom ?? DEFAULT_PADDING.bottom) * scale}px`
                    : 0,
                  paddingLeft: `${paddingX + trackingCompensation}px`,
                  paddingRight: `${paddingX}px`,
                  margin: 0,
                  // Honour line breaks typed in the text box (they were
                  // silently dropped) while still collapsing runs of spaces.
                  whiteSpace: "pre-line",
                  ...border,
                }}
                className={`${familyClass} break-words select-none`}
              >
                {element.content || "Empty Text"}
              </p>
            )}

            {element.type === "image" && element.content && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={element.content}
                alt=""
                style={{
                  borderRadius: `${(element.borderRadius ?? 0) * scale}px`,
                  height: isCoverImage ? "100%" : undefined,
                  objectFit: isCoverImage ? "cover" : "contain",
                  ...border,
                }}
                className="pointer-events-none block w-full select-none"
              />
            )}
          </div>
        );
      })}

      {/*
        The decorative frame sits above the artwork. It used to be drawn first,
        so any full-width image covered it and the "Border Frame" checkbox
        appeared to do nothing.
      */}
      {design.hasBorder && (
        <div
          style={{
            borderColor: design.borderColor || "#b15636",
            borderWidth: `${(design.borderWidth || 2) * scale}px`,
            borderStyle: "solid",
            inset: `${(design.borderMargin || 24) * scale}px`,
            zIndex: 500,
          }}
          className="pointer-events-none absolute"
        />
      )}
    </>
  );
}
