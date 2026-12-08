"use client";

import { useRouter } from "next/navigation";
import {
  type ChangeEvent,
  type KeyboardEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import {
  autosaveChapterAction,
  changeChapterTypeAction,
  createPartAction,
  createTocChapterAction,
  extractPartFromChapterAction,
  refreshTocContentAction,
} from "@/app/books/[bookId]/actions";
import { useBookPageMap } from "@/components/pagination/book-page-map";
import { ManuscriptFlowContent, TocFlowContent } from "@/components/pagination/flow-content";
import { PagedFlow } from "@/components/pagination/paged-flow";
import {
  type EditorialNote,
  annotateManuscript,
  countWords,
  extractEditorialNotes,
  extractLeadingPartHeading,
  isPartChapter,
  isSectionChapter,
  isTocChapter,
  removeEditorialNoteAt,
} from "@/lib/chapters";
import { FRONT_MATTER_PAGES, type PageLayout } from "@/lib/page-layout";

type ChapterEditorProps = {
  bookId: string;
  chapterId: string;
  initialTitle: string;
  initialSubtitle?: string;
  initialContent: string;
  chapterType?: string;
  /** Page size, margins and typography from the book's settings. */
  layout: PageLayout;
  /** Every chapter of the book, for page numbering and the contents flow. */
  bookChapters: {
    id: string;
    title: string;
    subtitle?: string;
    content: string;
    type?: string | null;
  }[];
  hasError?: boolean;
};

/** What the save request itself is doing. */
type SaveState = "idle" | "saving" | "error";
/** What the badge shows, combining SaveState with whether the buffer is dirty. */
type SaveStatus = "saved" | "saving" | "unsaved" | "error";
type ViewMode = "split" | "editor" | "preview";

export function ChapterEditor({
  bookId,
  chapterId,
  initialTitle,
  initialSubtitle = "",
  initialContent,
  chapterType = "chapter",
  layout,
  bookChapters,
  hasError = false,
}: ChapterEditorProps) {
  const router = useRouter();
  const [isSwitchingType, startTypeTransition] = useTransition();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [title, setTitle] = useState(initialTitle);
  const [subtitle, setSubtitle] = useState(initialSubtitle);
  const [content, setContent] = useState(initialContent);
  const [saveState, setSaveState] = useState<SaveState>(hasError ? "error" : "idle");
  const [lastSavedAt, setLastSavedAt] = useState<Date | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [viewMode, setViewMode] = useState<ViewMode>("split");
  const [showNotesInPreview, setShowNotesInPreview] = useState(true);
  const [notesExpanded, setNotesExpanded] = useState(true);
  const isTocPage = isTocChapter({ id: chapterId, title, type: chapterType });
  const isPartPage = isPartChapter({ id: chapterId, title, type: chapterType });
  const isSectionPage = isSectionChapter({ id: chapterId, title, type: chapterType });
  const currentKind: "chapter" | "part" | "section" = isPartPage
    ? "part"
    : isSectionPage
      ? "section"
      : "chapter";

  // Saved manuscript structure for stable page-map measurement across the whole book.
  const { tocSegments, mapChapters } = useMemo(() => {
    const annotated = annotateManuscript(bookChapters);
    return {
      tocSegments: annotated
        .filter((entry) => entry.kind === "toc")
        .map((entry) => ({ id: entry.item.id, content: entry.item.content })),
      mapChapters: annotated
        .filter((entry) => entry.kind !== "toc")
        .map((entry) => ({
          id: entry.item.id,
          title: entry.item.title.trim() || entry.autoLabel || "Bez tytułu",
          subtitle: entry.item.subtitle ?? "",
          content: entry.item.content,
          kind: (entry.kind === "part" ? "part" : "chapter") as "part" | "chapter",
          eyebrow: entry.eyebrow,
          tocTitle: entry.tocTitle,
          inPart: entry.parentPartId !== null,
        })),
    };
  }, [bookChapters]);

  // Live metadata for the currently edited item (reflects unsaved title immediately).
  const liveAnnotation = useMemo(() => {
    const liveList = bookChapters.map((ch) =>
      ch.id === chapterId ? { ...ch, title, subtitle, type: chapterType } : ch
    );
    return annotateManuscript(liveList).find((entry) => entry.item.id === chapterId);
  }, [bookChapters, chapterId, title, subtitle, chapterType]);

  // Page numbers for the whole book, from the saved text of every chapter.
  const { pageMap, measurers } = useBookPageMap({
    layout,
    tocSegments,
    chapters: mapChapters,
  });

  // Calculate live statistics
  const wordCount = countWords(content);
  const charCount = content.length;
  const readingTimeMinutes = Math.max(1, Math.ceil(wordCount / 200));
  const editorialNotes = useMemo(() => extractEditorialNotes(content), [content]);

  /**
   * What the server currently holds. Keeping it as state (rather than deriving
   * "unsaved" through an effect that called setState on every keystroke) means
   * the dirty flag is plain derived data and React never has to re-render just
   * to discover it.
   */
  const [savedSnapshot, setSavedSnapshot] = useState({
    title: initialTitle,
    subtitle: initialSubtitle,
    content: initialContent,
  });

  const isDirty =
    title !== savedSnapshot.title ||
    subtitle !== savedSnapshot.subtitle ||
    content !== savedSnapshot.content;

  const saveStatus: SaveStatus =
    saveState === "saving"
      ? "saving"
      : saveState === "error"
        ? "error"
        : isDirty
          ? "unsaved"
          : "saved";

  // Perform save
  const performSave = useCallback(
    async (currentTitle: string, currentSubtitle: string, currentContent: string) => {
      if (!currentTitle.trim()) {
        setSaveState("error");
        return;
      }
      setSaveState("saving");
      try {
        const result = await autosaveChapterAction({
          bookId,
          chapterId,
          title: currentTitle,
          subtitle: currentSubtitle,
          content: currentContent,
        });

        if (result.success) {
          setSavedSnapshot({
            title: currentTitle,
            subtitle: currentSubtitle,
            content: currentContent,
          });
          setSaveState("idle");
          setLastSavedAt(new Date());
        } else {
          setSaveState("error");
        }
      } catch {
        setSaveState("error");
      }
    },
    [bookId, chapterId]
  );

  // Debounced autosave. The effect only schedules work; it no longer sets state
  // synchronously on every render pass.
  useEffect(() => {
    if (
      title === savedSnapshot.title &&
      subtitle === savedSnapshot.subtitle &&
      content === savedSnapshot.content
    ) {
      return;
    }

    const timer = setTimeout(() => {
      performSave(title, subtitle, content);
    }, 1500);

    return () => clearTimeout(timer);
  }, [title, subtitle, content, savedSnapshot, performSave]);

  const detectedPart = useMemo(() => {
    if (isTocPage || isPartPage) return null;
    return extractLeadingPartHeading(content);
  }, [content, isTocPage, isPartPage]);

  function handleChangeType(nextType: "chapter" | "part" | "section") {
    if (nextType === currentKind) return;
    startTypeTransition(async () => {
      if (isDirty && title.trim()) {
        await performSave(title, subtitle, content);
      }
      await changeChapterTypeAction(bookId, chapterId, nextType);
      router.refresh();
    });
  }

  function handleExtractPart() {
    startTypeTransition(async () => {
      if (isDirty && title.trim()) {
        await performSave(title, subtitle, content);
      }
      const res = await extractPartFromChapterAction(bookId, chapterId);
      if (res.success) {
        setContent(res.remainingContent);
        setSavedSnapshot((prev) => ({ ...prev, content: res.remainingContent }));
        router.refresh();
      }
    });
  }

  // Warn on closing window if unsaved
  useEffect(() => {
    if (!isDirty && saveState !== "saving") {
      return;
    }
    function handleBeforeUnload(e: BeforeUnloadEvent) {
      e.preventDefault();
    }
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty, saveState]);

  // Format Helper: Wrap selection
  function wrapSelection(before: string, after: string, defaultText = "") {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selected = content.slice(start, end) || defaultText;
    const replacement = `${before}${selected}${after}`;

    const newContent = `${content.slice(0, start)}${replacement}${content.slice(end)}`;
    setContent(newContent);

    requestAnimationFrame(() => {
      textarea.focus();
      const cursorStart = start + before.length;
      const cursorEnd = cursorStart + selected.length;
      textarea.setSelectionRange(cursorStart, cursorEnd);
    });
  }

  // Format Helper: Prefix current line or selected lines
  function prefixLines(prefix: string) {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;

    // Find full lines spanning selection
    const lineStart = content.lastIndexOf("\n", start - 1) + 1;
    const lineEnd = content.indexOf("\n", end) === -1 ? content.length : content.indexOf("\n", end);

    const selectedText = content.slice(lineStart, lineEnd);
    const modifiedLines = selectedText
      .split("\n")
      .map((line) => `${prefix}${line}`)
      .join("\n");

    const newContent = `${content.slice(0, lineStart)}${modifiedLines}${content.slice(lineEnd)}`;
    setContent(newContent);

    requestAnimationFrame(() => {
      textarea.focus();
      textarea.setSelectionRange(lineStart, lineStart + modifiedLines.length);
    });
  }

  // Format Helper: Insert Block
  function insertBlock(blockText: string) {
    const textarea = textareaRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;

    const newContent = `${content.slice(0, start)}${blockText}${content.slice(end)}`;
    setContent(newContent);

    requestAnimationFrame(() => {
      textarea.focus();
      const cursor = start + blockText.length;
      textarea.setSelectionRange(cursor, cursor);
    });
  }

  // Editorial Note helpers
  function insertEditorialNote() {
    wrapSelection("{{! ", " }}", "wpisz uwagę");
  }

  function jumpToNote(note: EditorialNote) {
    if (viewMode === "preview") {
      setViewMode("split");
    }
    requestAnimationFrame(() => {
      const textarea = textareaRef.current;
      if (!textarea) return;
      textarea.focus();
      textarea.setSelectionRange(note.start, note.end);
      const ratio = note.start / Math.max(1, content.length);
      const targetScroll = Math.max(
        0,
        ratio * textarea.scrollHeight - textarea.clientHeight / 3
      );
      textarea.scrollTop = targetScroll;
    });
  }

  function resolveNote(note: EditorialNote) {
    setContent((curr) => removeEditorialNoteAt(curr, note.start, note.end));
  }

  // Keyboard shortcut handlers
  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    const isMeta = e.ctrlKey || e.metaKey;

    if (isMeta && e.shiftKey && e.key.toLowerCase() === "m") {
      e.preventDefault();
      insertEditorialNote();
      return;
    }

    if (isMeta && e.key.toLowerCase() === "s") {
      e.preventDefault();
      performSave(title, subtitle, content);
      return;
    }

    if (isMeta && e.key.toLowerCase() === "b") {
      e.preventDefault();
      wrapSelection("**", "**", "bold text");
      return;
    }

    if (isMeta && e.key.toLowerCase() === "i") {
      e.preventDefault();
      wrapSelection("*", "*", "italic text");
      return;
    }

    if (isMeta && e.key.toLowerCase() === "k") {
      e.preventDefault();
      wrapSelection("[", "](https://...)", "link text");
      return;
    }

    // Tab key indent
    if (e.key === "Tab") {
      e.preventDefault();
      const textarea = textareaRef.current;
      if (!textarea) return;
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd;

      setContent((prev) => `${prev.slice(0, start)}  ${prev.slice(end)}`);
      requestAnimationFrame(() => {
        textarea.selectionStart = textarea.selectionEnd = start + 2;
      });
    }
  }

  // Insert image handler
  async function insertImage(event: ChangeEvent<HTMLInputElement>) {
    const image = event.target.files?.[0];
    event.target.value = "";

    if (!image) return;

    setUploading(true);
    setUploadError("");

    try {
      const formData = new FormData();
      formData.append("bookId", bookId);
      formData.append("image", image);
      const response = await fetch("/api/uploads", { method: "POST", body: formData });
      const payload = (await response.json()) as { url?: string; error?: string };

      if (!response.ok || !payload.url) {
        throw new Error(payload.error ?? "The image could not be uploaded.");
      }

      const alt = image.name.replace(/\.[^/.]+$/, "").replace(/[-_]+/g, " ");
      const textarea = textareaRef.current;
      const start = textarea?.selectionStart ?? content.length;
      const end = textarea?.selectionEnd ?? content.length;
      const imageMarkdown = `\n\n![${alt}](${payload.url})\n\n`;

      setContent((curr) => `${curr.slice(0, start)}${imageMarkdown}${curr.slice(end)}`);
      requestAnimationFrame(() => {
        textarea?.focus();
        const cursor = start + imageMarkdown.length;
        textarea?.setSelectionRange(cursor, cursor);
      });
    } catch (error) {
      setUploadError(error instanceof Error ? error.message : "The image could not be uploaded.");
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="flex flex-col h-full min-h-0 w-full">
      {/* Top Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1d241d]/15 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[0.7rem] font-extrabold tracking-[0.14em] uppercase ${
                isPartPage
                  ? "bg-[#b15636] text-[#fdfaf3]"
                  : isTocPage
                    ? "bg-[#e5d2bd] text-[#52604e]"
                    : liveAnnotation?.isUnnumbered
                      ? "bg-[#d9d0be] text-[#4c5347]"
                      : "bg-[#284c42]/12 text-[#284c42]"
              }`}
            >
              {isTocPage
                ? "Spis treści"
                : isPartPage
                  ? (liveAnnotation?.autoLabel ?? "Dział")
                  : liveAnnotation?.isUnnumbered
                    ? liveAnnotation?.parentPartLabel
                      ? `${liveAnnotation.parentPartLabel} › Dodatek`
                      : "Sekcja / Dodatek"
                    : liveAnnotation?.parentPartLabel
                      ? `${liveAnnotation.parentPartLabel} › ${liveAnnotation.autoLabel ?? "Rozdział"}`
                      : (liveAnnotation?.autoLabel ?? "Rozdział")}
            </span>

            {!isTocPage && (
              <div
                className="inline-flex items-center rounded-lg border border-[#1d241d]/15 bg-[#e9e1d3]/60 p-0.5 text-[0.68rem] font-bold"
                title="Typ tej strony w strukturze książki"
              >
                {(
                  [
                    ["chapter", "Rozdział", "Numerowany rozdział (1, 2, 3…)"],
                    ["part", "Część", "Strona działowa (Część I, II… lub Dodatki)"],
                    ["section", "Dodatek / Sekcja", "Strona bez numeru rozdziału (np. Wstęp, Słowniczek, Bibliografia)"],
                  ] as const
                ).map(([kindOption, label, tooltip]) => (
                  <button
                    key={kindOption}
                    type="button"
                    onClick={() => handleChangeType(kindOption)}
                    disabled={isSwitchingType}
                    title={tooltip}
                    className={`rounded-md px-2 py-0.5 transition disabled:opacity-50 ${
                      currentKind === kindOption
                        ? kindOption === "part"
                          ? "bg-[#b15636] text-[#fdfaf3] shadow-xs"
                          : "bg-[#fdfaf3] text-[#1d241d] shadow-xs"
                        : "text-[#66705f] hover:text-[#1d241d]"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            {!isTocPage && !isPartPage && (
              <form action={createPartAction} className="inline">
                <input type="hidden" name="bookId" value={bookId} />
                <input type="hidden" name="beforeChapterId" value={chapterId} />
                <button
                  type="submit"
                  title="Wstaw nową stronę działową (Część I, II, III…) bezpośrednio przed tym elementem"
                  className="rounded-lg border border-[#b15636]/35 bg-[#fdfaf3] px-2.5 py-0.5 text-[0.7rem] font-bold text-[#b15636] transition hover:border-[#b15636] hover:bg-[#b15636] hover:text-[#fdfaf3]"
                >
                  + Wstaw część przed tym
                </button>
              </form>
            )}

            {saveStatus === "saved" && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#557549]/15 px-2.5 py-0.5 text-xs font-bold text-[#3e5934]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#557549]" />
                Zapisano {lastSavedAt && `(${lastSavedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })})`}
              </span>
            )}
            {saveStatus === "saving" && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#d99d67]/20 px-2.5 py-0.5 text-xs font-bold text-[#96571e]">
                <svg className="h-3 w-3 animate-spin" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                </svg>
                Zapisywanie…
              </span>
            )}
            {saveStatus === "unsaved" && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#e9e1d3] px-2.5 py-0.5 text-xs font-semibold text-[#66705f]">
                ● Niezapisane zmiany
              </span>
            )}
            {saveStatus === "error" && (
              <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-bold text-red-700">
                ⚠ Błąd zapisu (sprawdź tytuł)
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-[#66705f]">
            <strong className="font-semibold text-[#1d241d]">{wordCount.toLocaleString()}</strong> words · {charCount.toLocaleString()} characters · ~{readingTimeMinutes} min read
          </p>
        </div>

        {/* View Mode & Save Button */}
        <div className="flex items-center gap-3">
          {/* View Mode Toggle */}
          <div className="hidden items-center rounded-xl bg-[#e9e1d3]/70 p-1 sm:flex">
            <button
              type="button"
              onClick={() => setViewMode("split")}
              className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                viewMode === "split" ? "bg-[#fdfaf3] text-[#1d241d] shadow-sm" : "text-[#66705f] hover:text-[#1d241d]"
              }`}
            >
              Split
            </button>
            <button
              type="button"
              onClick={() => setViewMode("editor")}
              className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                viewMode === "editor" ? "bg-[#fdfaf3] text-[#1d241d] shadow-sm" : "text-[#66705f] hover:text-[#1d241d]"
              }`}
            >
              Editor
            </button>
            <button
              type="button"
              onClick={() => setViewMode("preview")}
              className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                viewMode === "preview" ? "bg-[#fdfaf3] text-[#1d241d] shadow-sm" : "text-[#66705f] hover:text-[#1d241d]"
              }`}
            >
              Preview
            </button>
          </div>

          {/* Explicit Save Button */}
          <button
            type="button"
            onClick={() => performSave(title, subtitle, content)}
            disabled={saveStatus === "saving"}
            title="Zapisz zmiany (Ctrl+S / Cmd+S)"
            className="flex items-center gap-1.5 rounded-full bg-[#1d241d] px-4 py-2 text-xs font-bold text-[#f8f1dd] transition hover:bg-[#284c42] disabled:opacity-50"
          >
            <span>Zapisz</span>
            <span className="hidden text-[0.65rem] opacity-60 sm:inline">⌘S</span>
          </button>
        </div>
      </div>

      {/* Chapter / Part Title & Subtitle Fields */}
      <div className="mt-5 space-y-1.5">
        {!isTocPage && liveAnnotation?.eyebrow && (
          <p
            title="Numeracja automatyczna — aktualizuje się sama przy przesuwaniu elementów w panelu bocznym"
            className={`text-xs font-extrabold tracking-[0.22em] uppercase ${
              isPartPage ? "text-[#b15636]" : "text-[#66705f]"
            }`}
          >
            {liveAnnotation.eyebrow}
          </p>
        )}
        <input
          name="title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={180}
          required
          lang="pl"
          spellCheck
          placeholder={
            isPartPage
              ? "Tytuł części (np. Początek drogi)..."
              : isTocPage
                ? "Tytuł strony spisu..."
                : "Tytuł rozdziału..."
          }
          className="w-full bg-transparent font-serif text-3xl font-bold tracking-[-0.04em] text-[#1d241d] outline-none placeholder:text-[#1d241d]/30 sm:text-4xl"
        />
        {!isTocPage && (
          <input
            name="subtitle"
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value)}
            maxLength={240}
            lang="pl"
            spellCheck
            placeholder={
              isPartPage
                ? "Podtytuł lub motto części (opcjonalnie)..."
                : "Podtytuł rozdziału (opcjonalnie)..."
            }
            className="w-full border-b border-transparent bg-transparent pb-1 font-serif text-base italic text-[#52604e] outline-none transition placeholder:text-[#52604e]/45 focus:border-[#b15636]/40 sm:text-lg"
          />
        )}
      </div>

      {/* Toolbar */}
      <div className="mt-4 flex flex-wrap items-center gap-1.5 rounded-2xl border border-[#1d241d]/15 bg-[#fdfaf3] p-2 text-sm text-[#52604e] shadow-xs">
        {/* Book-friendly section headings */}
        <button
          type="button"
          onClick={() => prefixLines("## ")}
          title="Wstaw śródtytuł / podtytuł sekcji wewnątrz rozdziału (##)"
          className="rounded-lg bg-[#e9e1d3]/65 px-2.5 py-1 text-xs font-bold text-[#1d241d] transition hover:bg-[#b15636] hover:text-[#fdfaf3]"
        >
          § Podtytuł sekcji
        </button>
        <button
          type="button"
          onClick={() => prefixLines("### ")}
          title="Wstaw mniejszy nagłówek podrozdziału (###)"
          className="rounded-lg bg-[#e9e1d3]/40 px-2.5 py-1 text-xs font-semibold text-[#52604e] transition hover:bg-[#e9e1d3] hover:text-[#1d241d]"
        >
          Podrozdział
        </button>

        <span className="mx-1 h-5 w-[1px] bg-[#1d241d]/15" />

        {/* Text styling */}
        <button
          type="button"
          onClick={() => wrapSelection("**", "**", "pogrubiony tekst")}
          title="Pogrubienie (Ctrl+B)"
          className="rounded-lg px-2.5 py-1 font-bold hover:bg-[#e9e1d3] hover:text-[#1d241d]"
        >
          B
        </button>
        <button
          type="button"
          onClick={() => wrapSelection("*", "*", "kursywa")}
          title="Kursywa (Ctrl+I)"
          className="rounded-lg px-2.5 py-1 italic hover:bg-[#e9e1d3] hover:text-[#1d241d]"
        >
          I
        </button>
        <button
          type="button"
          onClick={() => wrapSelection("~~", "~~", "przekreślenie")}
          title="Przekreślenie"
          className="rounded-lg px-2.5 py-1 line-through hover:bg-[#e9e1d3] hover:text-[#1d241d]"
        >
          S
        </button>

        <span className="mx-1 h-5 w-[1px] bg-[#1d241d]/15" />

        {/* Blocks & Lists */}
        <button
          type="button"
          onClick={() => prefixLines("> ")}
          title="Cytat / motto"
          className="rounded-lg px-2.5 py-1 font-serif hover:bg-[#e9e1d3] hover:text-[#1d241d]"
        >
          ❝ Cytat
        </button>
        <button
          type="button"
          onClick={() => prefixLines("- ")}
          title="Lista punktowana"
          className="rounded-lg px-2.5 py-1 hover:bg-[#e9e1d3] hover:text-[#1d241d]"
        >
          • Lista
        </button>
        <button
          type="button"
          onClick={() => prefixLines("1. ")}
          title="Lista numerowana"
          className="rounded-lg px-2.5 py-1 hover:bg-[#e9e1d3] hover:text-[#1d241d]"
        >
          1. Numerowana
        </button>
        <button
          type="button"
          onClick={() => wrapSelection("`", "`", "kod")}
          title="Kod w linii"
          className="rounded-lg px-2.5 py-1 font-mono text-xs hover:bg-[#e9e1d3] hover:text-[#1d241d]"
        >
          &lt;/&gt;
        </button>
        <button
          type="button"
          onClick={() => insertBlock("\n```\n// Kod\n```\n")}
          title="Blok kodu"
          className="rounded-lg px-2.5 py-1 font-mono text-xs hover:bg-[#e9e1d3] hover:text-[#1d241d]"
        >
          ```
        </button>
        <button
          type="button"
          onClick={() => insertBlock("\n\n---\n\n")}
          title="Separator sceny / podział"
          className="rounded-lg px-2.5 py-1 hover:bg-[#e9e1d3] hover:text-[#1d241d]"
        >
          ― Separator
        </button>
        <button
          type="button"
          onClick={() => wrapSelection("[", "](https://...)", "tekst linku")}
          title="Link (Ctrl+K)"
          className="rounded-lg px-2.5 py-1 hover:bg-[#e9e1d3] hover:text-[#1d241d]"
        >
          🔗 Link
        </button>

        <span className="mx-1 h-5 w-[1px] bg-[#1d241d]/15" />

        {/* Image upload button */}
        <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold text-[#b15636] transition hover:bg-[#b15636]/10">
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={insertImage}
            disabled={uploading}
          />
          <span>🖼 {uploading ? "Wgrywanie…" : "Dodaj obraz"}</span>
        </label>

        {/* Inline editorial note button */}
        <button
          type="button"
          onClick={insertEditorialNote}
          title="Wstaw własną uwagę roboczą {{! ... }} (Ctrl+Shift+M) — widoczna tylko podczas edycji, ukryta w PDF"
          className="inline-flex items-center gap-1 rounded-lg border border-amber-400/60 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-900 transition hover:bg-amber-200/80"
        >
          <span>📌</span>
          <span>Uwaga</span>
        </button>

        {/* Generate / Refresh / Add Table of Contents pages */}
        {isTocPage && (
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                const res = await refreshTocContentAction(bookId, chapterId);
                if (res.success && res.content) {
                  setContent(res.content);
                  performSave(title, subtitle, res.content);
                }
              }}
              title="Odśwież części i rozdziały dla tej strony spisu treści"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#284c42]/10 px-2.5 py-1 text-xs font-bold text-[#284c42] transition hover:bg-[#284c42] hover:text-[#f8f1dd]"
            >
              <span>📑</span>
              <span>Odśwież tę stronę spisu</span>
            </button>

            <form action={createTocChapterAction}>
              <input type="hidden" name="bookId" value={bookId} />
              <button
                type="submit"
                title="Wstaw nową kolejną stronę spisu treści"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#b15636] px-2.5 py-1 text-xs font-bold text-white transition hover:bg-[#964225] shadow-xs"
              >
                <span>+</span>
                <span>Wstaw kolejną stronę spisu</span>
              </button>
            </form>
          </div>
        )}
      </div>

      {uploadError && (
        <div className="mt-2 rounded-xl bg-red-50 p-2.5 text-xs font-medium text-red-700">
          ⚠ {uploadError}
        </div>
      )}

      {/* Smart 1-click extraction when a chapter starts with `# Część ...` */}
      {detectedPart && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#b15636]/35 bg-[#fdf5ec] px-4 py-2.5 text-xs text-[#523424]">
          <div className="min-w-0">
            <span className="font-bold text-[#b15636]">Wykryto nagłówek części w treści:</span>{" "}
            <span className="font-semibold text-[#1d241d]">„{detectedPart.rawHeading}”</span>
            {detectedPart.partSubtitle && (
              <span className="italic text-[#66705f]"> — {detectedPart.partSubtitle}</span>
            )}
          </div>
          <button
            type="button"
            onClick={handleExtractPart}
            disabled={isSwitchingType}
            className="shrink-0 rounded-full bg-[#b15636] px-3.5 py-1.5 text-xs font-bold text-[#fdfaf3] shadow-xs transition hover:bg-[#964225] disabled:opacity-50"
          >
            ✨ Wydziel jako stronę Części przed tym rozdziałem
          </button>
        </div>
      )}

      {/* Editorial Notes Summary Bar (shown whenever the chapter has {{! ... }} notes) */}
      {editorialNotes.length > 0 && (
        <div className="mt-3 rounded-2xl border border-amber-400/55 bg-amber-50/90 px-3.5 py-2.5 text-xs text-amber-950 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setNotesExpanded((prev) => !prev)}
              className="inline-flex items-center gap-1.5 font-bold text-amber-900 hover:underline"
            >
              <span>{notesExpanded ? "▾" : "▸"}</span>
              <span>📌 Uwagi robocze ({editorialNotes.length})</span>
              <span className="font-normal text-amber-800/75">
                · kliknij, aby przejść · ukryte w PDF
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowNotesInPreview((prev) => !prev)}
              title="Przełącz widoczność uwag w podglądzie obok edytora (w PDF zawsze są ukryte)"
              className="rounded-lg border border-amber-400/50 bg-white/75 px-2 py-0.5 text-[0.7rem] font-semibold text-amber-900 transition hover:bg-amber-100"
            >
              {showNotesInPreview ? "👁 Widoczne w podglądzie" : "🙈 Ukryte w podglądzie"}
            </button>
          </div>

          {notesExpanded && (
            <div className="mt-2 flex flex-wrap gap-1.5 max-h-28 overflow-y-auto pr-1">
              {editorialNotes.map((note) => (
                <div
                  key={`${note.index}-${note.start}`}
                  className="inline-flex max-w-full items-center gap-1 rounded-xl border border-amber-400/60 bg-white/90 pl-2.5 pr-1 py-1 shadow-2xs"
                >
                  <button
                    type="button"
                    onClick={() => jumpToNote(note)}
                    title="Przejdź do tej uwagi w tekście"
                    className="flex min-w-0 items-center gap-1.5 text-left transition hover:text-[#b15636]"
                  >
                    <span className="shrink-0 rounded bg-amber-200/80 px-1 py-0.2 text-[0.65rem] font-extrabold text-amber-900">
                      #{note.index}
                    </span>
                    <span className="max-w-[260px] truncate font-medium text-[#2a332a]">
                      {note.text || "(pusta uwaga)"}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => resolveNote(note)}
                    title="Oznacz jako załatwione (usuń uwagę z tekstu)"
                    className="ml-0.5 shrink-0 rounded-lg px-1.5 py-0.5 text-[0.7rem] font-bold text-emerald-700 transition hover:bg-emerald-100"
                  >
                    ✓
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Editor & Preview Panes */}
      <div className="mt-4 flex-1 min-h-0 grid gap-6 xl:grid-cols-2">
        {/* Editor Pane */}
        {(viewMode === "split" || viewMode === "editor") && (
          <div className={`flex h-full min-h-0 flex-col ${viewMode === "editor" ? "xl:col-span-2" : ""}`}>
            <div className="mb-2 flex shrink-0 items-center justify-between text-xs font-bold tracking-[0.16em] text-[#66705f] uppercase">
              <span>Edytor tekstu</span>
              <span className="text-[11px] font-medium lowercase tracking-normal text-[#8c9785]">autozapis aktywny</span>
            </div>
            <textarea
              ref={textareaRef}
              name="content"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                isPartPage
                  ? "Opcjonalne wprowadzenie, motto lub dedykacja na stronie działowej (możesz zostawić puste)..."
                  : "Wpisz treść rozdziału..."
              }
              className="h-full w-full resize-none overflow-y-auto rounded-2xl border border-[#1d241d]/15 bg-[#fdfaf3] p-6 font-mono text-sm leading-relaxed text-[#2a332a] outline-none transition focus:border-[#b15636] focus:ring-4 focus:ring-[#b15636]/10"
              lang="pl"
              spellCheck
            />
          </div>
        )}

        {/* Live Preview Pane */}
        {(viewMode === "split" || viewMode === "preview") && (
          <div className={`flex h-full min-h-0 flex-col ${viewMode === "preview" ? "xl:col-span-2" : ""}`}>
            <div className="mb-2 flex shrink-0 items-center justify-between text-xs font-bold tracking-[0.16em] text-[#66705f] uppercase">
              <span>Podgląd</span>
            </div>
            {/*
              Laid out with the same engine, CSS and page geometry as the PDF:
              what breaks onto the next sheet here breaks there too, and the
              folio is the page number the printed book will carry.
            */}
            <div className="flex h-full w-full min-h-0 flex-col items-center gap-8 overflow-y-auto rounded-2xl border border-[#1d241d]/15 bg-[#ded7c8]/50 p-4 shadow-inner sm:p-8">
              {isTocPage ? (
                <PagedFlow
                  layout={layout}
                  className="toc-flow"
                  startPage={FRONT_MATTER_PAGES + 1}
                  textColor="#1d241d"
                  sheetClassName="shadow-2xl"
                >
                  <TocFlowContent
                    segments={tocSegments.map((segment) =>
                      segment.id === chapterId ? { ...segment, content } : segment
                    )}
                    autoEntries={[]}
                    showNotes={showNotesInPreview}
                  />
                </PagedFlow>
              ) : (
                <PagedFlow
                  layout={layout}
                  startPage={pageMap?.chapterStart[chapterId] ?? null}
                  textColor="#1d241d"
                  sheetClassName="shadow-2xl"
                >
                  <ManuscriptFlowContent
                    kind={isPartPage ? "part" : "chapter"}
                    title={title.trim() || liveAnnotation?.autoLabel || "Bez tytułu"}
                    subtitle={subtitle}
                    eyebrow={liveAnnotation?.eyebrow}
                    content={content}
                    showNotes={showNotesInPreview}
                  />
                </PagedFlow>
              )}
              {measurers}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
