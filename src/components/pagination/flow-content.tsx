import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { stripDuplicateTitleHeading } from "@/lib/chapters";

/*
 * What actually lands on the book's pages. The print layout, the chapter editor
 * and the book preview all render these same components, so the text the
 * editor paginates is exactly the text the PDF paginates.
 *
 * No hooks here: these render inside server components (the print page) as well
 * as client ones.
 */

export function ChapterFlowContent({
  title,
  subtitle,
  eyebrow,
  content,
}: {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  content: string;
}) {
  const cleanSubtitle = subtitle?.trim();
  const cleanEyebrow = eyebrow?.trim();
  const bodyContent = stripDuplicateTitleHeading(title, content);

  return (
    <>
      <div className="chapter-opening">
        {cleanEyebrow && <p className="chapter-eyebrow">{cleanEyebrow}</p>}
        <h2 className="text-3xl font-bold">{title}</h2>
        {cleanSubtitle && <p className="chapter-subtitle">{cleanSubtitle}</p>}
      </div>
      <ReactMarkdown remarkPlugins={[remarkGfm]}>{bodyContent}</ReactMarkdown>
    </>
  );
}

export function PartFlowContent({
  title,
  subtitle,
  eyebrow,
  content,
}: {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  content: string;
}) {
  const cleanSubtitle = subtitle?.trim();
  const cleanEyebrow = eyebrow?.trim();
  const hasBody = content.trim().length > 0;

  return (
    <>
      <div className={`part-opening ${hasBody ? "part-opening--with-body" : ""}`}>
        {cleanEyebrow && <p className="part-eyebrow">{cleanEyebrow}</p>}
        <h1 className="part-title">{title}</h1>
        {cleanSubtitle && <p className="part-subtitle">{cleanSubtitle}</p>}
        <div className="part-ornament" aria-hidden="true" />
      </div>
      {hasBody && (
        <div className="part-body">
          <ReactMarkdown remarkPlugins={[remarkGfm]}>{content}</ReactMarkdown>
        </div>
      )}
    </>
  );
}

export function ManuscriptFlowContent({
  kind = "chapter",
  title,
  subtitle,
  eyebrow,
  content,
}: {
  kind?: "part" | "chapter";
  title: string;
  subtitle?: string;
  eyebrow?: string;
  content: string;
}) {
  if (kind === "part") {
    return (
      <PartFlowContent
        title={title}
        subtitle={subtitle}
        eyebrow={eyebrow}
        content={content}
      />
    );
  }
  return (
    <ChapterFlowContent
      title={title}
      subtitle={subtitle}
      eyebrow={eyebrow}
      content={content}
    />
  );
}

export type TocSegment = { id: string; content: string };
export type TocEntry = {
  id: string;
  title: string;
  subtitle?: string;
  kind?: "part" | "chapter";
  inPart?: boolean;
};

/**
 * The table of contents as one continuous flow.
 *
 * Hand-written contents chapters are printed back to back, each marked as a
 * segment so its starting page can be looked up. They used to be forced onto a
 * page each, with an extra "Spis treści" heading printed above every one —
 * which produced near-empty pages and a repeated title six times over.
 */
export function TocFlowContent({
  segments,
  autoEntries,
  pageNumbers,
}: {
  segments: TocSegment[];
  /** Used when the book has no hand-written contents chapters. */
  autoEntries: TocEntry[];
  /** Page per entry id, for the generated list. */
  pageNumbers?: Record<string, number | undefined>;
}) {
  if (segments.length > 0) {
    return (
      <>
        {segments.map((segment) => (
          <div key={segment.id} data-segment={segment.id} className="toc-segment">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{segment.content}</ReactMarkdown>
          </div>
        ))}
      </>
    );
  }

  return (
    <>
      <h2 className="mb-8 text-3xl font-bold">Spis treści</h2>
      <ul className="toc-list">
        {autoEntries.map((entry) => {
          const isPart = entry.kind === "part";
          const entryClass = isPart
            ? "toc-entry toc-entry--part"
            : entry.inPart
              ? "toc-entry toc-entry--indented"
              : "toc-entry";

          return (
            <li key={entry.id} className={entryClass}>
              <span className={isPart ? "font-bold" : "font-medium"}>{entry.title}</span>
              <span className="toc-leader" />
              {/*
                Without a page map (i.e. while measuring) a placeholder of
                typical width stands in, so the measured lines match the final ones.
              */}
              <span className="toc-page-number">
                {pageNumbers ? (pageNumbers[entry.id] ?? "") : "000"}
              </span>
            </li>
          );
        })}
      </ul>
    </>
  );
}
