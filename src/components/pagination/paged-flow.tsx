"use client";

import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  BOOK_FONT_CLASSES,
  FOLIO_FONT_STACKS,
  type FlowMeasurement,
  type PageLayout,
  getPageGeometry,
} from "@/lib/page-layout";

/*
 * Real pagination in the browser.
 *
 * The flow is laid out in a multi-column box whose columns are exactly the size
 * of the page's text box. Column fragmentation is the same machinery Chromium
 * uses when it paginates for print — paragraphs split across pages, headings
 * are kept with what follows, orphans and widows are honoured — so the number
 * of columns is the number of pages the PDF will use, and each column is what
 * that page will show.
 */

type FlowStyleInput = {
  layout: PageLayout;
  textColor?: string;
};

function useFlowStyle({ layout, textColor }: FlowStyleInput) {
  return useMemo(() => {
    const geometry = getPageGeometry(layout);
    const style: CSSProperties = {
      width: `${geometry.contentWidth}px`,
      height: `${geometry.contentHeight}px`,
      columnWidth: `${geometry.contentWidth}px`,
      columnGap: 0,
      columnFill: "auto",
      fontSize: `${layout.fontSizePt}pt`,
      lineHeight: layout.lineHeight,
      color: textColor,
    };
    return { geometry, style, fontClass: BOOK_FONT_CLASSES[layout.fontFamily] };
  }, [layout, textColor]);
}

type Snapshot = FlowMeasurement & { html: string };

/** Measures a flow and reports its page count and segment positions. */
function useFlowMeasurement(
  measureRef: React.RefObject<HTMLDivElement | null>,
  contentWidth: number,
  onMeasure?: (measurement: FlowMeasurement) => void,
  captureHtml = false
) {
  const [snapshot, setSnapshot] = useState<Snapshot>({ pages: 1, segments: {}, html: "" });
  const onMeasureRef = useRef(onMeasure);

  useEffect(() => {
    onMeasureRef.current = onMeasure;
  }, [onMeasure]);

  useEffect(() => {
    const node = measureRef.current;
    if (!node) return;

    let frame: number | null = null;
    let last = "";

    const measure = () => {
      frame = null;
      const box = node.getBoundingClientRect();
      const pages = Math.max(1, Math.round(node.scrollWidth / contentWidth));

      const segments: Record<string, number> = {};
      node.querySelectorAll<HTMLElement>("[data-segment]").forEach((segment) => {
        const first = segment.getClientRects()[0];
        if (!first) return;
        const column = Math.floor((first.left - box.left + 1) / contentWidth);
        segments[segment.dataset.segment as string] = Math.max(0, column);
      });

      const html = captureHtml ? node.innerHTML : "";
      const key = `${pages}|${JSON.stringify(segments)}|${html.length}|${html}`;
      if (key === last) return;
      last = key;

      setSnapshot({ pages, segments, html });
      onMeasureRef.current?.({ pages, segments });
    };

    const schedule = () => {
      if (frame === null) {
        frame = window.requestAnimationFrame(measure);
      }
    };

    const mutations = new MutationObserver(schedule);
    mutations.observe(node, { subtree: true, childList: true, characterData: true, attributes: true });
    // Images change height once they load.
    node.addEventListener("load", schedule, true);
    document.fonts?.ready.then(schedule).catch(() => {});
    schedule();

    return () => {
      mutations.disconnect();
      node.removeEventListener("load", schedule, true);
      if (frame !== null) window.cancelAnimationFrame(frame);
    };
  }, [measureRef, contentWidth, captureHtml]);

  return snapshot;
}

/** Off-screen host: laid out normally, never visible, never affects the page. */
const HIDDEN_HOST: CSSProperties = {
  position: "absolute",
  width: 0,
  height: 0,
  overflow: "hidden",
  visibility: "hidden",
  pointerEvents: "none",
};

/** Measures a flow without displaying it. */
export function MeasureFlow({
  layout,
  className = "",
  children,
  onMeasure,
}: {
  layout: PageLayout;
  className?: string;
  children: ReactNode;
  onMeasure: (measurement: FlowMeasurement) => void;
}) {
  const { geometry, style, fontClass } = useFlowStyle({ layout });
  const measureRef = useRef<HTMLDivElement>(null);
  useFlowMeasurement(measureRef, geometry.contentWidth, onMeasure);

  return (
    <div style={HIDDEN_HOST} aria-hidden>
      <div ref={measureRef} className={`book-prose ${fontClass} ${className}`} style={style}>
        {children}
      </div>
    </div>
  );
}

export type SheetDecoration = {
  pageNumber: number | null;
  index: number;
};

/**
 * Displays a flow as the pages it will print as: each sheet shows one column
 * of the same laid-out flow, with the folio in the bottom margin like the PDF.
 */
export function PagedFlow({
  layout,
  className = "",
  children,
  startPage,
  textColor,
  sheetClassName = "",
  onMeasure,
}: {
  layout: PageLayout;
  className?: string;
  children: ReactNode;
  /** Number of the first page, or null while it is still unknown. */
  startPage: number | null;
  textColor?: string;
  sheetClassName?: string;
  onMeasure?: (measurement: FlowMeasurement) => void;
}) {
  const { geometry, style, fontClass } = useFlowStyle({ layout, textColor });
  const measureRef = useRef<HTMLDivElement>(null);
  const snapshot = useFlowMeasurement(measureRef, geometry.contentWidth, onMeasure, true);
  const flowClass = `book-prose ${fontClass} ${className}`;

  return (
    <>
      <div style={HIDDEN_HOST} aria-hidden>
        <div ref={measureRef} className={flowClass} style={style}>
          {children}
        </div>
      </div>

      {Array.from({ length: snapshot.pages }, (_, index) => (
        <PageSheet
          key={index}
          layout={layout}
          pageNumber={startPage === null ? null : startPage + index}
          className={sheetClassName}
        >
          <div
            className={flowClass}
            style={{ ...style, transform: `translateX(${-index * geometry.contentWidth}px)` }}
            // A copy of the measured flow: identical markup and styles, so it
            // fragments identically, shifted to show this page's column.
            dangerouslySetInnerHTML={{ __html: snapshot.html }}
          />
        </PageSheet>
      ))}
    </>
  );
}

/** One printed page: page box, text box and folio, at print dimensions. */
export function PageSheet({
  layout,
  pageNumber,
  className = "",
  children,
}: {
  layout: PageLayout;
  pageNumber: number | null;
  className?: string;
  children?: ReactNode;
}) {
  const geometry = getPageGeometry(layout);

  return (
    <div
      className={`book-page relative shrink-0 bg-white ${className}`}
      style={{
        width: `${geometry.pageWidth}px`,
        height: `${geometry.pageHeight}px`,
        // Off-screen sheets skip layout entirely; long chapters stay cheap.
        contentVisibility: "auto",
        containIntrinsicSize: `${geometry.pageWidth}px ${geometry.pageHeight}px`,
      }}
    >
      <div
        className="absolute overflow-hidden"
        style={{
          left: `${geometry.marginSide}px`,
          top: `${geometry.marginTop}px`,
          width: `${geometry.contentWidth}px`,
          height: `${geometry.contentHeight}px`,
        }}
      >
        {children}
      </div>
      <div
        className="absolute inset-x-0 bottom-0 flex items-center justify-center"
        style={{
          height: `${geometry.marginBottom}px`,
          fontFamily: FOLIO_FONT_STACKS[layout.fontFamily],
          fontSize: "9pt",
          color: "#8c9785",
        }}
      >
        {pageNumber ?? "…"}
      </div>
    </div>
  );
}
