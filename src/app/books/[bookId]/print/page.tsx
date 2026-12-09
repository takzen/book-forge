import { notFound } from "next/navigation";
import { ManuscriptFlowContent } from "@/components/pagination/flow-content";
import { PrintTableOfContents } from "@/components/pagination/print-pagination";
import { getBook, getBookSettings, listChapters } from "@/lib/books";
import { annotateManuscript } from "@/lib/chapters";
import {
  BOOK_FONT_CLASSES,
  FOLIO_FONT_STACKS,
  PAGE_SIZES_MM,
  buildPageLayout,
} from "@/lib/page-layout";

export const dynamic = "force-dynamic";

type PrintPageProps = {
  params: Promise<{ bookId: string }>;
  searchParams: Promise<{ font?: string; size?: string; profile?: string }>;
};

export default async function BookPrintPage({ params, searchParams }: PrintPageProps) {
  const { bookId } = await params;
  const query = await searchParams;
  const book = getBook(bookId);

  if (!book) {
    notFound();
  }

  const settings = getBookSettings(bookId);
  const chapters = listChapters(bookId);
  const annotated = annotateManuscript(chapters);
  const tocChapters = annotated.filter((entry) => entry.kind === "toc").map((entry) => entry.item);
  const regularEntries = annotated.filter((entry) => entry.kind !== "toc");

  // Saved book settings are the baseline; the query string lets the preview
  // screen try a different font or size without saving first.
  const layout = buildPageLayout(book.format, settings, {
    fontFamily: query.font,
    fontSizePt: query.size ? Number(query.size) : undefined,
  });
  const pageSize = PAGE_SIZES_MM[layout.format];
  const fontClass = BOOK_FONT_CLASSES[layout.fontFamily];

  const isPrintProfile = query.profile === "print";

  // A print-shop profile drops the warm paper tint and pushes the text to near
  // black, so nothing is laid down as a light ink wash on real paper.
  const bodyColor = isPrintProfile ? "#000000" : "#1d241d";
  const mutedColor = isPrintProfile ? "#3a3a3a" : "#52604e";
  const coverBackground = isPrintProfile ? "#ffffff" : "#f7f3eb";

  const { marginTopMm, marginBottomMm, marginSideMm } = layout;

  // Exact printable height. The title page used to be sized with `100vh`, which
  // in a headless render is the browser viewport (720px), not the page box — it
  // overflowed and pushed a blank page into every export.
  const contentHeightMm = pageSize.height - marginTopMm - marginBottomMm;

  // "recto" starts each chapter on a right-hand page, "verso" on a left-hand
  // one; Chromium implements these as `break-before: right | left`.
  const chapterBreak =
    layout.chapterStart === "recto" ? "right" : layout.chapterStart === "verso" ? "left" : "page";
  // `page-break-before` is the legacy alias of `break-before` and would reset it
  // if it were emitted as a blanket `always` alongside `left` / `right`.
  const legacyChapterBreak = chapterBreak === "page" ? "always" : chapterBreak;

  const chapterTitles = regularEntries.map((entry) => ({
    id: entry.item.id,
    title: entry.item.title.trim() || entry.autoLabel || "Bez tytułu",
    subtitle: entry.item.subtitle ?? "",
    content: entry.item.content,
    kind: (entry.kind === "part" ? "part" : "chapter") as "part" | "chapter",
    eyebrow: entry.eyebrow,
    tocTitle: entry.tocTitle,
    inPart: entry.parentPartId !== null,
  }));

  return (
    <div
      className={`bg-white ${fontClass}`}
      style={{ fontSize: `${layout.fontSizePt}pt`, color: bodyColor, lineHeight: layout.lineHeight }}
    >
      <style
        dangerouslySetInnerHTML={{
          __html: `
        @page {
          size: ${pageSize.width}mm ${pageSize.height}mm;
          margin: ${marginTopMm}mm ${marginSideMm}mm ${marginBottomMm}mm ${marginSideMm}mm;
          @bottom-center {
            content: counter(page);
            font-size: 9pt;
            color: ${isPrintProfile ? "#000000" : "#8c9785"};
            font-family: ${FOLIO_FONT_STACKS[layout.fontFamily]};
          }
        }
        @page :first {
          margin: 0;
          @bottom-center { content: none; }
        }
        @page backcover {
          margin: 0;
          @bottom-center { content: none; }
        }
        html, body {
          background: #ffffff !important;
          margin: 0 !important;
          padding: 0 !important;
        }
        @media print {
          [data-measure-host] { display: none !important; }
        }
        .cover-page {
          width: ${pageSize.width}mm;
          height: ${pageSize.height}mm;
          overflow: hidden;
          background: ${coverBackground};
          break-after: page;
          page-break-after: always;
        }
        .back-cover-page {
          page: backcover;
          width: ${pageSize.width}mm;
          height: ${pageSize.height}mm;
          overflow: hidden;
          break-before: page;
          page-break-before: always;
        }
        /* Sized against the real page box so it occupies exactly one page. */
        .front-matter-page {
          height: ${contentHeightMm}mm;
          display: flex;
          flex-direction: column;
          justify-content: center;
          align-items: center;
          break-before: page;
          page-break-before: always;
          break-after: page;
          page-break-after: always;
        }
        /* The contents flow as one block, starting on a fresh page. */
        .toc-page {
          break-before: page;
          page-break-before: always;
        }
        .chapter-content {
          break-before: ${chapterBreak};
          page-break-before: ${legacyChapterBreak};
        }
      `,
        }}
      />

      {/* 1. COVER */}
      <section className="cover-page">
        {book.coverImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={book.coverImage} alt="" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full flex-col justify-between border-[12px] border-[#b15636] p-16 text-center">
            <p className="font-sans text-xs font-bold tracking-[0.25em] text-[#b15636] uppercase">
              EDYCJA BOOK FORGE
            </p>
            <div>
              <h1 className="font-serif text-5xl font-bold tracking-tight">{book.title}</h1>
              <p className="mt-4 text-xl" style={{ color: mutedColor }}>
                Rękopis
              </p>
            </div>
            <div>
              <p className="font-serif text-lg italic">{book.author || "Anonimowy Autor"}</p>
              <p className="mt-2 text-xs tracking-widest uppercase" style={{ color: mutedColor }}>
                {book.format.toUpperCase()} · MANUSKRYPT
              </p>
            </div>
          </div>
        )}
      </section>

      {/* 2. TITLE PAGE */}
      <section className="front-matter-page text-center">
        <h1 className="text-4xl font-bold tracking-tight">{book.title}</h1>
        <p className="mt-6 text-xl" style={{ color: mutedColor }}>
          {book.author || "Anonimowy Autor"}
        </p>
      </section>

      {/* 3. TABLE OF CONTENTS — numbered from the measured layout */}
      <PrintTableOfContents
        layout={layout}
        fontClass={fontClass}
        tocSegments={tocChapters.map((chapter) => ({ id: chapter.id, content: chapter.content }))}
        chapters={chapterTitles}
      />

      {/* 4. PARTS & CHAPTERS */}
      {chapterTitles.map((chapter) => (
        <section key={chapter.id} className={`chapter-content book-prose ${fontClass}`}>
          <ManuscriptFlowContent
            kind={chapter.kind}
            title={chapter.title}
            subtitle={chapter.subtitle}
            eyebrow={chapter.eyebrow}
            content={chapter.content}
          />
        </section>
      ))}

      {/* 5. BACK COVER */}
      {book.backCoverImage && (
        <section className="back-cover-page">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={book.backCoverImage} alt="" className="h-full w-full object-cover" />
        </section>
      )}
    </div>
  );
}
