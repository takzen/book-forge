import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  bindPolishOrphans,
  formatEditorialNotesForPreview,
  stripDuplicateTitleHeading,
  stripEditorialNotes,
} from "@/lib/chapters";

/*
 * What actually lands on the book's pages. The print layout, the chapter editor
 * and the book preview all render these same components, so the text the
 * editor paginates is exactly the text the PDF paginates.
 *
 * No hooks here: these render inside server components (the print page) as well
 * as client ones.
 */

const NOTE_COMPONENTS: Components = {
  a({ href, children, ...props }) {
    if (href?.startsWith("#editorial-note-")) {
      return (
        <span className="editorial-note-chip" title="Uwaga robocza (niewidoczna w podglądzie książki i PDF)">
          <span className="editorial-note-icon" aria-hidden="true">
            📌
          </span>
          {children}
        </span>
      );
    }
    return (
      <a href={href} {...props}>
        {children}
      </a>
    );
  },
};

function prepareMarkdownBody(content: string, showNotes: boolean): string {
  const prepared = showNotes
    ? formatEditorialNotesForPreview(content)
    : stripEditorialNotes(content);
  return bindPolishOrphans(prepared);
}

export function ChapterFlowContent({
  title,
  subtitle,
  eyebrow,
  content,
  showNotes = false,
}: {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  content: string;
  showNotes?: boolean;
}) {
  const cleanSubtitle = subtitle?.trim();
  const cleanEyebrow = eyebrow?.trim();
  const bodyContent = prepareMarkdownBody(
    stripDuplicateTitleHeading(title, content),
    showNotes
  );

  return (
    <>
      <div className="chapter-opening">
        {cleanEyebrow && <p className="chapter-eyebrow">{cleanEyebrow}</p>}
        <h2 className="text-3xl font-bold">{title}</h2>
        {cleanSubtitle && <p className="chapter-subtitle">{cleanSubtitle}</p>}
      </div>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={showNotes ? NOTE_COMPONENTS : undefined}
      >
        {bodyContent}
      </ReactMarkdown>
    </>
  );
}

export function PartFlowContent({
  title,
  subtitle,
  eyebrow,
  content,
  showNotes = false,
}: {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  content: string;
  showNotes?: boolean;
}) {
  const cleanSubtitle = subtitle?.trim();
  const cleanEyebrow = eyebrow?.trim();
  const bodyContent = prepareMarkdownBody(content, showNotes);
  const hasBody = bodyContent.trim().length > 0;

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
          <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            components={showNotes ? NOTE_COMPONENTS : undefined}
          >
            {bodyContent}
          </ReactMarkdown>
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
  showNotes = false,
}: {
  kind?: "part" | "chapter";
  title: string;
  subtitle?: string;
  eyebrow?: string;
  content: string;
  showNotes?: boolean;
}) {
  if (kind === "part") {
    return (
      <PartFlowContent
        title={title}
        subtitle={subtitle}
        eyebrow={eyebrow}
        content={content}
        showNotes={showNotes}
      />
    );
  }
  return (
    <ChapterFlowContent
      title={title}
      subtitle={subtitle}
      eyebrow={eyebrow}
      content={content}
      showNotes={showNotes}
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
  showNotes = false,
}: {
  segments: TocSegment[];
  /** Used when the book has no hand-written contents chapters. */
  autoEntries: TocEntry[];
  /** Page per entry id, for the generated list. */
  pageNumbers?: Record<string, number | undefined>;
  showNotes?: boolean;
}) {
  if (segments.length > 0) {
    return (
      <>
        {segments.map((segment) => (
          <div key={segment.id} data-segment={segment.id} className="toc-segment">
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={showNotes ? NOTE_COMPONENTS : undefined}
            >
              {prepareMarkdownBody(segment.content, showNotes)}
            </ReactMarkdown>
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
