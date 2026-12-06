/**
 * Pure chapter helpers shared by server code and client components.
 *
 * Keep this module free of node-only imports: the sidebar, the editor and the
 * book preview are client components and cannot pull in `lib/books.ts`.
 */

export type ChapterType = "chapter" | "part" | "section" | "toc";

export type ChapterLike = {
  id: string;
  title: string;
  subtitle?: string | null;
  type?: string | null;
};

/**
 * Titles that identify a legacy table-of-contents chapter, i.e. one created
 * before chapters carried an explicit `type`.
 *
 * Matching is exact (after trimming an optional "(cd.)" continuation suffix)
 * rather than a substring test. A substring test classified any chapter whose
 * title merely mentioned a table of contents — "Jak czytać spis treści" — as a
 * TOC page, which removed it from the manuscript entirely.
 */
const LEGACY_TOC_TITLES = new Set([
  "spis treści",
  "spis tresci",
  "table of contents",
  "contents",
]);

export function isPartChapter(chapter: ChapterLike): boolean {
  return chapter.type === "part";
}

export function isSectionChapter(chapter: ChapterLike): boolean {
  return chapter.type === "section";
}

export function isTocChapter(chapter: ChapterLike): boolean {
  if (chapter.type === "toc") {
    return true;
  }
  if (chapter.type === "part" || chapter.type === "section") {
    return false;
  }

  const normalised = chapter.title
    .toLowerCase()
    .replace(/\s*\((cd\.?|cont\.?|continued)\)\s*$/i, "")
    .trim();

  return LEGACY_TOC_TITLES.has(normalised);
}

export function normalizeChapterType(chapter: ChapterLike): ChapterType {
  if (isTocChapter(chapter)) return "toc";
  if (isPartChapter(chapter)) return "part";
  if (isSectionChapter(chapter)) return "section";
  return "chapter";
}

export function splitChapters<T extends ChapterLike>(chapters: T[]) {
  const tocChapters: T[] = [];
  const regularChapters: T[] = [];

  for (const chapter of chapters) {
    if (isTocChapter(chapter)) {
      tocChapters.push(chapter);
    } else {
      regularChapters.push(chapter);
    }
  }

  return { tocChapters, regularChapters };
}

const ROMAN_NUMERALS: readonly [number, string][] = [
  [1000, "M"],
  [900, "CM"],
  [500, "D"],
  [400, "CD"],
  [100, "C"],
  [90, "XC"],
  [50, "L"],
  [40, "XL"],
  [10, "X"],
  [9, "IX"],
  [5, "V"],
  [4, "IV"],
  [1, "I"],
];

export function toRoman(value: number): string {
  const n = Math.floor(value);
  if (!Number.isFinite(n) || n <= 0) {
    return String(value);
  }
  let remaining = n;
  let result = "";
  for (const [arabic, roman] of ROMAN_NUMERALS) {
    while (remaining >= arabic) {
      result += roman;
      remaining -= arabic;
    }
  }
  return result;
}

const EXPLICIT_PART_PREFIX = /^(?:część|czesc|part)\s+(?:[ivxlcdm]+|\d+)\b/i;
const EXPLICIT_PART_PREFIX_WITH_SEP =
  /^(?:część|czesc|part)\s+(?:[ivxlcdm]+|\d+)\s*(?:[:.\-–—]\s*)?/i;
const EXPLICIT_CHAPTER_PREFIX = /^(?:rozdział|rozdzial|chapter)\s+(?:\d+|[ivxlcdm]+)\b/i;

const FRONT_MATTER_PREFIX =
  /^(?:wstęp|wstep|prolog|przedmowa|od autora|wprowadzenie|dedykacja|nota od autora|introduction|preface|prologue|foreword)(?:\s|[:.\-–—]|$)/i;

const BACK_MATTER_PREFIX =
  /^(?:zakończenie|zakonczenie|epilog|posłowie|poslowie|dodatki|dodatek|aneks|załącznik|zalacznik|załączniki|zalaczniki|słowniczek|slowniczek|słownik|slownik|bibliografia|literatura|lektury|podziękowania|podziekowania|przypisy|indeks|o autorze|conclusion|epilogue|afterword|appendix|appendices|glossary|bibliography|references|acknowledgments?|about the author)(?:\s|[:.\-–—]|$)/i;

export function hasExplicitPartPrefix(title: string): boolean {
  return EXPLICIT_PART_PREFIX.test(title.trim());
}

export function hasExplicitChapterPrefix(title: string): boolean {
  return EXPLICIT_CHAPTER_PREFIX.test(title.trim());
}

export function stripPartPrefix(title: string): string {
  return title.trim().replace(EXPLICIT_PART_PREFIX_WITH_SEP, "").trim();
}

export function isFrontMatterTitle(title: string): boolean {
  return FRONT_MATTER_PREFIX.test(title.trim());
}

export function isBackMatterTitle(title: string): boolean {
  return BACK_MATTER_PREFIX.test(title.trim());
}

export function isUnnumberedChapterTitle(title: string): boolean {
  return isFrontMatterTitle(title) || isBackMatterTitle(title);
}

/**
 * Detects a leading `# Część ...` heading (and optional `## Podtytuł` line)
 * written inside a regular chapter's Markdown body, so the editor can offer
 * a 1-click extraction into a dedicated Part divider page right before it.
 */
export function extractLeadingPartHeading(content: string): {
  rawHeading: string;
  partTitle: string;
  partSubtitle: string;
  remainingContent: string;
} | null {
  const normalized = content.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");

  let firstIdx = 0;
  while (firstIdx < lines.length && lines[firstIdx].trim() === "") {
    firstIdx += 1;
  }
  if (firstIdx >= lines.length) return null;

  const firstLine = lines[firstIdx].trim();
  const h1Match = firstLine.match(/^#\s+(.+?)\s*$/);
  if (!h1Match) return null;

  const rawHeading = h1Match[1].trim();
  if (!hasExplicitPartPrefix(rawHeading)) return null;

  const strippedTitle = stripPartPrefix(rawHeading);
  const partTitle = strippedTitle || rawHeading;

  // Check if the next non-empty line is a `## ...` or `*...*` subtitle belonging to the part.
  let nextIdx = firstIdx + 1;
  while (nextIdx < lines.length && lines[nextIdx].trim() === "") {
    nextIdx += 1;
  }

  let partSubtitle = "";
  let cutIdx = firstIdx + 1;

  if (nextIdx < lines.length) {
    const nextLine = lines[nextIdx].trim();
    const h2Match = nextLine.match(/^##\s+(.+?)\s*$/);
    const italicMatch = nextLine.match(/^\*([^*]+)\*$/);
    const candidate = h2Match?.[1]?.trim() ?? italicMatch?.[1]?.trim() ?? "";

    if (
      candidate &&
      !hasExplicitChapterPrefix(candidate) &&
      !hasExplicitPartPrefix(candidate)
    ) {
      partSubtitle = candidate;
      cutIdx = nextIdx + 1;
    }
  }

  const remainingContent = lines.slice(cutIdx).join("\n").replace(/^\n+/, "");

  return {
    rawHeading,
    partTitle,
    partSubtitle,
    remainingContent,
  };
}

function normalizeForHeadingComparison(value: string): string {
  return value
    .toLowerCase()
    .replace(/[„”"«»]/g, '"')
    .replace(/[‘’']/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Prevents printing a chapter's title twice when the Markdown body starts with
 * an `# H1` identical to the chapter's title field.
 */
export function stripDuplicateTitleHeading(title: string, content: string): string {
  const cleanTitle = normalizeForHeadingComparison(title);
  if (!cleanTitle) return content;

  const normalized = content.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");
  let firstIdx = 0;
  while (firstIdx < lines.length && lines[firstIdx].trim() === "") {
    firstIdx += 1;
  }
  if (firstIdx >= lines.length) return content;

  const match = lines[firstIdx].trim().match(/^#\s+(.+?)\s*$/);
  if (!match) return content;

  if (normalizeForHeadingComparison(match[1]) !== cleanTitle) {
    return content;
  }

  return lines.slice(firstIdx + 1).join("\n").replace(/^\n+/, "");
}

export type AnnotatedManuscriptItem<T extends ChapterLike> = {
  item: T;
  kind: ChapterType;
  /** 1-based sequential index for parts ("Część I", "Część II", ...). */
  partNumber: number | null;
  /** 1-based sequential index for numbered chapters ("Rozdział 1", "Rozdział 2", ...). */
  chapterNumber: number | null;
  /** True for unnumbered sections like Wstęp, Prolog, Zakończenie, Dodatki. */
  isUnnumbered: boolean;
  /** Nearest preceding part's id (for chapters grouped inside a part). */
  parentPartId: string | null;
  /** Nearest preceding part's short label (e.g. "Część I"). */
  parentPartLabel: string | null;
  /** Automatic structural label: "Część I" or "Rozdział 1" (null for TOC / unnumbered). */
  autoLabel: string | null;
  /**
   * Eyebrow printed above the title on book pages. Suppressed when the title
   * itself already starts with an explicit "Część ..." or "Rozdział ..." prefix
   * so we never print "CZĘŚĆ I" directly above "Część I".
   */
  eyebrow: string | undefined;
  /** Formatted label for Table of Contents entries. */
  tocTitle: string;
};

export function annotateManuscript<T extends ChapterLike>(
  chapters: T[]
): AnnotatedManuscriptItem<T>[] {
  let partCounter = 0;
  let chapterCounter = 0;
  let activePartId: string | null = null;
  let activePartLabel: string | null = null;
  let activePartIsUnnumbered = false;

  return chapters.map((item) => {
    const kind = normalizeChapterType(item);
    const trimmedTitle = item.title.trim();

    if (kind === "toc") {
      return {
        item,
        kind,
        partNumber: null,
        chapterNumber: null,
        isUnnumbered: true,
        parentPartId: null,
        parentPartLabel: null,
        autoLabel: null,
        eyebrow: undefined,
        tocTitle: trimmedTitle || "Spis treści",
      };
    }

    if (kind === "part") {
      const isBackOrFrontDivider = isUnnumberedChapterTitle(trimmedTitle);
      if (isBackOrFrontDivider) {
        activePartId = item.id;
        activePartLabel = trimmedTitle || "Dodatki";
        activePartIsUnnumbered = true;
        return {
          item,
          kind,
          partNumber: null,
          chapterNumber: null,
          isUnnumbered: true,
          parentPartId: null,
          parentPartLabel: null,
          autoLabel: null,
          eyebrow: undefined,
          tocTitle: trimmedTitle || "Dodatki",
        };
      }

      partCounter += 1;
      const autoLabel = `Część ${toRoman(partCounter)}`;
      activePartId = item.id;
      activePartLabel = autoLabel;
      activePartIsUnnumbered = false;
      const hasPrefix = hasExplicitPartPrefix(trimmedTitle);
      const displayTitle = trimmedTitle || autoLabel;
      const tocTitle = hasPrefix
        ? displayTitle
        : trimmedTitle
          ? `${autoLabel} — ${trimmedTitle}`
          : autoLabel;

      return {
        item,
        kind,
        partNumber: partCounter,
        chapterNumber: null,
        isUnnumbered: false,
        parentPartId: null,
        parentPartLabel: null,
        autoLabel,
        eyebrow: hasPrefix ? undefined : autoLabel,
        tocTitle,
      };
    }

    // Back-matter sections (Zakończenie, Dodatki, Bibliografia, ...) break out
    // of numbered Parts ("Część IV"), but stay neatly nested if the author
    // explicitly placed them under an unnumbered divider Part like "Dodatki".
    if (isBackMatterTitle(trimmedTitle) && !activePartIsUnnumbered) {
      activePartId = null;
      activePartLabel = null;
      activePartIsUnnumbered = false;
    }

    if (
      kind === "section" ||
      activePartIsUnnumbered ||
      isUnnumberedChapterTitle(trimmedTitle)
    ) {
      const staysTopLevel = isFrontMatterTitle(trimmedTitle) && !activePartIsUnnumbered;
      return {
        item,
        kind,
        partNumber: null,
        chapterNumber: null,
        isUnnumbered: true,
        parentPartId: staysTopLevel ? null : activePartId,
        parentPartLabel: staysTopLevel ? null : activePartLabel,
        autoLabel: null,
        eyebrow: undefined,
        tocTitle: trimmedTitle || "Sekcja",
      };
    }

    chapterCounter += 1;
    const autoLabel = `Rozdział ${chapterCounter}`;
    const hasPrefix = hasExplicitChapterPrefix(trimmedTitle);
    const displayTitle = trimmedTitle || autoLabel;
    const tocTitle = hasPrefix
      ? displayTitle
      : `${chapterCounter}. ${displayTitle}`;

    return {
      item,
      kind,
      partNumber: null,
      chapterNumber: chapterCounter,
      isUnnumbered: false,
      parentPartId: activePartId,
      parentPartLabel: activePartLabel,
      autoLabel,
      eyebrow: hasPrefix ? undefined : autoLabel,
      tocTitle,
    };
  });
}

export function countWords(text: string): number {
  return text.trim().match(/\S+/g)?.length ?? 0;
}
