"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useBookPageMap } from "@/components/pagination/book-page-map";
import { ManuscriptFlowContent, TocFlowContent } from "@/components/pagination/flow-content";
import { PageSheet, PagedFlow } from "@/components/pagination/paged-flow";
import { annotateManuscript } from "@/lib/chapters";
import {
  FRONT_MATTER_PAGES,
  type FontKey,
  PAGE_SIZES_MM,
  type PageLayout,
} from "@/lib/page-layout";

type ChapterItem = {
  id: string;
  title: string;
  subtitle?: string;
  content: string;
  sortOrder: number;
  type?: string;
};

type BookPreviewProps = {
  bookId: string;
  bookTitle: string;
  bookAuthor: string;
  coverImage?: string;
  backCoverImage?: string;
  chapters: ChapterItem[];
  /** Layout from the book's saved settings; font and size can be tried out here. */
  layout: PageLayout;
};

const FORMAT_NAMES: Record<string, string> = {
  a5: "A5 (148 × 210 mm)",
  "six-by-nine": "6 × 9 in (152 × 229 mm)",
  a4: "A4 (210 × 297 mm)",
};

export function BookPreview({
  bookId,
  bookTitle,
  bookAuthor,
  coverImage,
  backCoverImage,
  chapters,
  layout: savedLayout,
}: BookPreviewProps) {
  const [fontFamily, setFontFamily] = useState<FontKey>(savedLayout.fontFamily);
  const [fontSize, setFontSize] = useState<number>(savedLayout.fontSizePt);
  const [profile, setProfile] = useState<"screen" | "print">("screen");
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [exportMessage, setExportMessage] = useState("");

  const layout = useMemo<PageLayout>(
    () => ({ ...savedLayout, fontFamily, fontSizePt: fontSize }),
    [savedLayout, fontFamily, fontSize]
  );
  const pageSize = PAGE_SIZES_MM[layout.format] ?? PAGE_SIZES_MM.a5;

  const { tocSegments, mapChapters } = useMemo(() => {
    const annotated = annotateManuscript(chapters);
    const tocSegments = annotated
      .filter((entry) => entry.kind === "toc")
      .map((entry) => ({ id: entry.item.id, content: entry.item.content }));
    const mapChapters = annotated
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
      }));
    return { tocSegments, mapChapters };
  }, [chapters]);

  // Page numbers measured from the same layout the PDF is printed from.
  const { pageMap, measurers } = useBookPageMap({
    layout,
    tocSegments,
    chapters: mapChapters,
  });

  function handlePrint() {
    window.print();
  }

  async function handleExportPdf() {
    setIsExportingPdf(true);
    setExportMessage("Generating PDF with Playwright engine…");

    try {
      const query = new URLSearchParams({
        profile,
        font: fontFamily,
        size: String(fontSize),
      });
      const response = await fetch(`/api/books/${bookId}/pdf?${query}`);
      if (!response.ok) {
        throw new Error("Failed to generate PDF on server.");
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      // Mirrors the server's own Content-Disposition name.
      a.download =
        response.headers
          .get("Content-Disposition")
          ?.match(/filename="([^"]+)"/)?.[1] ?? `${bookId}-${profile}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);

      setExportMessage("✓ PDF downloaded successfully!");
      setTimeout(() => setExportMessage(""), 4000);
    } catch (error) {
      console.warn("Server PDF export fallback:", error);
      setExportMessage("Falling back to native browser PDF print…");
      setTimeout(() => {
        window.print();
        setExportMessage("");
      }, 500);
    } finally {
      setIsExportingPdf(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#383d3b] text-[#1d241d]">
      {/* Top Floating Control Bar (Hidden on print) */}
      <header className="print:hidden sticky top-0 z-50 flex flex-wrap items-center justify-between gap-4 border-b border-black/20 bg-[#284c42] px-6 py-3.5 text-[#f8f1dd] shadow-lg">
        <div className="flex items-center gap-4">
          <Link
            href={`/books/${bookId}`}
            className="text-xs font-bold tracking-[0.16em] text-[#d99d67] uppercase hover:underline"
          >
            ← Back to Manuscript
          </Link>
          <span className="h-4 w-[1px] bg-white/20" />
          <h1 className="font-serif text-lg font-bold tracking-tight text-white">{bookTitle}</h1>
          <span className="rounded-md bg-white/10 px-2 py-0.5 text-[0.7rem] font-semibold text-[#d99d67]">
            {FORMAT_NAMES[layout.format] ?? layout.format}
          </span>
        </div>

        {/* Customization controls */}
        <div className="flex flex-wrap items-center gap-3 text-xs">
          {/* Font Family */}
          <div className="flex items-center gap-1.5 rounded-xl bg-black/20 px-2.5 py-1.5">
            <span className="text-white/60">Font:</span>
            <select
              value={fontFamily}
              onChange={(e) => setFontFamily(e.target.value as FontKey)}
              className="bg-transparent font-semibold text-white outline-none"
            >
              <option value="serif" className="bg-[#284c42] text-white">Serif (Classic)</option>
              <option value="sans" className="bg-[#284c42] text-white">Sans (Modern)</option>
              <option value="mono" className="bg-[#284c42] text-white">Mono</option>
            </select>
          </div>

          {/* Font Size */}
          <div className="flex items-center gap-1.5 rounded-xl bg-black/20 px-2.5 py-1.5">
            <span className="text-white/60">Size:</span>
            <select
              value={fontSize}
              onChange={(e) => setFontSize(Number(e.target.value))}
              className="bg-transparent font-semibold text-white outline-none"
            >
              <option value={10} className="bg-[#284c42] text-white">10 pt</option>
              <option value={11} className="bg-[#284c42] text-white">11 pt (Standard)</option>
              <option value={12} className="bg-[#284c42] text-white">12 pt</option>
              <option value={13} className="bg-[#284c42] text-white">13 pt (Large)</option>
            </select>
          </div>

          {/* Profile: Screen vs Print */}
          <div className="flex items-center rounded-xl bg-black/25 p-0.5">
            <button
              type="button"
              onClick={() => setProfile("screen")}
              title="Zachowaj ciepłą paletę ekranową"
              className={`rounded-lg px-2.5 py-1 font-bold transition ${
                profile === "screen" ? "bg-white text-[#284c42] shadow-xs" : "text-white/70 hover:text-white"
              }`}
            >
              Screen
            </button>
            <button
              type="button"
              onClick={() => setProfile("print")}
              title="Czysta biel i czarny tekst dla drukarni"
              className={`rounded-lg px-2.5 py-1 font-bold transition ${
                profile === "print" ? "bg-white text-[#284c42] shadow-xs" : "text-white/70 hover:text-white"
              }`}
            >
              Print / Druk
            </button>
          </div>

          {/* Browser Print Button */}
          <button
            type="button"
            onClick={handlePrint}
            title="Open browser print dialog"
            className="flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3.5 py-1.5 font-bold text-white transition hover:bg-white/20"
          >
            <span>🖨</span> Print / PDF
          </button>

          {/* Playwright High-Res PDF Export */}
          <button
            type="button"
            onClick={handleExportPdf}
            disabled={isExportingPdf}
            className="flex items-center gap-1.5 rounded-full bg-[#d99d67] px-4 py-1.5 font-bold text-[#1d241d] shadow-sm transition hover:bg-white disabled:opacity-50"
          >
            {isExportingPdf ? (
              <>
                <svg className="h-3.5 w-3.5 animate-spin" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                </svg>
                Compiling PDF…
              </>
            ) : (
              <>
                <span>⚡</span> Download PDF
              </>
            )}
          </button>
        </div>
      </header>

      {exportMessage && (
        <div className="print:hidden bg-[#d99d67] px-4 py-2 text-center text-xs font-bold text-[#1d241d]">
          {exportMessage}
        </div>
      )}

      {/* Book pages — the same layout, pagination and folios as the PDF */}
      <main className="mx-auto flex flex-col items-center gap-10 px-4 py-8 sm:px-6 print:m-0 print:gap-0 print:p-0">
        <style
          dangerouslySetInnerHTML={{
            __html: `
          @media print {
            @page {
              size: ${pageSize.width}mm ${pageSize.height}mm;
              margin: 0;
            }
            body {
              background: #ffffff !important;
              margin: 0 !important;
            }
            .book-page {
              margin: 0 !important;
              box-shadow: none !important;
              break-after: page;
            }
          }
        `,
          }}
        />

        {/* 1. COVER — no folio, as in print */}
        <div
          className="book-page relative shrink-0 overflow-hidden shadow-2xl"
          style={{
            width: `${pageSize.width}mm`,
            height: `${pageSize.height}mm`,
            background: coverImage ? undefined : "#f7f3eb",
          }}
        >
          {coverImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={coverImage} alt="Okładka" className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full flex-col justify-between border-[12px] border-[#b15636] p-16 text-center text-[#1d241d]">
              <p className="font-sans text-xs font-bold tracking-[0.25em] text-[#b15636] uppercase">
                EDYCJA BOOK FORGE
              </p>
              <div>
                <h1 className="font-serif text-5xl font-bold tracking-tight">{bookTitle}</h1>
                <p className="mt-4 text-xl text-[#52604e]">Rękopis</p>
              </div>
              <div>
                <p className="font-serif text-lg italic">{bookAuthor || "Anonimowy Autor"}</p>
                <p className="mt-2 text-xs tracking-widest text-[#52604e] uppercase">
                  {layout.format.toUpperCase()} · MANUSKRYPT
                </p>
              </div>
            </div>
          )}
        </div>

        {/* 2. TITLE PAGE */}
        <PageSheet layout={layout} pageNumber={FRONT_MATTER_PAGES} className="shadow-2xl">
          <div
            className={`flex h-full flex-col items-center justify-center text-center text-[#1d241d] ${
              { serif: "font-book-serif", sans: "font-book-sans", mono: "font-book-mono" }[fontFamily]
            }`}
            style={{ fontSize: `${fontSize}pt`, lineHeight: layout.lineHeight }}
          >
            <h1 className="text-4xl font-bold tracking-tight">{bookTitle}</h1>
            <p className="mt-6 text-xl text-[#52604e]">{bookAuthor || "Anonimowy Autor"}</p>
          </div>
        </PageSheet>

        {/* 3. TABLE OF CONTENTS — one continuous flow, as printed */}
        <PagedFlow
          layout={layout}
          className="toc-flow"
          startPage={FRONT_MATTER_PAGES + 1}
          textColor="#1d241d"
          sheetClassName="shadow-2xl"
        >
          <TocFlowContent
            segments={tocSegments}
            autoEntries={mapChapters.map((chapter) => ({
              id: chapter.id,
              title: chapter.tocTitle,
              subtitle: chapter.subtitle,
              kind: chapter.kind,
              inPart: chapter.inPart,
            }))}
            pageNumbers={pageMap?.chapterStart ?? {}}
          />
        </PagedFlow>

        {/* 4. CHAPTERS — each on a fresh page (blank page first for recto / verso) */}
        {mapChapters.map((chapter) => {
          const start = pageMap?.chapterStart[chapter.id] ?? null;
          return (
            <div key={chapter.id} id={`chapter-${chapter.id}`} className="contents">
              {pageMap?.blankBefore[chapter.id] && start !== null && (
                <PageSheet layout={layout} pageNumber={start - 1} className="shadow-2xl" />
              )}
              <PagedFlow
                layout={layout}
                startPage={start}
                textColor="#1d241d"
                sheetClassName="shadow-2xl"
              >
                <ManuscriptFlowContent
                  kind={chapter.kind}
                  title={chapter.title}
                  subtitle={chapter.subtitle}
                  eyebrow={chapter.eyebrow}
                  content={chapter.content}
                />
              </PagedFlow>
            </div>
          );
        })}

        {/* 5. BACK COVER — full-bleed, no folio, as in print */}
        {backCoverImage && (
          <div
            className="book-page relative shrink-0 overflow-hidden shadow-2xl"
            style={{
              width: `${pageSize.width}mm`,
              height: `${pageSize.height}mm`,
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={backCoverImage}
              alt="Tył okładki"
              className="h-full w-full object-cover"
            />
          </div>
        )}

        {measurers}
      </main>
    </div>
  );
}
