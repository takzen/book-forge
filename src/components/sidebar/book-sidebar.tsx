"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  createChapterAction,
  createPartAction,
  createTocChapterAction,
  deleteChapterAction,
  reorderChaptersAction,
  updateBookDetailsAction,
  updateBookSettingsAction,
  deleteBookFromWorkspaceAction,
  duplicateBookFromWorkspaceAction,
} from "@/app/books/[bookId]/actions";
import {
  annotateManuscript,
  countEditorialNotes,
  countWords,
  stripPartPrefix,
} from "@/lib/chapters";

type ChapterItem = {
  id: string;
  title: string;
  subtitle?: string;
  content: string;
  type?: string;
  sortOrder: number;
};

type BookTypography = {
  fontFamily: "serif" | "sans" | "mono";
  fontSizePt: number;
  /** Percentage: 160 means 1.6. */
  lineHeight: number;
  marginTopMm: number;
  marginBottomMm: number;
  marginSideMm: number;
  chapterStart: "any" | "recto" | "verso";
};

/** Reorders the server list by `orderedIds`, ignoring ids that no longer exist. */
function applyOptimisticOrder<T extends { id: string }>(
  items: T[],
  orderedIds: string[] | null
): T[] {
  if (!orderedIds) {
    return items;
  }
  const byId = new Map(items.map((item) => [item.id, item]));
  const ordered = orderedIds
    .map((id) => byId.get(id))
    .filter((item): item is T => item !== undefined);
  // Anything the server added since the drag started goes at the end.
  const seen = new Set(orderedIds);
  return [...ordered, ...items.filter((item) => !seen.has(item.id))];
}

type BookSidebarProps = {
  bookId: string;
  bookTitle: string;
  bookAuthor: string;
  bookFormat: string;
  chapters: ChapterItem[];
  activeChapterId?: string;
  settings: BookTypography;
};

export function BookSidebar({
  bookId,
  bookTitle,
  bookAuthor,
  bookFormat,
  chapters: initialChapters,
  activeChapterId,
  settings,
}: BookSidebarProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [isEditingBook, setIsEditingBook] = useState(false);
  const [bookTitleVal, setBookTitleVal] = useState(bookTitle);
  const [bookAuthorVal, setBookAuthorVal] = useState(bookAuthor);
  const [bookFormatVal, setBookFormatVal] = useState(bookFormat);
  const [deletingChapterId, setDeletingChapterId] = useState<string | null>(null);
  const [collapsedParts, setCollapsedParts] = useState<Record<string, boolean>>({});
  const [isAddingPart, setIsAddingPart] = useState(false);
  const [newPartTitle, setNewPartTitle] = useState("");
  const [newPartSubtitle, setNewPartSubtitle] = useState("");
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  /**
   * Optimistic ordering applied on top of the server's list. Storing a full
   * copy of the chapters used to leave the sidebar showing stale titles: the
   * sync check only fired when the chapter *count* changed, so renaming a
   * chapter in the editor never reached this list. Only the order is local now
   * — titles and content always come straight from the server.
   */
  const [optimisticOrder, setOptimisticOrder] = useState<string[] | null>(null);

  const chapters = applyOptimisticOrder(initialChapters, optimisticOrder);
  const annotated = annotateManuscript(chapters);

  const partCount = annotated.filter(
    (entry) => entry.kind === "part" && !entry.isUnnumbered
  ).length;
  const chapterCount = annotated.filter(
    (entry) => entry.kind === "chapter" && !entry.isUnnumbered
  ).length;
  const nonTocEntries = annotated.filter((entry) => entry.kind !== "toc");
  const activeEntry = annotated.find((entry) => entry.item.id === activeChapterId);
  const defaultPartPosition =
    activeEntry && activeEntry.kind !== "toc"
      ? `before:${activeEntry.item.id}`
      : nonTocEntries[0]
        ? `before:${nonTocEntries[0].item.id}`
        : "end";

  const chaptersPerPart = new Map<string, number>();
  for (const entry of annotated) {
    if ((entry.kind === "chapter" || entry.kind === "section") && entry.parentPartId) {
      chaptersPerPart.set(
        entry.parentPartId,
        (chaptersPerPart.get(entry.parentPartId) ?? 0) + 1
      );
    }
  }

  function togglePartCollapse(partId: string) {
    setCollapsedParts((prev) => ({ ...prev, [partId]: !prev[partId] }));
  }

  function commitReorder(orderedIds: string[]) {
    setOptimisticOrder(orderedIds);
    startTransition(async () => {
      await reorderChaptersAction(bookId, orderedIds);
      router.refresh();
      setOptimisticOrder(null);
    });
  }

  function handleDropOnItem(targetId: string) {
    if (!draggedId || draggedId === targetId) {
      setDraggedId(null);
      setDragOverId(null);
      return;
    }

    const fromIndex = chapters.findIndex((ch) => ch.id === draggedId);
    const toIndex = chapters.findIndex((ch) => ch.id === targetId);
    if (fromIndex === -1 || toIndex === -1) {
      setDraggedId(null);
      setDragOverId(null);
      return;
    }

    const updated = [...chapters];
    const [moved] = updated.splice(fromIndex, 1);
    updated.splice(toIndex, 0, moved);

    setDraggedId(null);
    setDragOverId(null);
    commitReorder(updated.map((ch) => ch.id));
  }

  const totalWords = chapters.reduce((sum, ch) => sum + countWords(ch.content), 0);
  const totalNotes = chapters.reduce(
    (sum, ch) => sum + countEditorialNotes(ch.content),
    0
  );

  async function handleMoveChapter(index: number, direction: "up" | "down") {
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= chapters.length) return;

    const updated = [...chapters];
    const [moved] = updated.splice(index, 1);
    updated.splice(targetIndex, 0, moved);

    commitReorder(updated.map((ch) => ch.id));
  }

  async function handleDeleteChapter(chapterId: string, isPart = false) {
    const message = isPart
      ? "Usunąć tę stronę części? Rozdziały pod nią zostaną zachowane."
      : "Czy na pewno chcesz usunąć ten element? Tej operacji nie można cofnąć.";
    if (!confirm(message)) {
      return;
    }
    setDeletingChapterId(chapterId);
    startTransition(async () => {
      await deleteChapterAction(bookId, chapterId);
      setOptimisticOrder(null);
      setDeletingChapterId(null);
    });
  }

  async function handleSaveTypography(next: Partial<BookTypography>) {
    startTransition(async () => {
      await updateBookSettingsAction(bookId, next);
      router.refresh();
    });
  }

  async function handleSaveBookDetails(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      await updateBookDetailsAction({
        id: bookId,
        title: bookTitleVal,
        author: bookAuthorVal,
        format: bookFormatVal as "a5" | "a4" | "six-by-nine",
      });
      setIsEditingBook(false);
      router.refresh();
    });
  }

  async function handleDuplicateBook() {
    startTransition(async () => {
      await duplicateBookFromWorkspaceAction(bookId);
    });
  }

  async function handleDeleteBook() {
    if (
      !confirm(
        `Are you sure you want to delete "${bookTitle}" and all its chapters? This action is irreversible.`
      )
    ) {
      return;
    }
    startTransition(async () => {
      await deleteBookFromWorkspaceAction(bookId);
    });
  }

  const formatLabels: Record<string, string> = {
    a5: "A5 (Book)",
    a4: "A4 (Workbook)",
    "six-by-nine": "6 × 9 in (Trade Book)",
  };

  return (
    <aside className="flex flex-col border-b border-[#1d241d]/15 bg-[#f6f1e8] p-5 sm:p-6 lg:min-h-screen lg:border-r lg:border-b-0">
      {/* Top navigation */}
      <div className="flex items-center justify-between">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-xs font-bold tracking-[0.16em] text-[#b15636] uppercase transition hover:opacity-80"
        >
          <span>←</span> Library
        </Link>

        <button
          onClick={() => setIsEditingBook(!isEditingBook)}
          title="Project settings"
          className="rounded-lg p-1.5 text-xs text-[#52604e] transition hover:bg-[#e9e1d3] hover:text-[#1d241d]"
        >
          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
        </button>
      </div>

      {/* Book details edit modal / drawer */}
      {isEditingBook ? (
        <form onSubmit={handleSaveBookDetails} className="mt-4 rounded-2xl border border-[#1d241d]/15 bg-[#fdfaf3] p-4 text-xs">
          <p className="font-bold tracking-wider text-[#b15636] uppercase">Book Settings</p>
          
          <label className="mt-3 block font-semibold text-[#1d241d]">
            Title
            <input
              type="text"
              value={bookTitleVal}
              onChange={(e) => setBookTitleVal(e.target.value)}
              required
              className="mt-1 w-full rounded-lg border border-[#1d241d]/20 bg-white px-2.5 py-1.5 text-xs text-[#1d241d] outline-none focus:border-[#b15636]"
            />
          </label>

          <label className="mt-2.5 block font-semibold text-[#1d241d]">
            Author
            <input
              type="text"
              value={bookAuthorVal}
              onChange={(e) => setBookAuthorVal(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#1d241d]/20 bg-white px-2.5 py-1.5 text-xs text-[#1d241d] outline-none focus:border-[#b15636]"
            />
          </label>

          <label className="mt-2.5 block font-semibold text-[#1d241d]">
            Page Size
            <select
              value={bookFormatVal}
              onChange={(e) => setBookFormatVal(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#1d241d]/20 bg-white px-2.5 py-1.5 text-xs text-[#1d241d] outline-none focus:border-[#b15636]"
            >
              <option value="a5">A5 — standard book</option>
              <option value="six-by-nine">6 × 9 in — trade book</option>
              <option value="a4">A4 — workbook / document</option>
            </select>
          </label>

          {/* Typography & page layout — drives both the preview and the PDF. */}
          <div className="mt-4 border-t border-[#1d241d]/10 pt-3">
            <p className="font-bold tracking-wider text-[#b15636] uppercase">Skład i typografia</p>

            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <label className="block font-semibold text-[#1d241d]">
                Krój pisma
                <select
                  value={settings.fontFamily}
                  onChange={(e) =>
                    handleSaveTypography({
                      fontFamily: e.target.value as BookTypography["fontFamily"],
                    })
                  }
                  className="mt-1 w-full rounded-lg border border-[#1d241d]/20 bg-white px-2 py-1.5 text-xs outline-none focus:border-[#b15636]"
                >
                  <option value="serif">Szeryfowy</option>
                  <option value="sans">Bezszeryfowy</option>
                  <option value="mono">Maszynowy</option>
                </select>
              </label>

              <label className="block font-semibold text-[#1d241d]">
                Stopień ({settings.fontSizePt} pt)
                <input
                  type="number"
                  min={8}
                  max={18}
                  step={1}
                  defaultValue={settings.fontSizePt}
                  onBlur={(e) =>
                    handleSaveTypography({ fontSizePt: Number(e.target.value) })
                  }
                  className="mt-1 w-full rounded-lg border border-[#1d241d]/20 bg-white px-2 py-1.5 text-xs outline-none focus:border-[#b15636]"
                />
              </label>
            </div>

            <label className="mt-2.5 block font-semibold text-[#1d241d]">
              Interlinia ({(settings.lineHeight / 100).toFixed(2)})
              <input
                type="range"
                min={100}
                max={250}
                step={5}
                defaultValue={settings.lineHeight}
                onMouseUp={(e) =>
                  handleSaveTypography({
                    lineHeight: Number((e.target as HTMLInputElement).value),
                  })
                }
                onTouchEnd={(e) =>
                  handleSaveTypography({
                    lineHeight: Number((e.target as HTMLInputElement).value),
                  })
                }
                className="mt-2 w-full accent-[#b15636]"
              />
            </label>

            <p className="mt-3 font-semibold text-[#1d241d]">Marginesy (mm)</p>
            <div className="mt-1 grid grid-cols-3 gap-2">
              {(
                [
                  ["marginTopMm", "Góra"],
                  ["marginBottomMm", "Dół"],
                  ["marginSideMm", "Boki"],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="block text-[0.7rem] text-[#66705f]">
                  {label}
                  <input
                    type="number"
                    min={5}
                    max={40}
                    step={1}
                    defaultValue={settings[key]}
                    onBlur={(e) =>
                      handleSaveTypography({ [key]: Number(e.target.value) })
                    }
                    className="mt-1 w-full rounded-lg border border-[#1d241d]/20 bg-white px-2 py-1.5 text-xs text-[#1d241d] outline-none focus:border-[#b15636]"
                  />
                </label>
              ))}
            </div>

            <label className="mt-2.5 block font-semibold text-[#1d241d]">
              Początek rozdziału
              <select
                value={settings.chapterStart}
                onChange={(e) =>
                  handleSaveTypography({
                    chapterStart: e.target.value as BookTypography["chapterStart"],
                  })
                }
                className="mt-1 w-full rounded-lg border border-[#1d241d]/20 bg-white px-2 py-1.5 text-xs outline-none focus:border-[#b15636]"
              >
                <option value="any">Dowolna strona</option>
                <option value="recto">Zawsze prawa (recto)</option>
                <option value="verso">Zawsze lewa (verso)</option>
              </select>
            </label>
          </div>

          {/* Quick Actions (Duplicate, Export ZIP) */}
          <div className="mt-3 flex gap-2 border-t border-[#1d241d]/10 pt-3">
            <button
              type="button"
              onClick={handleDuplicateBook}
              disabled={isPending}
              className="flex-1 rounded-lg border border-[#1d241d]/15 bg-white py-1.5 text-center font-medium text-[#52604e] transition hover:bg-[#e9e1d3] hover:text-[#1d241d]"
            >
              📋 Duplicate
            </button>
            <a
              href={`/api/books/${bookId}/export`}
              download
              className="flex-1 rounded-lg border border-[#1d241d]/15 bg-white py-1.5 text-center font-medium text-[#52604e] transition hover:bg-[#e9e1d3] hover:text-[#1d241d]"
            >
              📦 Export ZIP
            </a>
          </div>

          <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#1d241d]/10 pt-3">
            <button
              type="button"
              onClick={handleDeleteBook}
              className="rounded-lg px-2 py-1 text-xs font-bold text-[#b15636] transition hover:bg-[#b15636]/10"
            >
              Delete book
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsEditingBook(false)}
                className="rounded-lg px-2.5 py-1 text-xs text-[#52604e] hover:bg-[#e9e1d3]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isPending}
                className="rounded-lg bg-[#284c42] px-3 py-1 text-xs font-bold text-[#f8f1dd] hover:bg-[#1d241d]"
              >
                Save
              </button>
            </div>
          </div>
        </form>
      ) : (
        <div className="mt-5">
          <h1 className="font-serif text-3xl leading-tight tracking-[-0.04em] text-[#1d241d]">{bookTitle}</h1>
          <p className="mt-1.5 text-sm text-[#66705f]">{bookAuthor || "No author assigned"}</p>
          <div className="mt-3 flex items-center gap-2">
            <span className="rounded-md bg-[#e5d2bd] px-2 py-0.5 text-[0.7rem] font-bold text-[#52604e]">
              {formatLabels[bookFormat] ?? bookFormat}
            </span>
            <span className="text-[0.75rem] text-[#66705f]">
              {totalWords.toLocaleString()} total words
            </span>
          </div>

          {/* Studio Navigation Tabs */}
          <div className="mt-5 grid grid-cols-3 gap-1 rounded-2xl bg-[#e9e1d3] p-1 text-[0.7rem] font-bold">
            <Link
              href={`/books/${bookId}`}
              className="flex flex-col items-center justify-center gap-0.5 rounded-xl bg-[#fdfaf3] py-2 text-[#1d241d] shadow-xs transition hover:text-[#b15636]"
            >
              <span>📝</span> Manuscript
            </Link>
            <Link
              href={`/books/${bookId}/cover`}
              className="flex flex-col items-center justify-center gap-0.5 rounded-xl py-2 text-[#52604e] transition hover:bg-[#fdfaf3] hover:text-[#b15636]"
            >
              <span>🎨</span> Cover
            </Link>
            <Link
              href={`/books/${bookId}/preview`}
              className="flex flex-col items-center justify-center gap-0.5 rounded-xl py-2 text-[#52604e] transition hover:bg-[#fdfaf3] hover:text-[#b15636]"
            >
              <span>📖</span> Preview & PDF
            </Link>
          </div>
        </div>
      )}

      {/* Chapters header */}
      <div className="mt-8 flex items-center justify-between gap-2">
        <p className="text-xs font-bold tracking-[0.16em] text-[#66705f] uppercase">Struktura książki</p>
        <div className="flex items-center gap-1.5">
          {totalNotes > 0 && (
            <span
              title={`Łącznie ${totalNotes} uwag roboczych do sprawdzenia w całej książce`}
              className="rounded-full bg-amber-200/90 px-2 py-0.5 text-[0.66rem] font-extrabold text-amber-950"
            >
              📌 {totalNotes}
            </span>
          )}
          <span className="rounded-full bg-[#e5d2bd] px-2 py-0.5 text-[0.68rem] font-bold text-[#1d241d]">
            {partCount > 0
              ? `${partCount} cz. · ${chapterCount} rozdz.`
              : `${chapterCount} ${chapterCount === 1 ? "rozdział" : "rozdz."}`}
          </span>
        </div>
      </div>

      {/* Chapters & Parts tree (drag & drop enabled) */}
      <nav className="mt-3 flex-1 space-y-1 overflow-y-auto pr-0.5">
        {annotated.map((entry, index) => {
          const chapter = entry.item;
          const isActive = chapter.id === activeChapterId;
          const isToc = entry.kind === "toc";
          const isPart = entry.kind === "part";
          const isInsidePart =
            (entry.kind === "chapter" || entry.kind === "section") &&
            entry.parentPartId !== null;
          const noteCount = countEditorialNotes(chapter.content);
          const isDragging = draggedId === chapter.id;
          const isDragTarget = dragOverId === chapter.id && draggedId !== chapter.id;

          if (isInsidePart && entry.parentPartId && collapsedParts[entry.parentPartId]) {
            return null;
          }

          const dragHandlers = {
            draggable: true,
            onDragStart: (e: React.DragEvent) => {
              setDraggedId(chapter.id);
              e.dataTransfer.effectAllowed = "move";
              e.dataTransfer.setData("text/plain", chapter.id);
            },
            onDragOver: (e: React.DragEvent) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
              if (dragOverId !== chapter.id) {
                setDragOverId(chapter.id);
              }
            },
            onDrop: (e: React.DragEvent) => {
              e.preventDefault();
              handleDropOnItem(chapter.id);
            },
            onDragEnd: () => {
              setDraggedId(null);
              setDragOverId(null);
            },
          };

          if (isPart) {
            const isCollapsed = Boolean(collapsedParts[chapter.id]);
            const childCount = chaptersPerPart.get(chapter.id) ?? 0;
            const cleanPartTitle = stripPartPrefix(chapter.title) || chapter.title || "Nowa część";

            return (
              <div
                key={chapter.id}
                {...dragHandlers}
                className={`group relative mt-2.5 first:mt-0 flex items-center justify-between rounded-xl border px-2.5 py-2 text-sm transition ${
                  isDragging ? "opacity-40" : ""
                } ${isDragTarget ? "ring-2 ring-[#b15636] ring-offset-1" : ""} ${
                  isActive
                    ? "border-[#b15636] bg-[#b15636] font-semibold text-[#fdfaf3] shadow-sm"
                    : "border-[#b15636]/25 bg-[#ece3d3]/90 text-[#1d241d] hover:border-[#b15636]/50 hover:bg-[#e7dcc9]"
                }`}
              >
                <div className="flex min-w-0 flex-1 items-start gap-1">
                  <span
                    title="Przeciągnij, aby zmienić kolejność"
                    className={`mt-1 cursor-grab select-none text-[0.65rem] opacity-40 group-hover:opacity-80 ${
                      isActive ? "text-[#fdfaf3]" : "text-[#8c5a3c]"
                    }`}
                  >
                    ⋮⋮
                  </span>
                  <button
                    type="button"
                    onClick={() => togglePartCollapse(chapter.id)}
                    title={isCollapsed ? "Rozwiń rozdziały części" : "Zwiń rozdziały części"}
                    className={`mt-0.5 rounded px-1 py-0.5 text-[0.65rem] transition ${
                      isActive
                        ? "text-[#fdfaf3]/85 hover:bg-white/20"
                        : "text-[#8c5a3c] hover:bg-[#1d241d]/10"
                    }`}
                  >
                    {isCollapsed ? "▸" : "▾"}
                  </button>

                  <Link
                    href={`/books/${bookId}?chapter=${chapter.id}`}
                    className="min-w-0 flex-1 py-0.5"
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`text-[0.65rem] font-extrabold tracking-[0.14em] uppercase ${
                          isActive ? "text-[#fdfaf3]/85" : "text-[#b15636]"
                        }`}
                      >
                        {entry.autoLabel ?? "Dział"}
                      </span>
                      {isCollapsed && childCount > 0 && (
                        <span
                          className={`rounded-full px-1.5 py-0 text-[0.6rem] font-bold ${
                            isActive
                              ? "bg-white/20 text-[#fdfaf3]"
                              : "bg-[#b15636]/15 text-[#b15636]"
                          }`}
                        >
                          {childCount}
                        </span>
                      )}
                      {noteCount > 0 && (
                        <span
                          title={`${noteCount} uwag roboczych`}
                          className={`rounded-full px-1.5 py-0 text-[0.6rem] font-extrabold ${
                            isActive
                              ? "bg-amber-200 text-amber-950"
                              : "bg-amber-200/90 text-amber-950"
                          }`}
                        >
                          📌 {noteCount}
                        </span>
                      )}
                    </div>
                    <p className="truncate text-xs font-bold leading-snug">{cleanPartTitle}</p>
                    {chapter.subtitle?.trim() && (
                      <p
                        className={`truncate text-[0.68rem] italic leading-tight ${
                          isActive ? "text-[#fdfaf3]/80" : "text-[#6d6255]"
                        }`}
                      >
                        {chapter.subtitle.trim()}
                      </p>
                    )}
                  </Link>
                </div>

                {/* Part action controls */}
                <div
                  className={`flex items-center gap-0.5 opacity-0 transition group-hover:opacity-100 ${
                    isActive ? "opacity-100" : ""
                  }`}
                >
                  <form action={createChapterAction}>
                    <input type="hidden" name="bookId" value={bookId} />
                    <input type="hidden" name="afterPartId" value={chapter.id} />
                    <button
                      type="submit"
                      title={
                        entry.isUnnumbered
                          ? `Dodaj nowy dodatek w sekcji „${cleanPartTitle}”`
                          : `Dodaj nowy rozdział w ${entry.autoLabel ?? "tej części"}`
                      }
                      className={`rounded px-1.5 py-0.5 text-xs font-bold transition ${
                        isActive
                          ? "text-[#fdfaf3] hover:bg-white/20"
                          : "text-[#b15636] hover:bg-[#b15636]/15"
                      }`}
                    >
                      +
                    </button>
                  </form>
                  <button
                    onClick={() => handleMoveChapter(index, "up")}
                    disabled={index === 0}
                    title="Przesuń wyżej"
                    className={`rounded p-1 text-xs transition disabled:opacity-20 ${
                      isActive ? "hover:bg-white/20 text-[#fdfaf3]" : "hover:bg-[#1d241d]/10 text-[#52604e]"
                    }`}
                  >
                    ▲
                  </button>
                  <button
                    onClick={() => handleMoveChapter(index, "down")}
                    disabled={index === chapters.length - 1}
                    title="Przesuń niżej"
                    className={`rounded p-1 text-xs transition disabled:opacity-20 ${
                      isActive ? "hover:bg-white/20 text-[#fdfaf3]" : "hover:bg-[#1d241d]/10 text-[#52604e]"
                    }`}
                  >
                    ▼
                  </button>
                  {chapters.length > 1 && (
                    <button
                      onClick={() => handleDeleteChapter(chapter.id, true)}
                      disabled={deletingChapterId === chapter.id}
                      title="Usuń część"
                      className={`rounded p-1 text-xs transition ${
                        isActive
                          ? "text-[#fdfaf3]/75 hover:bg-white/20 hover:text-white"
                          : "text-[#8c9785] hover:bg-red-100 hover:text-red-700"
                      }`}
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>
            );
          }

          return (
            <div
              key={chapter.id}
              {...dragHandlers}
              className={`${isInsidePart ? "ml-3 border-l-2 border-[#b15636]/25 pl-2" : ""} ${
                isDragging ? "opacity-40" : ""
              }`}
            >
              <div
                className={`group relative flex items-center justify-between rounded-xl px-2 py-2 text-sm transition ${
                  isDragTarget ? "ring-2 ring-[#b15636]" : ""
                } ${
                  isActive
                    ? "bg-[#284c42] font-semibold text-[#f8f1dd] shadow-sm"
                    : "text-[#52604e] hover:bg-[#e9e1d3]/80 hover:text-[#1d241d]"
                }`}
              >
                <span
                  title="Przeciągnij, aby zmienić kolejność"
                  className={`mr-1 cursor-grab select-none text-[0.65rem] opacity-30 group-hover:opacity-75 ${
                    isActive ? "text-[#f8f1dd]" : "text-[#66705f]"
                  }`}
                >
                  ⋮⋮
                </span>
                <Link
                  href={`/books/${bookId}?chapter=${chapter.id}`}
                  className="flex min-w-0 flex-1 items-start gap-2 py-0.5"
                >
                  {isToc ? (
                    <span className={`mt-0.5 text-xs ${isActive ? "text-[#f8f1dd]" : "text-[#b15636]"}`}>
                      📑
                    </span>
                  ) : entry.isUnnumbered ? (
                    <span
                      title="Sekcja nienumerowana"
                      className={`mt-0.5 inline-flex h-4 w-5 shrink-0 items-center justify-center text-[0.7rem] ${
                        isActive ? "text-[#f8f1dd]/80" : "text-[#8c9785]"
                      }`}
                    >
                      ◇
                    </span>
                  ) : (
                    <span
                      className={`mt-0.5 inline-flex h-4 min-w-[1.25rem] shrink-0 items-center justify-center rounded px-1 text-[0.65rem] font-bold tabular-nums ${
                        isActive
                          ? "bg-white/20 text-[#f8f1dd]"
                          : "bg-[#e5d2bd]/80 text-[#52604e]"
                      }`}
                    >
                      {entry.chapterNumber}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate leading-snug">{chapter.title || "Bez tytułu"}</p>
                    {!isToc && chapter.subtitle?.trim() && (
                      <p
                        className={`truncate text-[0.7rem] italic leading-tight ${
                          isActive ? "text-[#f8f1dd]/75" : "text-[#7a8474]"
                        }`}
                      >
                        {chapter.subtitle.trim()}
                      </p>
                    )}
                  </div>
                  {noteCount > 0 && (
                    <span
                      title={`${noteCount} uwag roboczych do sprawdzenia`}
                      className={`ml-auto mr-1 shrink-0 rounded-full px-1.5 py-0.5 text-[0.62rem] font-extrabold ${
                        isActive
                          ? "bg-amber-200 text-amber-950"
                          : "bg-amber-200/90 text-amber-950"
                      }`}
                    >
                      📌 {noteCount}
                    </span>
                  )}
                  {isToc && (
                    <span
                      className={`ml-auto mr-1 rounded px-1.5 py-0.5 text-[0.62rem] font-bold uppercase tracking-wider ${
                        isActive ? "bg-white/20 text-[#f8f1dd]" : "bg-[#e5d2bd] text-[#52604e]"
                      }`}
                    >
                      SPIS
                    </span>
                  )}
                </Link>

                {/* Action controls (reorder, delete) */}
                <div
                  className={`flex items-center gap-0.5 opacity-0 transition group-hover:opacity-100 ${
                    isActive ? "opacity-100" : ""
                  }`}
                >
                  <button
                    onClick={() => handleMoveChapter(index, "up")}
                    disabled={index === 0}
                    title="Przesuń wyżej"
                    className={`rounded p-1 text-xs transition disabled:opacity-20 ${
                      isActive ? "hover:bg-white/20 text-[#f8f1dd]" : "hover:bg-[#1d241d]/10 text-[#52604e]"
                    }`}
                  >
                    ▲
                  </button>
                  <button
                    onClick={() => handleMoveChapter(index, "down")}
                    disabled={index === chapters.length - 1}
                    title="Przesuń niżej"
                    className={`rounded p-1 text-xs transition disabled:opacity-20 ${
                      isActive ? "hover:bg-white/20 text-[#f8f1dd]" : "hover:bg-[#1d241d]/10 text-[#52604e]"
                    }`}
                  >
                    ▼
                  </button>
                  {chapters.length > 1 && (
                    <button
                      onClick={() => handleDeleteChapter(chapter.id)}
                      disabled={deletingChapterId === chapter.id}
                      title="Usuń"
                      className={`rounded p-1 text-xs transition ${
                        isActive
                          ? "text-[#f8f1dd]/70 hover:bg-white/20 hover:text-red-300"
                          : "text-[#8c9785] hover:bg-red-100 hover:text-red-700"
                      }`}
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </nav>

      {/* Inline Part Creator (lets you pick title, subtitle & exact insertion spot!) */}
      {isAddingPart && (
        <form
          action={createPartAction}
          onSubmit={() => {
            setIsAddingPart(false);
            setNewPartTitle("");
            setNewPartSubtitle("");
          }}
          className="mt-3 rounded-2xl border border-[#b15636]/35 bg-[#fdfaf3] p-3 text-xs shadow-sm"
        >
          <input type="hidden" name="bookId" value={bookId} />
          <p className="font-bold tracking-wider text-[#b15636] uppercase">
            Nowa część książki
          </p>
          <input
            type="text"
            name="title"
            value={newPartTitle}
            onChange={(e) => setNewPartTitle(e.target.value)}
            placeholder="Tytuł, np. System operacyjny"
            autoFocus
            className="mt-2 w-full rounded-lg border border-[#1d241d]/20 bg-white px-2.5 py-1.5 text-xs text-[#1d241d] outline-none focus:border-[#b15636]"
          />
          <input
            type="text"
            name="subtitle"
            value={newPartSubtitle}
            onChange={(e) => setNewPartSubtitle(e.target.value)}
            placeholder="Podtytuł (opcjonalnie), np. Mapowanie..."
            className="mt-1.5 w-full rounded-lg border border-[#1d241d]/20 bg-white px-2.5 py-1.5 text-xs italic text-[#1d241d] outline-none focus:border-[#b15636]"
          />
          <label className="mt-2 block text-[0.7rem] font-semibold text-[#52604e]">
            Gdzie wstawić?
            <select
              key={defaultPartPosition}
              name="position"
              defaultValue={defaultPartPosition}
              className="mt-1 w-full rounded-lg border border-[#1d241d]/20 bg-white px-2 py-1.5 text-xs text-[#1d241d] outline-none focus:border-[#b15636]"
            >
              {nonTocEntries.map((itemEntry) => (
                <option key={itemEntry.item.id} value={`before:${itemEntry.item.id}`}>
                  Przed: {itemEntry.item.title || "Bez tytułu"}
                </option>
              ))}
              <option value="end">Na końcu książki</option>
            </select>
          </label>
          <div className="mt-2.5 flex justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setIsAddingPart(false)}
              className="rounded-lg px-2.5 py-1 text-xs text-[#52604e] hover:bg-[#e9e1d3]"
            >
              Anuluj
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[#b15636] px-3 py-1 text-xs font-bold text-[#fdfaf3] hover:bg-[#964225]"
            >
              Wstaw część
            </button>
          </div>
        </form>
      )}

      {/* Add Part, Chapter, and TOC buttons */}
      <div className="mt-3 space-y-2">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setIsAddingPart((prev) => !prev)}
            title="Dodaj nową część książki (Część I, II, III...) w wybranym miejscu"
            className={`flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed px-2 py-2 text-xs font-bold transition ${
              isAddingPart
                ? "border-[#b15636] bg-[#b15636] text-[#fdfaf3]"
                : "border-[#b15636]/55 bg-[#fdfaf3]/70 text-[#b15636] hover:border-[#b15636] hover:bg-[#b15636] hover:text-[#fdfaf3]"
            }`}
          >
            <span>+</span> Część
          </button>

          <form action={createChapterAction}>
            <input type="hidden" name="bookId" value={bookId} />
            <button
              type="submit"
              title="Dodaj nowy rozdział na końcu książki"
              className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#284c42]/45 bg-[#fdfaf3]/70 px-2 py-2 text-xs font-bold text-[#284c42] transition hover:border-[#284c42] hover:bg-[#284c42] hover:text-[#f8f1dd]"
            >
              <span>+</span> Rozdział
            </button>
          </form>
        </div>

        <form action={createTocChapterAction}>
          <input type="hidden" name="bookId" value={bookId} />
          <button
            type="submit"
            title="Wstaw stronę spisu treści (możesz dodać wiele stron spisu)"
            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#1d241d]/20 bg-[#fdfaf3]/40 px-2 py-1.5 text-[0.72rem] font-semibold text-[#66705f] transition hover:border-[#b15636]/50 hover:bg-[#fdfaf3] hover:text-[#b15636]"
          >
            <span>📑</span> + Strona spisu treści
          </button>
        </form>
      </div>

      {/* Bottom footer status */}
      <div className="mt-6 border-t border-[#1d241d]/15 pt-4 text-xs text-[#66705f]">
        <p className="font-semibold text-[#1d241d]">Local Manuscript Mode</p>
        <p className="mt-0.5">Auto-saves as you type. Storage is 100% offline.</p>
      </div>
    </aside>
  );
}
