"use client";

import { useCallback, useMemo, useState } from "react";
import {
  type FlowMeasurement,
  type PageLayout,
  type PageMap,
  computePageMap,
} from "@/lib/page-layout";
import {
  ManuscriptFlowContent,
  TocFlowContent,
  type TocEntry,
  type TocSegment,
} from "./flow-content";
import { MeasureFlow } from "./paged-flow";

export type PageMapChapter = {
  id: string;
  title: string;
  subtitle?: string;
  content: string;
  kind?: "part" | "chapter";
  eyebrow?: string;
  tocTitle?: string;
  inPart?: boolean;
};

type Measured = { toc?: FlowMeasurement; chapters: Record<string, number> };

/**
 * Measures the contents and every chapter off-screen and derives the book's
 * page numbers from what was actually laid out.
 *
 * Returns the map (null until every flow has been measured) and the hidden
 * measuring elements, which the caller must render.
 */
export function useBookPageMap({
  layout,
  tocSegments,
  chapters,
}: {
  layout: PageLayout;
  tocSegments: TocSegment[];
  chapters: PageMapChapter[];
}): { pageMap: PageMap | null; measurers: React.ReactNode } {
  const [measured, setMeasured] = useState<Measured>({ chapters: {} });

  const onTocMeasure = useCallback((toc: FlowMeasurement) => {
    setMeasured((previous) => ({ ...previous, toc }));
  }, []);

  const onChapterMeasure = useCallback((id: string, measurement: FlowMeasurement) => {
    setMeasured((previous) => ({
      ...previous,
      chapters: { ...previous.chapters, [id]: measurement.pages },
    }));
  }, []);

  const pageMap = useMemo(() => {
    if (!measured.toc) return null;
    if (!chapters.every((chapter) => measured.chapters[chapter.id] !== undefined)) return null;
    return computePageMap(
      measured.toc,
      chapters.map((chapter) => ({ id: chapter.id, pages: measured.chapters[chapter.id] })),
      layout.chapterStart
    );
  }, [measured, chapters, layout.chapterStart]);

  // Memoised so that typing in the editor does not re-render (and re-measure)
  // every chapter of the book on each keystroke.
  const measurers = useMemo(
    () => (
      <>
        <MeasureFlow layout={layout} className="toc-flow" onMeasure={onTocMeasure}>
          <TocFlowContent
            segments={tocSegments}
            autoEntries={chapters.map<TocEntry>((chapter) => ({
              id: chapter.id,
              title: chapter.tocTitle ?? chapter.title,
              subtitle: chapter.subtitle,
              kind: chapter.kind,
              inPart: chapter.inPart,
            }))}
          />
        </MeasureFlow>
        {chapters.map((chapter) => (
          <MeasureFlow
            key={chapter.id}
            layout={layout}
            onMeasure={(measurement) => onChapterMeasure(chapter.id, measurement)}
          >
            <ManuscriptFlowContent
              kind={chapter.kind}
              title={chapter.title}
              subtitle={chapter.subtitle}
              eyebrow={chapter.eyebrow}
              content={chapter.content}
            />
          </MeasureFlow>
        ))}
      </>
    ),
    [layout, tocSegments, chapters, onTocMeasure, onChapterMeasure]
  );

  return { pageMap, measurers };
}
