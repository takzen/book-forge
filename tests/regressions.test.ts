import { describe, expect, it } from "vitest";
import {
  createBook,
  createChapter,
  createPart,
  createTocChapter,
  deleteBook,
  duplicateBook,
  exportBookToZip,
  extractPartFromChapter,
  generateTocMarkdown,
  getBook,
  getBookSettings,
  importBookFromZip,
  listChapters,
  reorderChapters,
  updateBookCover,
  updateBookSettings,
  updateChapter,
  updateChapterType,
} from "@/lib/books";
import {
  annotateManuscript,
  bindPolishOrphans,
  countEditorialNotes,
  countWords,
  extractEditorialNotes,
  extractLeadingPartHeading,
  formatEditorialNotesForPreview,
  isTocChapter,
  removeEditorialNoteAt,
  splitChapters,
  stripDuplicateTitleHeading,
  stripEditorialNotes,
  toRoman,
} from "@/lib/chapters";
import { toFilenameStem } from "@/lib/filename";
import { computePageMap } from "@/lib/page-layout";

describe("table-of-contents detection", () => {
  it("recognises explicit TOC chapters and legacy titles", () => {
    expect(isTocChapter({ id: "1", title: "Cokolwiek", type: "toc" })).toBe(true);
    expect(isTocChapter({ id: "2", title: "Spis treści" })).toBe(true);
    expect(isTocChapter({ id: "3", title: "Spis treści (cd.)" })).toBe(true);
    expect(isTocChapter({ id: "4", title: "Table of Contents" })).toBe(true);
  });

  it("leaves ordinary chapters that merely mention a contents page alone", () => {
    // A substring match used to classify these as TOC pages and drop them from
    // the manuscript entirely.
    expect(isTocChapter({ id: "5", title: "Jak czytać spis treści" })).toBe(false);
    expect(isTocChapter({ id: "6", title: "O spisie treści i indeksach" })).toBe(false);
  });

  it("partitions a chapter list without losing anything", () => {
    const chapters = [
      { id: "a", title: "Spis treści", type: "toc" },
      { id: "b", title: "Rozdział pierwszy" },
      { id: "c", title: "Jak czytać spis treści" },
    ];
    const { tocChapters, regularChapters } = splitChapters(chapters);
    expect(tocChapters.map((c) => c.id)).toEqual(["a"]);
    expect(regularChapters.map((c) => c.id)).toEqual(["b", "c"]);
  });
});

describe("page numbering", () => {
  const toc = { pages: 2, segments: { partI: 0, partII: 1 } };

  it("numbers the contents from page 3, after cover and title page", () => {
    const map = computePageMap(toc, [], "any");
    expect(map.tocStart).toBe(3);
    expect(map.tocSegmentStart).toEqual({ partI: 3, partII: 4 });
  });

  it("starts every chapter on the page after the previous one ends", () => {
    const map = computePageMap(
      toc,
      [
        { id: "intro", pages: 3 },
        { id: "one", pages: 1 },
        { id: "two", pages: 5 },
      ],
      "any"
    );
    // contents occupy 3–4, so the body starts on 5
    expect(map.chapterStart).toEqual({ intro: 5, one: 8, two: 9 });
    expect(map.totalPages).toBe(13);
    expect(map.blankBefore).toEqual({});
  });

  it("inserts a blank page so recto chapters start on odd pages", () => {
    const map = computePageMap(
      toc,
      [
        { id: "intro", pages: 2 },
        { id: "one", pages: 1 },
      ],
      "recto"
    );
    // intro starts on 5 (odd, fine) and ends on 6; "one" would start on 7 — odd, fine
    expect(map.chapterStart).toEqual({ intro: 5, one: 7 });
    expect(map.blankBefore).toEqual({});

    const shifted = computePageMap(toc, [{ id: "a", pages: 1 }, { id: "b", pages: 1 }], "recto");
    // a on 5, b would land on 6 (even) → blank 6, b on 7
    expect(shifted.chapterStart).toEqual({ a: 5, b: 7 });
    expect(shifted.blankBefore).toEqual({ b: true });
  });

  it("inserts a blank page so verso chapters start on even pages", () => {
    const map = computePageMap(toc, [{ id: "a", pages: 1 }], "verso");
    expect(map.chapterStart).toEqual({ a: 6 });
    expect(map.blankBefore).toEqual({ a: true });
  });

  it("never counts a flow as shorter than one page", () => {
    const map = computePageMap({ pages: 0, segments: {} }, [{ id: "a", pages: 0 }], "any");
    expect(map.tocPages).toBe(1);
    expect(map.chapterStart).toEqual({ a: 4 });
    expect(map.totalPages).toBe(4);
  });
});

describe("filenames", () => {
  it("transliterates Polish diacritics instead of dropping the letters", () => {
    // The old regex reduced this to "ksi-ka".
    expect(toFilenameStem("Książka")).toBe("ksiazka");
    expect(toFilenameStem("Zażółć gęślą jaźń")).toBe("zazolc-gesla-jazn");
  });

  it("falls back when nothing survives sanitising", () => {
    expect(toFilenameStem("日本語")).toBe("book");
    expect(toFilenameStem("???", "chapter")).toBe("chapter");
  });
});

describe("chapter creation", () => {
  it("numbers new chapters by chapter count, not by sortOrder", () => {
    const bookId = createBook({ title: "Numbering", format: "a5" });
    try {
      // Inserting contents pages shifts sortOrder; the fourth chapter used to
      // end up called "Chapter 7" because of it.
      createTocChapter(bookId);
      createTocChapter(bookId);
      createChapter(bookId);

      const titles = listChapters(bookId)
        .filter((chapter) => !isTocChapter(chapter))
        .map((chapter) => chapter.title);

      expect(titles).toEqual(["Chapter 1", "Chapter 2"]);
    } finally {
      deleteBook(bookId);
    }
  });
});

describe("book settings", () => {
  it("clamps out-of-range values instead of storing them", () => {
    const bookId = createBook({ title: "Settings", format: "a5" });
    try {
      updateBookSettings(bookId, {
        fontSizePt: 999,
        lineHeight: 5,
        marginTopMm: -20,
        marginSideMm: 400,
      });

      const settings = getBookSettings(bookId);
      expect(settings.fontSizePt).toBe(18);
      expect(settings.lineHeight).toBe(100);
      expect(settings.marginTopMm).toBe(5);
      expect(settings.marginSideMm).toBe(40);
    } finally {
      deleteBook(bookId);
    }
  });

  it("ignores unknown font families and chapter-start values", () => {
    const bookId = createBook({ title: "Settings 2", format: "a5" });
    try {
      updateBookSettings(bookId, {
        // @ts-expect-error deliberately invalid, as an untrusted import would be
        fontFamily: "comic-sans",
        // @ts-expect-error deliberately invalid
        chapterStart: "sideways",
      });

      const settings = getBookSettings(bookId);
      expect(settings.fontFamily).toBe("serif");
      expect(settings.chapterStart).toBe("any");
    } finally {
      deleteBook(bookId);
    }
  });

  it("creates a settings row on demand for books that predate the table", () => {
    const bookId = createBook({ title: "Settings 3", format: "a5" });
    try {
      updateBookSettings(bookId, { fontSizePt: 13 });
      expect(getBookSettings(bookId).fontSizePt).toBe(13);
    } finally {
      deleteBook(bookId);
    }
  });
});

describe("parts, subtitles, and automatic numbering", () => {
  it("converts positive integers to Roman numerals", () => {
    expect(toRoman(1)).toBe("I");
    expect(toRoman(2)).toBe("II");
    expect(toRoman(3)).toBe("III");
    expect(toRoman(4)).toBe("IV");
    expect(toRoman(9)).toBe("IX");
    expect(toRoman(14)).toBe("XIV");
  });

  it("annotates parts and chapters with automatic numbering and deduplicates explicit prefixes", () => {
    const annotated = annotateManuscript([
      { id: "toc1", title: "Spis treści", type: "toc" },
      { id: "intro", title: "Wstęp: Dwa lustra i jedno pytanie", type: "chapter" },
      { id: "p1", title: "Początek", type: "part" },
      { id: "c1", title: "Gramatyka rzeczywistości", type: "chapter" },
      { id: "c2", title: "Rozdział 2: Wyprawa", type: "chapter" },
      { id: "p2", title: "Część II: Powrót", type: "part" },
      { id: "c3", title: "Klucz", type: "chapter" },
      { id: "outro", title: "Zakończenie: Otwarty kod", type: "chapter" },
      { id: "appPart", title: "Dodatki", type: "part" },
      { id: "glossary", title: "Słowniczek kluczowych pojęć", type: "chapter" },
      { id: "extraNote", title: "Wybrane narzędzia", type: "chapter" },
    ]);

    expect(annotated[0].kind).toBe("toc");
    expect(annotated[0].autoLabel).toBeNull();

    // Front matter is unnumbered and stays top-level.
    expect(annotated[1].isUnnumbered).toBe(true);
    expect(annotated[1].chapterNumber).toBeNull();
    expect(annotated[1].eyebrow).toBeUndefined();

    expect(annotated[2].kind).toBe("part");
    expect(annotated[2].autoLabel).toBe("Część I");
    expect(annotated[2].eyebrow).toBe("Część I");
    expect(annotated[2].tocTitle).toBe("Część I — Początek");

    expect(annotated[3].kind).toBe("chapter");
    expect(annotated[3].chapterNumber).toBe(1);
    expect(annotated[3].parentPartId).toBe("p1");
    expect(annotated[3].parentPartLabel).toBe("Część I");
    expect(annotated[3].eyebrow).toBe("Rozdział 1");
    expect(annotated[3].tocTitle).toBe("1. Gramatyka rzeczywistości");

    // Already starts with "Rozdział 2" — eyebrow suppressed so it won't print twice.
    expect(annotated[4].chapterNumber).toBe(2);
    expect(annotated[4].eyebrow).toBeUndefined();
    expect(annotated[4].tocTitle).toBe("Rozdział 2: Wyprawa");

    // Already starts with "Część II" — eyebrow suppressed.
    expect(annotated[5].partNumber).toBe(2);
    expect(annotated[5].eyebrow).toBeUndefined();
    expect(annotated[5].tocTitle).toBe("Część II: Powrót");

    expect(annotated[6].chapterNumber).toBe(3);
    expect(annotated[6].parentPartId).toBe("p2");
    expect(annotated[6].parentPartLabel).toBe("Część II");
    expect(annotated[6].eyebrow).toBe("Rozdział 3");

    // Back matter breaks out of the last numbered Part and stays unnumbered.
    expect(annotated[7].isUnnumbered).toBe(true);
    expect(annotated[7].parentPartId).toBeNull();
    expect(annotated[7].chapterNumber).toBeNull();

    // "Dodatki" as a Part divider is unnumbered (NOT "Część III") and everything
    // inside it stays nested under "Dodatki" without becoming "Rozdział 4".
    expect(annotated[8].kind).toBe("part");
    expect(annotated[8].isUnnumbered).toBe(true);
    expect(annotated[8].partNumber).toBeNull();
    expect(annotated[8].eyebrow).toBeUndefined();

    expect(annotated[9].isUnnumbered).toBe(true);
    expect(annotated[9].chapterNumber).toBeNull();
    expect(annotated[9].parentPartId).toBe("appPart");
    expect(annotated[9].eyebrow).toBeUndefined();

    expect(annotated[10].isUnnumbered).toBe(true);
    expect(annotated[10].chapterNumber).toBeNull();
    expect(annotated[10].parentPartId).toBe("appPart");
  });

  it("extracts leading Part headings and strips duplicate leading chapter H1s", () => {
    const extracted = extractLeadingPartHeading(
      "# Część II: Lustro biologiczne\n## Dekonstrukcja umysłu\n\n# Rozdział 4: Chemiczny klucz\n\nTekst."
    );
    expect(extracted).toEqual({
      rawHeading: "Część II: Lustro biologiczne",
      partTitle: "Lustro biologiczne",
      partSubtitle: "Dekonstrukcja umysłu",
      remainingContent: "# Rozdział 4: Chemiczny klucz\n\nTekst.",
    });

    expect(
      stripDuplicateTitleHeading(
        "Rozdział 2: Architekt ego",
        "# Rozdział 2: Architekt ego\n\nStoisz rano pod prysznicem."
      )
    ).toBe("Stoisz rano pod prysznicem.");

    // Non-matching H1 is preserved.
    expect(
      stripDuplicateTitleHeading("Rozdział 2", "# Inny nagłówek\n\nTekst.")
    ).toBe("# Inny nagłówek\n\nTekst.");
  });

  it("inserts a Part before a specific chapter and extracts a Part directly from chapter Markdown", () => {
    const bookId = createBook({ title: "Pozycjonowanie", format: "a5" });
    try {
      const ch1 = listChapters(bookId)[0];
      updateChapter({
        bookId,
        chapterId: ch1.id,
        title: "Wstęp",
        content: "Tekst wstępu.",
      });
      const ch2Id = createChapter(bookId);
      updateChapter({
        bookId,
        chapterId: ch2Id,
        title: "Rozdział 1: Gramatyka rzeczywistości",
        content: "# Część I: System operacyjny\n## Mapowanie wewnętrznego kosmosu\n\n# Rozdział 1: Gramatyka rzeczywistości\n\nTreść.",
      });

      const extracted = extractPartFromChapter(bookId, ch2Id);
      expect(extracted).not.toBeNull();
      expect(extracted?.partTitle).toBe("System operacyjny");
      expect(extracted?.partSubtitle).toBe("Mapowanie wewnętrznego kosmosu");

      const afterExtract = listChapters(bookId);
      expect(afterExtract.map((c) => c.title)).toEqual([
        "Wstęp",
        "System operacyjny",
        "Rozdział 1: Gramatyka rzeczywistości",
      ]);
      expect(afterExtract[1].type).toBe("part");
      expect(afterExtract[1].subtitle).toBe("Mapowanie wewnętrznego kosmosu");
      expect(afterExtract[2].content).toBe("# Rozdział 1: Gramatyka rzeczywistości\n\nTreść.");

      // Positional insert via beforeChapterId
      const partBeforeCh1 = createPart(bookId, {
        title: "Prolog częściowy",
        beforeChapterId: ch1.id,
      });
      expect(listChapters(bookId)[0].id).toBe(partBeforeCh1);
    } finally {
      deleteBook(bookId);
    }
  });

  it("creates parts, inserts chapters inside a specific part, and persists subtitles across duplicate & ZIP", async () => {
    const bookId = createBook({ title: "Struktura", format: "a5" });
    let dupBookId: string | undefined;
    let importedBookId: string | undefined;

    try {
      const initial = listChapters(bookId)[0];
      updateChapter({
        bookId,
        chapterId: initial.id,
        title: "Prolog",
        subtitle: "Jak to się zaczęło",
        content: "Treść prologu.",
      });

      const part1Id = createPart(bookId);
      updateChapter({
        bookId,
        chapterId: part1Id,
        title: "Świt",
        subtitle: "Pierwszy akt opowieści",
        content: "",
      });

      const part2Id = createPart(bookId);
      updateChapter({
        bookId,
        chapterId: part2Id,
        title: "Zmierzch",
        subtitle: "",
        content: "",
      });

      // Insert a chapter directly inside Part I — it must land before Part II.
      const chInPart1 = createChapter(bookId, { afterPartId: part1Id });
      updateChapter({
        bookId,
        chapterId: chInPart1,
        title: "Pierwszy krok",
        subtitle: "W drodze na północ",
        content: "## Scena pierwsza\n\nTekst.",
      });

      const ordered = listChapters(bookId);
      expect(ordered.map((c) => c.id)).toEqual([initial.id, part1Id, chInPart1, part2Id]);
      expect(ordered[1].type).toBe("part");
      expect(ordered[1].subtitle).toBe("Pierwszy akt opowieści");
      expect(ordered[2].subtitle).toBe("W drodze na północ");

      // TOC markdown reflects parts and subtitles
      const tocMd = generateTocMarkdown(bookId);
      expect(tocMd).toContain("- **Prolog** — *Jak to się zaczęło*");
      expect(tocMd).toContain("## Część I — Świt");
      expect(tocMd).toContain("*Pierwszy akt opowieści*");
      expect(tocMd).toContain("1. **Pierwszy krok** — *W drodze na północ*");

      // Reorder parts & verify type switching
      reorderChapters(bookId, [part1Id, initial.id, chInPart1, part2Id]);
      updateChapterType(bookId, part2Id, "chapter");
      const afterSwitch = listChapters(bookId);
      expect(afterSwitch.find((c) => c.id === part2Id)?.type).toBe("chapter");
      updateChapterType(bookId, part2Id, "part");

      // Duplicate preserves part type & subtitles
      dupBookId = await duplicateBook(bookId);
      const dupChapters = listChapters(dupBookId);
      expect(dupChapters.find((c) => c.title === "Świt")?.type).toBe("part");
      expect(dupChapters.find((c) => c.title === "Świt")?.subtitle).toBe(
        "Pierwszy akt opowieści"
      );
      expect(dupChapters.find((c) => c.title === "Pierwszy krok")?.subtitle).toBe(
        "W drodze na północ"
      );

      // ZIP export/import roundtrip preserves part type & subtitles
      const { buffer } = await exportBookToZip(bookId);
      importedBookId = await importBookFromZip(buffer);
      const importedChapters = listChapters(importedBookId);
      expect(importedChapters.find((c) => c.title === "Świt")?.type).toBe("part");
      expect(importedChapters.find((c) => c.title === "Świt")?.subtitle).toBe(
        "Pierwszy akt opowieści"
      );
      expect(importedChapters.find((c) => c.title === "Pierwszy krok")?.subtitle).toBe(
        "W drodze na północ"
      );
    } finally {
      await deleteBook(bookId);
      if (dupBookId) await deleteBook(dupBookId);
      if (importedBookId) await deleteBook(importedBookId);
    }
  });
});

describe("inline editorial notes", () => {
  it("extracts, counts, strips, formats, and resolves notes cleanly", () => {
    const md = [
      "Pierwsze zdanie {{! sprawdzić rok }} w akapicie.",
      "",
      "{{! dodać przykład z badań }}",
      "",
      "Drugie zdanie {{! dopisać źródło }}.",
    ].join("\n");

    const notes = extractEditorialNotes(md);
    expect(notes).toHaveLength(3);
    expect(notes.map((n) => n.text)).toEqual([
      "sprawdzić rok",
      "dodać przykład z badań",
      "dopisać źródło",
    ]);
    expect(countEditorialNotes(md)).toBe(3);

    // Stripping leaves clean prose with no double spaces or space before punctuation.
    const clean = stripEditorialNotes(md);
    expect(clean).toBe("Pierwsze zdanie w akapicie.\n\nDrugie zdanie.");
    expect(countWords(md)).toBe(countWords(clean));

    // Preview formatting turns notes into numbered synthetic anchor links.
    const preview = formatEditorialNotesForPreview("Tekst {{! sprawdzić [Ryc. 1] }} dalej.");
    expect(preview).toBe("Tekst [#1: sprawdzić (Ryc. 1)](#editorial-note-1) dalej.");

    // Resolving a single standalone note removes its line without touching others.
    const afterResolveStandalone = removeEditorialNoteAt(md, notes[1].start, notes[1].end);
    expect(countEditorialNotes(afterResolveStandalone)).toBe(2);
    expect(afterResolveStandalone).not.toContain("dodać przykład");

    // Resolving an inline note before punctuation cleans up the preceding space.
    const updatedNotes = extractEditorialNotes(afterResolveStandalone);
    const last = updatedNotes[1];
    const afterResolveInline = removeEditorialNoteAt(
      afterResolveStandalone,
      last.start,
      last.end
    );
    expect(afterResolveInline).toContain("Drugie zdanie.");
    expect(countEditorialNotes(afterResolveInline)).toBe(1);
  });

  it("binds Polish single-letter orphans without altering code or URLs", () => {
    const input =
      "W domu i w pracy (a o świcie) z *okna* widać `w kodzie` oraz [link w tekście](https://example.com/a w).";
    const output = bindPolishOrphans(input);

    expect(output).toBe(
      "W\u00A0domu i\u00A0w\u00A0pracy (a\u00A0o\u00A0świcie) z\u00A0*okna* widać `w kodzie` oraz [link w\u00A0tekście](https://example.com/a w)."
    );

    const fenced = "Przed w tekstem\n```\nw bloku i z kodem\n```\nPo z tekstem";
    expect(bindPolishOrphans(fenced)).toBe(
      "Przed w\u00A0tekstem\n```\nw bloku i z kodem\n```\nPo z\u00A0tekstem"
    );
  });
});

describe("back cover persistence", () => {
  it("saves backCoverImage and rewrites its upload URL across duplicate and ZIP roundtrip", async () => {
    const bookId = createBook({ title: "Back Cover Test", format: "a5" });
    let dupBookId: string | undefined;
    let importedBookId: string | undefined;

    try {
      const backUrl = `/api/uploads/${bookId}/11111111-2222-3333-4444-555555555555.png`;
      updateBookCover({ id: bookId, backCoverImage: backUrl });
      expect(getBook(bookId)?.backCoverImage).toBe(backUrl);

      dupBookId = await duplicateBook(bookId);
      expect(getBook(dupBookId)?.backCoverImage).toBe(
        `/api/uploads/${dupBookId}/11111111-2222-3333-4444-555555555555.png`
      );

      const { buffer } = await exportBookToZip(bookId);
      importedBookId = await importBookFromZip(buffer);
      expect(getBook(importedBookId)?.backCoverImage).toBe(
        `/api/uploads/${importedBookId}/11111111-2222-3333-4444-555555555555.png`
      );

      // Clearing back cover works cleanly.
      updateBookCover({ id: bookId, backCoverImage: "" });
      expect(getBook(bookId)?.backCoverImage).toBe("");
    } finally {
      await deleteBook(bookId);
      if (dupBookId) await deleteBook(dupBookId);
      if (importedBookId) await deleteBook(importedBookId);
    }
  });
});
