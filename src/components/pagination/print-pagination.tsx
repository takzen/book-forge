"use client";

import { useEffect } from "react";
import type { PageLayout } from "@/lib/page-layout";
import { type PageMapChapter, useBookPageMap } from "./book-page-map";
import { TocFlowContent, type TocSegment } from "./flow-content";

/** Attribute the PDF route waits for before printing. */
export const PAGINATED_ATTRIBUTE = "data-paginated";

/**
 * The printed table of contents, numbered from the real layout.
 *
 * A generated contents list needs to know where each chapter lands. That is
 * measured here, in the page itself, with the same layout the PDF is printed
 * from — then the document is flagged so the PDF route knows the numbers are in.
 */
export function PrintTableOfContents({
  layout,
  tocSegments,
  chapters,
  fontClass,
}: {
  layout: PageLayout;
  tocSegments: TocSegment[];
  chapters: PageMapChapter[];
  fontClass: string;
}) {
  const { pageMap, measurers } = useBookPageMap({ layout, tocSegments, chapters });

  useEffect(() => {
    if (pageMap) {
      document.documentElement.setAttribute(PAGINATED_ATTRIBUTE, "true");
    }
  }, [pageMap]);

  return (
    <>
      <div data-measure-host>{measurers}</div>
      <section className={`toc-page toc-flow book-prose ${fontClass}`}>
        <TocFlowContent
          segments={tocSegments}
          autoEntries={chapters.map((chapter) => ({
            id: chapter.id,
            title: chapter.tocTitle ?? chapter.title,
            subtitle: chapter.subtitle,
            kind: chapter.kind,
            inPart: chapter.inPart,
          }))}
          pageNumbers={pageMap?.chapterStart ?? {}}
        />
      </section>
    </>
  );
}
