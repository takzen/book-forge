/**
 * Page geometry and page numbering shared by the print layout, the chapter
 * editor and the book preview.
 *
 * Page *counts* are not estimated here. They come from laying the text out in
 * the browser with the same CSS the PDF uses (see `components/pagination`), so
 * every view numbers pages the way the printed book does. An earlier word-count
 * estimator disagreed with the PDF, clipped text off preview sheets and split
 * pages where the printer would not.
 */

/** CSS pixels per millimetre at 96 dpi — how Chromium maps `mm` for print. */
export const PX_PER_MM = 96 / 25.4;

/** Cover and title page precede the table of contents. */
export const FRONT_MATTER_PAGES = 2;

export const PAGE_SIZES_MM: Record<string, { width: number; height: number }> = {
  a5: { width: 148, height: 210 },
  "six-by-nine": { width: 152.4, height: 228.6 },
  a4: { width: 210, height: 297 },
};

export type FontKey = "serif" | "sans" | "mono";
export type ChapterStartRule = "any" | "recto" | "verso";

export type PageLayout = {
  format: string;
  marginTopMm: number;
  marginBottomMm: number;
  marginSideMm: number;
  fontFamily: FontKey;
  fontSizePt: number;
  /** Unitless, e.g. 1.6. */
  lineHeight: number;
  chapterStart: ChapterStartRule;
};

export const BOOK_FONT_CLASSES: Record<FontKey, string> = {
  serif: "font-book-serif",
  sans: "font-book-sans",
  mono: "font-book-mono",
};

/**
 * Literal copies of the `--font-book-*` stacks, for the `@page` margin box that
 * prints the folio — it cannot read a Tailwind class.
 */
export const FOLIO_FONT_STACKS: Record<FontKey, string> = {
  serif: 'Georgia, "Times New Roman", Times, serif',
  sans: '"Segoe UI", -apple-system, "Helvetica Neue", Arial, sans-serif',
  mono: 'Consolas, "SFMono-Regular", "Courier New", monospace',
};

export function toFontKey(value: string | undefined | null): FontKey {
  return value === "sans" || value === "mono" ? value : "serif";
}

export function toChapterStart(value: string | undefined | null): ChapterStartRule {
  return value === "recto" || value === "verso" ? value : "any";
}

/**
 * Builds the layout from a book's stored settings (line height is stored as a
 * percentage), optionally overriding font and size — the preview lets you try
 * both before saving.
 */
export function buildPageLayout(
  format: string,
  settings: {
    fontFamily: string;
    fontSizePt: number;
    lineHeight: number;
    marginTopMm: number;
    marginBottomMm: number;
    marginSideMm: number;
    chapterStart: string;
  },
  overrides: { fontFamily?: string; fontSizePt?: number } = {}
): PageLayout {
  const size = overrides.fontSizePt;
  return {
    format: PAGE_SIZES_MM[format] ? format : "a5",
    marginTopMm: settings.marginTopMm,
    marginBottomMm: settings.marginBottomMm,
    marginSideMm: settings.marginSideMm,
    fontFamily: toFontKey(overrides.fontFamily ?? settings.fontFamily),
    fontSizePt:
      typeof size === "number" && Number.isFinite(size) && size >= 8 && size <= 18
        ? size
        : settings.fontSizePt,
    lineHeight: settings.lineHeight / 100,
    chapterStart: toChapterStart(settings.chapterStart),
  };
}

export type PageGeometry = {
  pageWidth: number;
  pageHeight: number;
  marginTop: number;
  marginBottom: number;
  marginSide: number;
  contentWidth: number;
  contentHeight: number;
};

/** Page box and text box in CSS pixels. */
export function getPageGeometry(layout: PageLayout): PageGeometry {
  const size = PAGE_SIZES_MM[layout.format] ?? PAGE_SIZES_MM.a5;
  const pageWidth = size.width * PX_PER_MM;
  const pageHeight = size.height * PX_PER_MM;
  const marginTop = layout.marginTopMm * PX_PER_MM;
  const marginBottom = layout.marginBottomMm * PX_PER_MM;
  const marginSide = layout.marginSideMm * PX_PER_MM;

  return {
    pageWidth,
    pageHeight,
    marginTop,
    marginBottom,
    marginSide,
    contentWidth: pageWidth - 2 * marginSide,
    contentHeight: pageHeight - marginTop - marginBottom,
  };
}

export type FlowMeasurement = {
  /** Pages the flow occupies. */
  pages: number;
  /** Page index (0-based, within the flow) on which each marked segment starts. */
  segments: Record<string, number>;
};

export type PageMap = {
  tocStart: number;
  tocPages: number;
  /** First page of each table-of-contents segment (a hand-written contents chapter). */
  tocSegmentStart: Record<string, number>;
  /** First page of each regular chapter. */
  chapterStart: Record<string, number>;
  /** Chapters preceded by a blank page to honour recto / verso starts. */
  blankBefore: Record<string, boolean>;
  totalPages: number;
};

/**
 * Turns per-flow page counts into the book's page numbers, mirroring the print
 * layout: cover (1), title page (2), the contents as one continuous flow, then
 * every chapter on a fresh page — or on the next right / left page when the
 * book asks for recto / verso chapter starts, as the PDF does.
 */
export function computePageMap(
  toc: FlowMeasurement,
  chapters: { id: string; pages: number }[],
  chapterStartRule: ChapterStartRule
): PageMap {
  const tocStart = FRONT_MATTER_PAGES + 1;
  const tocPages = Math.max(1, toc.pages);

  const tocSegmentStart: Record<string, number> = {};
  for (const [id, index] of Object.entries(toc.segments)) {
    tocSegmentStart[id] = tocStart + index;
  }

  const chapterStart: Record<string, number> = {};
  const blankBefore: Record<string, boolean> = {};
  let page = tocStart + tocPages;

  for (const chapter of chapters) {
    const isOdd = page % 2 === 1;
    if ((chapterStartRule === "recto" && !isOdd) || (chapterStartRule === "verso" && isOdd)) {
      blankBefore[chapter.id] = true;
      page += 1;
    }
    chapterStart[chapter.id] = page;
    page += Math.max(1, chapter.pages);
  }

  return {
    tocStart,
    tocPages,
    tocSegmentStart,
    chapterStart,
    blankBefore,
    totalPages: page - 1,
  };
}
