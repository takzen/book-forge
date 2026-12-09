import { notFound } from "next/navigation";
import { BookPreview } from "@/components/preview/book-preview";
import { getBook, getBookSettings, listChapters } from "@/lib/books";
import { buildPageLayout } from "@/lib/page-layout";

export const dynamic = "force-dynamic";

type PreviewPageProps = {
  params: Promise<{ bookId: string }>;
};

export default async function BookPreviewPage({ params }: PreviewPageProps) {
  const { bookId } = await params;
  const book = getBook(bookId);

  if (!book) {
    notFound();
  }

  const chapters = listChapters(bookId);
  const settings = getBookSettings(bookId);

  return (
    <BookPreview
      bookId={bookId}
      bookTitle={book.title}
      bookAuthor={book.author}
      coverImage={book.coverImage}
      backCoverImage={book.backCoverImage}
      chapters={chapters}
      layout={buildPageLayout(book.format, settings)}
    />
  );
}
