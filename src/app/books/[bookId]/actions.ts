"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  type BookSettingsInput,
  createChapter,
  createPart,
  createTocChapter,
  extractPartFromChapter,
  generateTocMarkdown,
  deleteBook,
  deleteChapter,
  getBook,
  reorderChapters,
  updateBook,
  updateBookSettings,
  updateChapter,
  updateChapterType,
} from "@/lib/books";

export async function createChapterAction(formData: FormData) {
  const bookId = String(formData.get("bookId") ?? "");
  const afterPartId = String(formData.get("afterPartId") ?? "").trim() || undefined;
  const rawType = String(formData.get("type") ?? "").trim();
  const type = rawType === "section" ? "section" : undefined;

  if (!bookId || !getBook(bookId)) {
    redirect("/dashboard");
  }

  const chapterId = createChapter(bookId, { afterPartId, type });
  revalidatePath(`/books/${bookId}`);
  redirect(`/books/${bookId}?chapter=${chapterId}`);
}

export async function createPartAction(formData: FormData) {
  const bookId = String(formData.get("bookId") ?? "");
  const title = String(formData.get("title") ?? "").trim().slice(0, 180);
  const subtitle = String(formData.get("subtitle") ?? "").trim().slice(0, 240);
  const beforeChapterId = String(formData.get("beforeChapterId") ?? "").trim() || undefined;
  const position = String(formData.get("position") ?? "").trim();

  if (!bookId || !getBook(bookId)) {
    redirect("/dashboard");
  }

  let resolvedBeforeId = beforeChapterId;
  let atStart = false;
  if (position === "start") {
    atStart = true;
    resolvedBeforeId = undefined;
  } else if (position === "end") {
    resolvedBeforeId = undefined;
  } else if (position.startsWith("before:")) {
    resolvedBeforeId = position.slice("before:".length);
  }

  const partId = createPart(bookId, {
    title: title || undefined,
    subtitle: subtitle || undefined,
    beforeChapterId: resolvedBeforeId,
    atStart,
  });
  revalidatePath(`/books/${bookId}`);
  revalidatePath(`/books/${bookId}/preview`);
  redirect(`/books/${bookId}?chapter=${partId}`);
}

export async function extractPartFromChapterAction(bookId: string, chapterId: string) {
  if (!bookId || !chapterId || !getBook(bookId)) {
    return { success: false as const };
  }

  const result = extractPartFromChapter(bookId, chapterId);
  if (!result) {
    return { success: false as const };
  }

  revalidatePath(`/books/${bookId}`);
  revalidatePath(`/books/${bookId}/preview`);
  return {
    success: true as const,
    partId: result.partId,
    remainingContent: result.remainingContent,
  };
}

export async function changeChapterTypeAction(
  bookId: string,
  chapterId: string,
  nextType: "chapter" | "part" | "section"
) {
  if (!bookId || !chapterId || !getBook(bookId)) {
    return { success: false };
  }

  updateChapterType(bookId, chapterId, nextType);
  revalidatePath(`/books/${bookId}`);
  revalidatePath(`/books/${bookId}/preview`);
  return { success: true };
}

export async function createTocChapterAction(formData: FormData) {
  const bookId = String(formData.get("bookId") ?? "");

  if (!bookId || !getBook(bookId)) {
    redirect("/dashboard");
  }

  const chapterId = createTocChapter(bookId);
  revalidatePath(`/books/${bookId}`);
  redirect(`/books/${bookId}?chapter=${chapterId}`);
}

export async function refreshTocContentAction(bookId: string, chapterId?: string) {
  if (!bookId || !getBook(bookId)) {
    return { success: false, content: "" };
  }

  const content = generateTocMarkdown(bookId, chapterId);
  return { success: true, content };
}

export async function deleteChapterAction(
  bookIdOrFormData: string | FormData,
  chapterIdArg?: string
) {
  let bookId = "";
  let chapterId = "";

  if (typeof bookIdOrFormData === "string") {
    bookId = bookIdOrFormData;
    chapterId = chapterIdArg ?? "";
  } else {
    bookId = String(bookIdOrFormData.get("bookId") ?? "");
    chapterId = String(bookIdOrFormData.get("chapterId") ?? "");
  }

  if (!bookId || !chapterId) {
    redirect("/dashboard");
  }

  deleteChapter(bookId, chapterId);
  revalidatePath(`/books/${bookId}`);
  redirect(`/books/${bookId}`);
}

export async function reorderChaptersAction(
  bookIdOrFormData: string | FormData,
  orderedIdsArg?: string[]
) {
  let bookId = "";
  let orderedIds: string[] = [];

  if (typeof bookIdOrFormData === "string") {
    bookId = bookIdOrFormData;
    orderedIds = orderedIdsArg ?? [];
  } else {
    bookId = String(bookIdOrFormData.get("bookId") ?? "");
    const orderedIdsRaw = String(bookIdOrFormData.get("orderedIds") ?? "");
    orderedIds = orderedIdsRaw.split(",").filter(Boolean);
  }

  if (!bookId || !orderedIds.length) {
    return { success: false };
  }

  reorderChapters(bookId, orderedIds);
  revalidatePath(`/books/${bookId}`);
  return { success: true };
}

export async function autosaveChapterAction(
  inputOrFormData:
    | { bookId: string; chapterId: string; title: string; subtitle?: string; content: string }
    | FormData
) {
  let bookId = "";
  let chapterId = "";
  let title = "";
  let subtitle: string | undefined;
  let content = "";

  if ("get" in inputOrFormData) {
    bookId = String(inputOrFormData.get("bookId") ?? "");
    chapterId = String(inputOrFormData.get("chapterId") ?? "");
    title = String(inputOrFormData.get("title") ?? "").trim();
    const rawSubtitle = inputOrFormData.get("subtitle");
    subtitle = rawSubtitle !== null ? String(rawSubtitle).trim() : undefined;
    content = String(inputOrFormData.get("content") ?? "");
  } else {
    bookId = inputOrFormData.bookId;
    chapterId = inputOrFormData.chapterId;
    title = inputOrFormData.title.trim();
    subtitle = inputOrFormData.subtitle !== undefined ? inputOrFormData.subtitle.trim() : undefined;
    content = inputOrFormData.content;
  }

  if (
    !bookId ||
    !chapterId ||
    !title ||
    title.length > 180 ||
    (subtitle !== undefined && subtitle.length > 240) ||
    content.length > 1_000_000
  ) {
    return { success: false, error: "Invalid content length or empty title" };
  }

  updateChapter({ bookId, chapterId, title, subtitle, content });
  revalidatePath(`/books/${bookId}`);
  revalidatePath(`/books/${bookId}/preview`);
  return { success: true };
}

export async function updateBookDetailsAction({
  id,
  title,
  author,
  format,
}: {
  id: string;
  title: string;
  author: string;
  format: "a5" | "a4" | "six-by-nine";
}) {
  if (!id || !title.trim() || title.length > 160 || author.length > 120) {
    return { success: false, error: "Invalid title or author" };
  }

  updateBook({ id, title: title.trim(), author: author.trim(), format });
  revalidatePath(`/books/${id}`);
  revalidatePath("/dashboard");
  return { success: true };
}

export async function updateBookSettingsAction(
  bookId: string,
  settings: BookSettingsInput
) {
  if (!bookId || !getBook(bookId)) {
    return { success: false, error: "Invalid book ID" };
  }

  // Values are validated and clamped inside updateBookSettings.
  updateBookSettings(bookId, settings);
  revalidatePath(`/books/${bookId}`);
  revalidatePath(`/books/${bookId}/preview`);
  return { success: true };
}

export async function deleteBookFromWorkspaceAction(bookId: string) {
  if (!bookId) {
    redirect("/dashboard");
  }

  await deleteBook(bookId);
  revalidatePath("/dashboard");
  redirect("/dashboard");
}

export async function saveCoverDesignAction({
  bookId,
  coverDesign,
  coverImage,
  backCoverImage,
}: {
  bookId: string;
  coverDesign?: string;
  coverImage?: string;
  backCoverImage?: string;
}) {
  if (!bookId) {
    return { success: false, error: "Invalid book ID" };
  }

  const { updateBookCover } = await import("@/lib/books");
  updateBookCover({ id: bookId, coverDesign, coverImage, backCoverImage });
  revalidatePath(`/books/${bookId}`);
  revalidatePath(`/books/${bookId}/cover`);
  revalidatePath(`/books/${bookId}/preview`);
  revalidatePath(`/books/${bookId}/print`);
  return { success: true };
}

export async function saveBackCoverImageAction(bookId: string, backCoverImage: string) {
  if (!bookId || !getBook(bookId)) {
    return { success: false, error: "Invalid book ID" };
  }

  const { updateBookCover } = await import("@/lib/books");
  updateBookCover({ id: bookId, backCoverImage });
  revalidatePath(`/books/${bookId}`);
  revalidatePath(`/books/${bookId}/cover`);
  revalidatePath(`/books/${bookId}/preview`);
  revalidatePath(`/books/${bookId}/print`);
  return { success: true };
}

export async function duplicateBookFromWorkspaceAction(bookId: string) {
  if (!bookId) {
    redirect("/dashboard");
  }

  const { duplicateBook } = await import("@/lib/books");
  const newId = await duplicateBook(bookId);
  revalidatePath("/dashboard");
  redirect(`/books/${newId}`);
}
