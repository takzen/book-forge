"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { saveBackCoverImageAction, saveCoverDesignAction } from "@/app/books/[bookId]/actions";
import { toFilenameStem } from "@/lib/filename";
import {
  COVER_REFERENCE_WIDTH,
  CoverArtwork,
  type CoverDesignState,
  type CoverElement,
  DEFAULT_PADDING,
  coverBackgroundStyle,
  elementBackground,
  getCoverAspect,
} from "@/components/cover/cover-artwork";
import {
  AnglePicker,
  ColorRow,
  FillSwatch,
  InspectorSection,
  Segmented,
  SliderRow,
} from "@/components/cover/cover-controls";

export type { CoverDesignState, CoverElement };

type CoverDesignerProps = {
  bookId: string;
  bookTitle: string;
  bookAuthor: string;
  bookFormat: string;
  initialDesign?: string;
  coverImage?: string;
  backCoverImage?: string;
};

const DEFAULT_TEMPLATES = [
  {
    name: "Classic Minimalist",
    description: "Szeryfowa typografia, ciepłe kremowe tło i delikatna ramka",
    build: (title: string, author: string): CoverDesignState => ({
      backgroundType: "color",
      backgroundColor: "#f7f3eb",
      backgroundGradient: "",
      backgroundImageUrl: "",
      hasBorder: true,
      borderColor: "#b15636",
      borderMargin: 24,
      borderWidth: 2,
      elements: [
        {
          id: "sub-1",
          type: "text",
          content: "A NOVEL",
          x: 10,
          y: 20,
          width: 80,
          fontSize: 12,
          fontFamily: "sans",
          fontWeight: "bold",
          fontStyle: "normal",
          textTransform: "uppercase",
          textAlign: "center",
          color: "#8c533e",
          letterSpacing: 4,
          zIndex: 1,
        },
        {
          id: "title-1",
          type: "text",
          content: title || "Book Title",
          x: 10,
          y: 35,
          width: 80,
          fontSize: 36,
          fontFamily: "serif",
          fontWeight: "bold",
          fontStyle: "normal",
          textTransform: "none",
          textAlign: "center",
          color: "#1d241d",
          letterSpacing: -0.5,
          zIndex: 2,
        },
        {
          id: "author-1",
          type: "text",
          content: author || "Author Name",
          x: 10,
          y: 82,
          width: 80,
          fontSize: 15,
          fontFamily: "serif",
          fontWeight: "normal",
          fontStyle: "italic",
          textTransform: "none",
          textAlign: "center",
          color: "#465243",
          letterSpacing: 2,
          zIndex: 3,
        },
      ],
    }),
  },
  {
    name: "Modern Emerald",
    description: "Głęboki zielony gradient ze złotą i kremową typografią",
    build: (title: string, author: string): CoverDesignState => ({
      backgroundType: "gradient",
      backgroundColor: "#162822",
      backgroundGradient: "linear-gradient(145deg, #10211c 0%, #1e382f 50%, #10241e 100%)",
      backgroundImageUrl: "",
      hasBorder: false,
      borderColor: "#d99d67",
      borderMargin: 20,
      borderWidth: 1,
      elements: [
        {
          id: "tag-1",
          type: "text",
          content: "FIRST EDITION",
          x: 12,
          y: 16,
          width: 76,
          fontSize: 10,
          fontFamily: "sans",
          fontWeight: "bold",
          fontStyle: "normal",
          textTransform: "uppercase",
          textAlign: "left",
          color: "#d99d67",
          letterSpacing: 3,
          zIndex: 1,
        },
        {
          id: "title-1",
          type: "text",
          content: title || "Book Title",
          x: 12,
          y: 28,
          width: 76,
          fontSize: 42,
          fontFamily: "sans",
          fontWeight: "bold",
          fontStyle: "normal",
          textTransform: "none",
          textAlign: "left",
          color: "#f8f1dd",
          letterSpacing: -1,
          zIndex: 2,
        },
        {
          id: "author-1",
          type: "text",
          content: author ? `BY ${author.toUpperCase()}` : "BY AUTHOR",
          x: 12,
          y: 84,
          width: 76,
          fontSize: 13,
          fontFamily: "sans",
          fontWeight: "bold",
          fontStyle: "normal",
          textTransform: "uppercase",
          textAlign: "left",
          color: "#9cb69e",
          letterSpacing: 2,
          zIndex: 3,
        },
      ],
    }),
  },
  {
    name: "Midnight Indigo",
    description: "Ciemny motyw z wyśrodkowanym szeryfowym tytułem",
    build: (title: string, author: string): CoverDesignState => ({
      backgroundType: "gradient",
      backgroundColor: "#141724",
      backgroundGradient: "linear-gradient(180deg, #1a1e30 0%, #0d0f17 100%)",
      backgroundImageUrl: "",
      hasBorder: true,
      borderColor: "#3b4468",
      borderMargin: 20,
      borderWidth: 1,
      elements: [
        {
          id: "title-1",
          type: "text",
          content: title || "Book Title",
          x: 10,
          y: 40,
          width: 80,
          fontSize: 34,
          fontFamily: "serif",
          fontWeight: "bold",
          fontStyle: "normal",
          textTransform: "none",
          textAlign: "center",
          color: "#ffffff",
          letterSpacing: 0,
          zIndex: 2,
        },
        {
          id: "author-1",
          type: "text",
          content: author || "Author Name",
          x: 10,
          y: 78,
          width: 80,
          fontSize: 14,
          fontFamily: "sans",
          fontWeight: "normal",
          fontStyle: "normal",
          textTransform: "uppercase",
          textAlign: "center",
          color: "#96a1cc",
          letterSpacing: 3,
          zIndex: 3,
        },
      ],
    }),
  },
  {
    name: "Terracotta Earth",
    description: "Ciepłe ziemiste barwy z mocnym tytułem i akcentem",
    build: (title: string, author: string): CoverDesignState => ({
      backgroundType: "color",
      backgroundColor: "#b15636",
      backgroundGradient: "",
      backgroundImageUrl: "",
      hasBorder: false,
      borderColor: "#f8f1dd",
      borderMargin: 20,
      borderWidth: 1,
      elements: [
        {
          id: "title-1",
          type: "text",
          content: title || "Book Title",
          x: 10,
          y: 30,
          width: 80,
          fontSize: 38,
          fontFamily: "serif",
          fontWeight: "bold",
          fontStyle: "normal",
          textTransform: "none",
          textAlign: "center",
          color: "#f8f1dd",
          letterSpacing: -0.5,
          zIndex: 2,
        },
        {
          id: "author-1",
          type: "text",
          content: author || "Author Name",
          x: 10,
          y: 75,
          width: 80,
          fontSize: 15,
          fontFamily: "sans",
          fontWeight: "bold",
          fontStyle: "normal",
          textTransform: "uppercase",
          textAlign: "center",
          color: "#284c42",
          backgroundColor: "#f8f1dd",
          letterSpacing: 2,
          borderRadius: 8,
          zIndex: 3,
        },
      ],
    }),
  },
];

export function CoverDesigner({
  bookId,
  bookTitle,
  bookAuthor,
  bookFormat,
  initialDesign,
  coverImage: initialCoverImage,
  backCoverImage: initialBackCoverImage,
}: CoverDesignerProps) {
  // Parse or initialize design state
  const [design, setDesign] = useState<CoverDesignState>(() => {
    if (initialDesign) {
      try {
        const parsed = JSON.parse(initialDesign);
        if (parsed && Array.isArray(parsed.elements)) {
          return parsed;
        }
      } catch {
        // Fallback
      }
    }
    return DEFAULT_TEMPLATES[0].build(bookTitle, bookAuthor);
  });

  // Default to selecting the first element so properties panel is immediately active
  const [selectedId, setSelectedId] = useState<string | null>(() => {
    try {
      if (initialDesign) {
        const parsed = JSON.parse(initialDesign);
        if (parsed?.elements?.[0]?.id) return parsed.elements[0].id;
      }
    } catch {}
    return "title-1";
  });
  const [isSaving, setIsSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [currentCoverUrl, setCurrentCoverUrl] = useState(initialCoverImage || "");
  const [backCoverUrl, setBackCoverUrl] = useState(initialBackCoverImage || "");
  const [uploadingBackCover, setUploadingBackCover] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [snapGuides, setSnapGuides] = useState<{ x: number[]; y: number[] }>({ x: [], y: [] });
  const [isDragging, setIsDragging] = useState(false);

  const canvasRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    elementId: string;
    startX: number;
    startY: number;
    elemStartX: number;
    elemStartY: number;
    elemWidth: number;
    elemHeight: number;
  } | null>(null);
  const pendingDragRef = useRef<{
    x: number;
    y: number;
    guides: { x: number[]; y: number[] };
  } | null>(null);
  const dragFrameRef = useRef<number | null>(null);

  const coverAspect = getCoverAspect(bookFormat);

  /**
   * The canvas is fluid up to 420px. Measuring it and scaling the artwork by
   * `width / COVER_REFERENCE_WIDTH` is what makes the preview match the export
   * at any window size — the export previously assumed a fixed 3.8x factor,
   * which only held when the canvas happened to be at its full width.
   */
  const [canvasWidth, setCanvasWidth] = useState(COVER_REFERENCE_WIDTH);
  const canvasScale = canvasWidth / COVER_REFERENCE_WIDTH;

  const selectedElement = design.elements.find((e) => e.id === selectedId);

  // Save design to database
  const saveDesign = useCallback(
    async (coverImgUrl?: string) => {
      setIsSaving(true);
      setSavedSuccess(false);
      try {
        const json = JSON.stringify(design);
        await saveCoverDesignAction({
          bookId,
          coverDesign: json,
          coverImage: coverImgUrl !== undefined ? coverImgUrl : currentCoverUrl,
        });
        setSavedSuccess(true);
        setTimeout(() => setSavedSuccess(false), 3000);
      } catch (err) {
        console.error(err);
      } finally {
        setIsSaving(false);
      }
    },
    [bookId, design, currentCoverUrl]
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const observer = new ResizeObserver(([entry]) => {
      const width = entry.contentRect.width;
      if (width > 0) {
        setCanvasWidth(width);
      }
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  // Global mousemove and mouseup listeners for bulletproof dragging
  useEffect(() => {
    if (!isDragging) return;

    function commitPendingDrag() {
      const pendingDrag = pendingDragRef.current;
      const activeDrag = dragRef.current;
      if (!pendingDrag || !activeDrag) return;

      pendingDragRef.current = null;
      setSnapGuides(pendingDrag.guides);
      setDesign((prev) => ({
        ...prev,
        elements: prev.elements.map((el) =>
          el.id === activeDrag.elementId
            ? { ...el, x: pendingDrag.x, y: pendingDrag.y, anchor: "top" }
            : el
        ),
      }));
    }

    function onMouseMove(e: MouseEvent) {
      if (!dragRef.current || !canvasRef.current) return;

      const rect = canvasRef.current.getBoundingClientRect();
      const deltaXPercent = ((e.clientX - dragRef.current.startX) / rect.width) * 100;
      const deltaYPercent = ((e.clientY - dragRef.current.startY) / rect.height) * 100;

      const elWidth = dragRef.current.elemWidth;
      let newX = dragRef.current.elemStartX + deltaXPercent;
      let newY = dragRef.current.elemStartY + deltaYPercent;

      // Clamp to canvas bounds
      newX = Math.max(0, Math.min(100 - elWidth, newX));
      newY = Math.max(0, Math.min(95, newY));

      // Snapping threshold
      const SNAP_THRESHOLD = 0.8;
      const activeGuidesX: number[] = [];
      const activeGuidesY: number[] = [];

      // Center snap target
      const centerSnapX = 50 - elWidth / 2;
      if (Math.abs(newX - centerSnapX) <= SNAP_THRESHOLD) {
        newX = centerSnapX;
        activeGuidesX.push(50);
      }

      // Vertical center snap target. y is the top edge, so account for the
      // element's actual height rather than snapping its top edge to 50%.
      const centerSnapY = 50 - dragRef.current.elemHeight / 2;
      if (Math.abs(newY - centerSnapY) <= SNAP_THRESHOLD) {
        newY = centerSnapY;
        activeGuidesY.push(50);
      }

      pendingDragRef.current = {
        x: Math.round(newX * 10) / 10,
        y: Math.round(newY * 10) / 10,
        guides: { x: activeGuidesX, y: activeGuidesY },
      };

      if (dragFrameRef.current === null) {
        dragFrameRef.current = window.requestAnimationFrame(() => {
          dragFrameRef.current = null;
          commitPendingDrag();
        });
      }
    }

    function onMouseUp() {
      if (dragFrameRef.current !== null) {
        window.cancelAnimationFrame(dragFrameRef.current);
        dragFrameRef.current = null;
      }
      commitPendingDrag();
      dragRef.current = null;
      setIsDragging(false);
      setSnapGuides({ x: [], y: [] });
    }

    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);

    return () => {
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
      if (dragFrameRef.current !== null) {
        window.cancelAnimationFrame(dragFrameRef.current);
        dragFrameRef.current = null;
      }
    };
  }, [isDragging]);

  // Dragging start logic
  function handleElementMouseDown(e: React.MouseEvent, elementId: string) {
    e.preventDefault();
    e.stopPropagation();
    setSelectedId(elementId);

    const elem = design.elements.find((el) => el.id === elementId);
    if (!elem || !canvasRef.current) return;

    const canvasRect = canvasRef.current.getBoundingClientRect();
    const elementRect = e.currentTarget.getBoundingClientRect();

    dragRef.current = {
      elementId,
      startX: e.clientX,
      startY: e.clientY,
      elemStartX: elem.x,
      // Measured rather than read from `elem.y`: a bottom-pinned element has
      // no meaningful stored top edge.
      elemStartY: ((elementRect.top - canvasRect.top) / canvasRect.height) * 100,
      elemWidth: elem.width,
      elemHeight: (elementRect.height / canvasRect.height) * 100,
    };
    setIsDragging(true);
  }

  // Update selected element property
  function updateSelected(updates: Partial<CoverElement>) {
    if (!selectedId) return;
    setDesign((prev) => ({
      ...prev,
      elements: prev.elements.map((el) => (el.id === selectedId ? { ...el, ...updates } : el)),
    }));
  }

  // Quick alignment helpers
  function centerHorizontally() {
    if (!selectedElement) return;
    const newX = Math.round(((100 - selectedElement.width) / 2) * 10) / 10;
    updateSelected({
      x: newX,
      textAlign: selectedElement.type === "text" ? "center" : selectedElement.textAlign,
    });
  }

  /** Rendered height of an element as a percentage of the cover. */
  function measureHeightPercent(elementId: string) {
    const canvas = canvasRef.current;
    const node = canvas?.querySelector<HTMLElement>(`[data-element-id="${elementId}"]`);
    if (!canvas || !node) return 0;
    return (node.getBoundingClientRect().height / canvas.getBoundingClientRect().height) * 100;
  }

  /** Rendered top edge of an element as a percentage of the cover. */
  function measureTopPercent(elementId: string) {
    const canvas = canvasRef.current;
    const node = canvas?.querySelector<HTMLElement>(`[data-element-id="${elementId}"]`);
    if (!canvas || !node) return 0;
    const canvasRect = canvas.getBoundingClientRect();
    return ((node.getBoundingClientRect().top - canvasRect.top) / canvasRect.height) * 100;
  }

  function centerVertically() {
    if (!selectedElement) return;
    // Used to set a fixed y of 45%, which only centred elements ~10% tall.
    const height = measureHeightPercent(selectedElement.id);
    updateSelected({ y: Math.round((50 - height / 2) * 10) / 10, anchor: "top" });
  }

  /** Puts the selected element beneath every other one, renumbering the stack. */
  function sendToBack(extra: Partial<CoverElement> = {}) {
    if (!selectedId) return;
    setDesign((prev) => {
      const others = prev.elements
        .filter((el) => el.id !== selectedId)
        .sort((a, b) => a.zIndex - b.zIndex);
      const target = prev.elements.find((el) => el.id === selectedId);
      if (!target) return prev;
      const order = [target, ...others];
      const zById = new Map(order.map((el, index) => [el.id, index + 1]));
      return {
        ...prev,
        elements: prev.elements.map((el) => ({
          ...el,
          ...(el.id === selectedId ? extra : {}),
          zIndex: zById.get(el.id) ?? el.zIndex,
        })),
      };
    });
  }

  function alignLeft() {
    if (!selectedElement) return;
    updateSelected({
      x: 10,
      textAlign: selectedElement.type === "text" ? "left" : selectedElement.textAlign,
    });
  }

  function alignRight() {
    if (!selectedElement) return;
    updateSelected({
      x: Math.max(0, 90 - selectedElement.width),
      textAlign: selectedElement.type === "text" ? "right" : selectedElement.textAlign,
    });
  }

  function duplicateSelected() {
    if (!selectedElement) return;
    const newId = `elem-${Date.now()}`;
    const maxZ = Math.max(...design.elements.map((e) => e.zIndex), 0);
    const duplicated: CoverElement = {
      ...selectedElement,
      id: newId,
      y: Math.min(90, selectedElement.y + 5),
      zIndex: maxZ + 1,
    };
    setDesign((prev) => ({
      ...prev,
      elements: [...prev.elements, duplicated],
    }));
    setSelectedId(newId);
  }

  function bringForward() {
    if (!selectedElement) return;
    const maxZ = Math.max(...design.elements.map((e) => e.zIndex), 0);
    updateSelected({ zIndex: maxZ + 1 });
  }

  function sendBackward() {
    sendToBack();
  }

  // Add new element. "shape" used to be part of this union but was never
  // offered by the UI and never rendered by either the canvas or the export.
  function addElement(type: "text" | "image") {
    const newId = `elem-${Date.now()}`;
    const maxZ = Math.max(...design.elements.map((e) => e.zIndex), 0);

    const newElem: CoverElement = {
      id: newId,
      type,
      content: type === "text" ? "New Text Line" : "",
      x: 15,
      y: 50,
      width: 70,
      fontSize: 20,
      fontFamily: "serif",
      fontWeight: "normal",
      fontStyle: "normal",
      textTransform: "none",
      textAlign: "center",
      color: design.backgroundType === "color" && design.backgroundColor === "#f7f3eb" ? "#1d241d" : "#ffffff",
      letterSpacing: 0,
      zIndex: maxZ + 1,
    };

    setDesign((prev) => ({
      ...prev,
      elements: [...prev.elements, newElem],
    }));
    setSelectedId(newId);
  }

  // Delete element
  function deleteElement(id: string) {
    setDesign((prev) => ({
      ...prev,
      elements: prev.elements.filter((el) => el.id !== id),
    }));
    if (selectedId === id) setSelectedId(null);
  }

  /**
   * Exports the cover by screenshotting the same component the canvas renders,
   * server-side. The previous implementation redrew the design by hand on a
   * 2D canvas and diverged from the preview in several ways at once — different
   * font stacks, a hard-coded 3.8x type scale, no text wrapping, and no support
   * for letter-spacing, opacity, element borders or custom gradients.
   */
  async function exportHighResCover() {
    setIsExporting(true);
    try {
      // The render page reads the saved design, so persist first.
      await saveDesign();

      const res = await fetch(`/api/books/${bookId}/cover?width=1600`, {
        method: "POST",
      });
      const data = await res.json();

      if (!res.ok || !data.url) {
        throw new Error(data.error ?? "Cover export failed");
      }

      setCurrentCoverUrl(data.url);

      const a = document.createElement("a");
      a.href = data.url;
      a.download = `${toFilenameStem(bookTitle)}-cover.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (error) {
      console.error("Export error:", error);
      alert(
        error instanceof Error
          ? `Nie udało się wyeksportować okładki: ${error.message}`
          : "Nie udało się wyeksportować okładki."
      );
    } finally {
      setIsExporting(false);
    }
  }

  async function handleBackCoverUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setUploadingBackCover(true);
    try {
      const formData = new FormData();
      formData.append("bookId", bookId);
      formData.append("image", file);
      const res = await fetch("/api/uploads", { method: "POST", body: formData });
      const data = await res.json();
      if (res.ok && data.url) {
        await saveBackCoverImageAction(bookId, data.url);
        setBackCoverUrl(data.url);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setUploadingBackCover(false);
    }
  }

  async function handleRemoveBackCover() {
    await saveBackCoverImageAction(bookId, "");
    setBackCoverUrl("");
  }

  // Handle image upload for elements or background
  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>, target: "background" | "element") {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setUploadingImage(true);
    try {
      const formData = new FormData();
      formData.append("bookId", bookId);
      formData.append("image", file);
      const res = await fetch("/api/uploads", { method: "POST", body: formData });
      const data = await res.json();

      if (res.ok && data.url) {
        if (target === "background") {
          setDesign((prev) => ({
            ...prev,
            backgroundType: "image",
            backgroundImageUrl: data.url,
          }));
        } else {
          const newId = `img-${Date.now()}`;
          const maxZ = Math.max(...design.elements.map((el) => el.zIndex), 0);
          setDesign((prev) => ({
            ...prev,
            elements: [
              ...prev.elements,
              {
                id: newId,
                type: "image",
                content: data.url,
                x: 25,
                y: 30,
                width: 50,
                zIndex: maxZ + 1,
              },
            ],
          }));
          setSelectedId(newId);
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setUploadingImage(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#e9e1d3] text-[#1d241d]">
      {/* Top Navbar */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1d241d]/15 bg-[#f6f1e8] px-6 py-4">
        <div className="flex items-center gap-4">
          <Link
            href={`/books/${bookId}`}
            className="text-xs font-bold tracking-[0.16em] text-[#b15636] uppercase hover:opacity-80"
          >
            ← Wróć do rękopisu
          </Link>
          <span className="h-4 w-[1px] bg-[#1d241d]/15" />
          <h1 className="font-serif text-xl font-bold tracking-tight text-[#1d241d]">{bookTitle} — Studio okładki</h1>
        </div>

        <div className="flex items-center gap-3">
          {savedSuccess && <span className="text-xs font-bold text-[#3e5934]">✓ Zapisano okładkę</span>}

          <button
            type="button"
            onClick={() => saveDesign()}
            disabled={isSaving}
            className="rounded-full border border-[#1d241d]/20 bg-[#fdfaf3] px-4 py-2 text-xs font-bold text-[#1d241d] transition hover:bg-white"
          >
            {isSaving ? "Zapisywanie…" : "Zapisz projekt"}
          </button>

          <button
            type="button"
            onClick={exportHighResCover}
            disabled={isExporting}
            className="flex items-center gap-2 rounded-full bg-[#284c42] px-5 py-2 text-xs font-bold text-[#f8f1dd] shadow-sm transition hover:bg-[#1d241d]"
          >
            {isExporting ? (
              <>
                <svg className="h-3.5 w-3.5 animate-spin" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
                </svg>
                Eksportowanie…
              </>
            ) : (
              <>
                <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
                Eksportuj PNG
              </>
            )}
          </button>
        </div>
      </header>

      {/* Main Studio Area */}
      <div className="grid flex-1 grid-cols-[18rem_1fr_20rem] xl:grid-cols-[20rem_1fr_22rem] min-h-0">
        {/* Left Sidebar: Presets, Add Tools, & Layers */}
        <aside className="border-r border-[#1d241d]/15 bg-[#f6f1e8] p-5 overflow-y-auto max-h-[calc(100vh-4.5rem)]">
          {/* Add Elements */}
          <div>
            <p className="text-xs font-bold tracking-[0.16em] text-[#66705f] uppercase">Dodaj element</p>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => addElement("text")}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-[#1d241d]/15 bg-[#fdfaf3] p-2.5 text-xs font-semibold text-[#1d241d] transition hover:border-[#b15636]"
              >
                <span>+</span> Tekst
              </button>
              <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#1d241d]/15 bg-[#fdfaf3] p-2.5 text-xs font-semibold text-[#1d241d] transition hover:border-[#b15636]">
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) => handleImageUpload(e, "element")}
                />
                <span>🖼 {uploadingImage ? "Wysyłanie…" : "+ Obraz"}</span>
              </label>
            </div>
          </div>

          {/* Layers List */}
          <div className="mt-6 border-t border-[#1d241d]/15 pt-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold tracking-[0.16em] text-[#66705f] uppercase">Elementy ({design.elements.length})</p>
              {selectedId && (
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  className="text-[0.65rem] font-bold text-[#b15636] hover:underline"
                >
                  Odznacz
                </button>
              )}
            </div>

            <div className="mt-2.5 space-y-1.5">
              {design.elements.length === 0 ? (
                <p className="text-xs italic text-[#66705f]">Okładka nie ma elementów</p>
              ) : (
                design.elements.map((el) => {
                  const isSelected = el.id === selectedId;
                  return (
                    <div
                      key={el.id}
                      onClick={() => setSelectedId(el.id)}
                      className={`group flex items-center justify-between rounded-xl px-3 py-2 text-xs transition cursor-pointer ${
                        isSelected
                          ? "bg-[#284c42] font-semibold text-[#f8f1dd] shadow-sm"
                          : "bg-[#fdfaf3] text-[#1d241d] hover:border-[#b15636] border border-[#1d241d]/10"
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span>{el.type === "image" ? "🖼" : "🔤"}</span>
                        <span className="truncate">
                          {el.content || (el.type === "image" ? "Obraz" : "Pusty tekst")}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteElement(el.id);
                        }}
                        title="Usuń element"
                        className={`ml-2 rounded p-1 opacity-0 group-hover:opacity-100 transition ${
                          isSelected ? "hover:bg-white/20 text-white" : "hover:bg-red-100 text-red-600"
                        }`}
                      >
                        ✕
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Background Settings */}
          <div className="mt-6 border-t border-[#1d241d]/15 pt-5">
            <p className="text-xs font-bold tracking-[0.16em] text-[#66705f] uppercase">Tło okładki</p>
            <div className="mt-2.5 space-y-3">
              <Segmented
                value={design.backgroundType}
                options={[
                  { value: "color", label: "Kolor" },
                  { value: "gradient", label: "Gradient" },
                  { value: "image", label: "Obraz" },
                ]}
                onChange={(backgroundType) =>
                  setDesign((prev) => ({
                    ...prev,
                    backgroundType,
                    // Seed a sensible second stop the first time a gradient is chosen.
                    backgroundColor2:
                      backgroundType === "gradient"
                        ? prev.backgroundColor2 ?? "#1d241d"
                        : prev.backgroundColor2,
                  }))
                }
              />

              {design.backgroundType === "color" && (
                <div className="flex items-center gap-2">
                  {["#f7f3eb", "#ffffff", "#b15636", "#284c42", "#181b22"].map((swatch) => (
                    <button
                      key={swatch}
                      type="button"
                      onClick={() =>
                        setDesign((prev) => ({ ...prev, backgroundColor: swatch }))
                      }
                      style={{ backgroundColor: swatch }}
                      className={`h-7 w-7 rounded-full border ${
                        design.backgroundColor === swatch
                          ? "border-[#b15636] ring-2 ring-[#b15636]/40"
                          : "border-[#1d241d]/20"
                      }`}
                      title={swatch}
                    />
                  ))}
                  <input
                    type="color"
                    value={design.backgroundColor}
                    onChange={(e) =>
                      setDesign((prev) => ({ ...prev, backgroundColor: e.target.value }))
                    }
                    className="h-7 w-7 cursor-pointer rounded-full border-0"
                    title="Własny kolor"
                  />
                </div>
              )}

              {design.backgroundType === "gradient" && (
                <div className="space-y-2.5 rounded-xl bg-[#fdfaf3] p-3">
                  <FillSwatch
                    background={`linear-gradient(90deg, ${design.backgroundColor}, ${design.backgroundColor2 ?? "#1d241d"})`}
                  />
                  <ColorRow
                    label="Kolor początkowy"
                    color={design.backgroundColor}
                    onColorChange={(backgroundColor) =>
                      setDesign((prev) => ({ ...prev, backgroundColor }))
                    }
                  />
                  <ColorRow
                    label="Kolor końcowy"
                    color={design.backgroundColor2 ?? "#1d241d"}
                    onColorChange={(backgroundColor2) =>
                      setDesign((prev) => ({ ...prev, backgroundColor2 }))
                    }
                  />
                  <AnglePicker
                    angle={design.backgroundAngle ?? 180}
                    onChange={(backgroundAngle) =>
                      setDesign((prev) => ({ ...prev, backgroundAngle }))
                    }
                  />
                </div>
              )}

              {design.backgroundType === "image" && (
                <div className="space-y-2 rounded-xl bg-[#fdfaf3] p-3">
                  {design.backgroundImageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={design.backgroundImageUrl}
                      alt=""
                      className="h-20 w-full rounded-md object-cover"
                    />
                  )}
                  <label className="flex cursor-pointer items-center justify-center rounded-lg border border-[#1d241d]/20 bg-white py-2 text-xs font-bold text-[#1d241d] hover:border-[#b15636]">
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(e) => handleImageUpload(e, "background")}
                    />
                    {uploadingImage
                      ? "Wysyłanie…"
                      : design.backgroundImageUrl
                        ? "Zmień obraz tła"
                        : "Wgraj obraz tła"}
                  </label>
                  <p className="text-[0.65rem] leading-4 text-[#66705f]">
                    Obraz wypełnia całą okładkę i jest przycinany do jej proporcji.
                  </p>
                </div>
              )}

              {/* Decorative Frame Toggle */}
              <label className="flex cursor-pointer items-center justify-between rounded-xl bg-[#fdfaf3] p-2.5 text-xs font-semibold text-[#1d241d]">
                <span>Ramka</span>
                <input
                  type="checkbox"
                  checked={design.hasBorder}
                  onChange={(e) => setDesign((prev) => ({ ...prev, hasBorder: e.target.checked }))}
                  className="h-4 w-4 rounded accent-[#b15636]"
                />
              </label>

              {design.hasBorder && (
                <div className="space-y-2.5 px-1">
                  <ColorRow
                    label="Kolor ramki"
                    color={design.borderColor}
                    onColorChange={(borderColor) =>
                      setDesign((prev) => ({ ...prev, borderColor }))
                    }
                  />
                  <SliderRow
                    label="Grubość"
                    value={design.borderWidth || 2}
                    min={1}
                    max={12}
                    format={(v) => `${v}px`}
                    onChange={(borderWidth) =>
                      setDesign((prev) => ({ ...prev, borderWidth }))
                    }
                  />
                  <SliderRow
                    label="Odstęp od krawędzi"
                    value={design.borderMargin || 24}
                    min={0}
                    max={60}
                    format={(v) => `${v}px`}
                    onChange={(borderMargin) =>
                      setDesign((prev) => ({ ...prev, borderMargin }))
                    }
                  />
                </div>
              )}
            </div>
          </div>

          {/* Cover Templates */}
          <div className="mt-6 border-t border-[#1d241d]/15 pt-5">
            <p className="text-xs font-bold tracking-[0.16em] text-[#66705f] uppercase">Szablony</p>
            <div className="mt-2.5 space-y-2">
              {DEFAULT_TEMPLATES.map((tmpl) => (
                <button
                  key={tmpl.name}
                  type="button"
                  onClick={() => {
                    if (confirm(`Wczytać szablon "${tmpl.name}"? Zastąpi on obecne elementy okładki.`)) {
                      setDesign(tmpl.build(bookTitle, bookAuthor));
                      setSelectedId(null);
                    }
                  }}
                  className="w-full rounded-xl border border-[#1d241d]/10 bg-[#fdfaf3] p-2.5 text-left transition hover:border-[#b15636] hover:shadow-sm"
                >
                  <p className="font-serif text-xs font-bold text-[#1d241d]">{tmpl.name}</p>
                  <p className="mt-0.5 text-[0.7rem] text-[#66705f] line-clamp-1">{tmpl.description}</p>
                </button>
              ))}
            </div>
          </div>
          {/* Back Cover (IV strona okładki) */}
          <div className="mt-6 border-t border-[#1d241d]/15 pt-5">
            <p className="text-xs font-bold tracking-[0.16em] text-[#66705f] uppercase">
              Tył okładki (IV strona)
            </p>
            <p className="mt-1 text-[0.7rem] leading-relaxed text-[#66705f]">
              Wyświetla się na samym końcu podglądu książki oraz eksportu PDF (bez numeru strony).
            </p>
            {backCoverUrl ? (
              <div className="mt-3 space-y-2">
                <div
                  className="overflow-hidden rounded-xl border border-[#1d241d]/15 shadow-sm"
                  style={{ aspectRatio: `${coverAspect.widthMm} / ${coverAspect.heightMm}` }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={backCoverUrl}
                    alt="Podgląd tylnej okładki"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="inline-flex cursor-pointer items-center justify-center rounded-xl border border-[#1d241d]/15 bg-[#fdfaf3] px-2.5 py-2 text-xs font-semibold text-[#1d241d] transition hover:border-[#b15636]">
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={handleBackCoverUpload}
                    />
                    {uploadingBackCover ? "Wysyłanie…" : "Podmień"}
                  </label>
                  <button
                    type="button"
                    onClick={handleRemoveBackCover}
                    className="rounded-xl border border-[#b15636]/25 bg-[#fdfaf3] px-2.5 py-2 text-xs font-semibold text-[#b15636] transition hover:bg-[#b15636]/10"
                  >
                    Usuń
                  </button>
                </div>
              </div>
            ) : (
              <label className="mt-3 flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#1d241d]/25 bg-[#fdfaf3] p-3 text-xs font-semibold text-[#1d241d] transition hover:border-[#b15636]">
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={handleBackCoverUpload}
                />
                <span>{uploadingBackCover ? "Wysyłanie…" : "+ Wgraj tył okładki (PNG/JPG)"}</span>
              </label>
            )}
          </div>
        </aside>

        {/* Center: Canvas Viewport */}
        <main
          className="flex min-h-[70vh] items-center justify-center p-6 sm:p-10 select-none overflow-hidden"
        >
            {/* Canvas Box */}
            <div
              ref={canvasRef}
              onMouseDown={(e) => {
                if (e.target === e.currentTarget) setSelectedId(null);
              }}
              style={{
                aspectRatio: `${coverAspect.widthMm} / ${coverAspect.heightMm}`,
                ...coverBackgroundStyle(design),
              }}
              className="relative w-full max-w-[420px] overflow-hidden shadow-2xl"
            >
              {/* Snap Guide Lines */}
              {snapGuides.x.map((pos) => (
                <div
                  key={`snap-x-${pos}`}
                  style={{ left: `${pos}%` }}
                  className="pointer-events-none absolute top-0 bottom-0 w-px border-l-2 border-dashed border-cyan-400 z-[999] opacity-90 shadow-sm"
                />
              ))}
              {snapGuides.y.map((pos) => (
                <div
                  key={`snap-y-${pos}`}
                  style={{ top: `${pos}%` }}
                  className="pointer-events-none absolute left-0 right-0 h-px border-t-2 border-dashed border-fuchsia-400 z-[999] opacity-90 shadow-sm"
                />
              ))}
              {isDragging && (snapGuides.x.length > 0 || snapGuides.y.length > 0) && (
                <div className="pointer-events-none absolute left-1/2 top-1/2 z-[1000] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#1d241d]/90 px-3 py-1.5 text-[0.65rem] font-bold tracking-[0.12em] text-white shadow-lg">
                  {snapGuides.x.length > 0 && snapGuides.y.length > 0
                    ? "CENTERED"
                    : snapGuides.x.length > 0
                    ? "CENTERED HORIZONTALLY"
                    : "CENTERED VERTICALLY"}
                </div>
              )}

              {/*
                The artwork itself is the very same component the export
                screenshots, scaled by the canvas's measured width — so what is
                on screen is what lands in the PNG.
              */}
              <CoverArtwork
                design={design}
                scale={canvasScale}
                onElementMouseDown={handleElementMouseDown}
                renderElementOverlay={(element) =>
                  element.id === selectedId ? (
                    <>
                      <span className="pointer-events-none absolute inset-0 ring-2 ring-[#b15636] ring-offset-2" />
                      <span className="pointer-events-none absolute -top-5 left-0 flex items-center gap-1 rounded bg-[#b15636] px-1.5 py-0.5 text-[0.6rem] font-bold text-white shadow-xs">
                        {Math.round(element.x)}%, {Math.round(element.y)}%
                      </span>
                    </>
                  ) : null
                }
              />
          </div>
        </main>

        {/* Right Sidebar: Element Properties Inspector */}
        <aside className="border-t border-[#1d241d]/15 bg-[#f6f1e8] p-5 lg:border-t-0 lg:border-l overflow-y-auto max-h-[calc(100vh-4.5rem)]">
          <p className="text-xs font-bold tracking-[0.16em] text-[#66705f] uppercase">Właściwości elementu</p>

          {selectedElement ? (
            <div className="mt-4 space-y-4 text-xs">
              {/* Quick Alignment Actions */}
              <div className="rounded-xl border border-[#1d241d]/10 bg-[#fdfaf3] p-3">
                <p className="font-bold text-[#1d241d] mb-2">Wyrównanie</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={centerHorizontally}
                    title="Wyśrodkuj w poziomie"
                    className="flex items-center justify-center gap-1 rounded-lg bg-[#284c42] py-2 px-2 font-bold text-[#f8f1dd] hover:bg-[#1d241d] transition"
                  >
                    <span>↔ Środek poziomo</span>
                  </button>
                  <button
                    type="button"
                    onClick={centerVertically}
                    title="Wyśrodkuj w pionie"
                    className="flex items-center justify-center gap-1 rounded-lg bg-[#284c42] py-2 px-2 font-bold text-[#f8f1dd] hover:bg-[#1d241d] transition"
                  >
                    <span>↕ Środek pionowo</span>
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2 mt-2">
                  <button
                    type="button"
                    onClick={alignLeft}
                    className="rounded-lg border border-[#1d241d]/15 bg-white py-1.5 font-medium text-[#52604e] hover:bg-[#e9e1d3]"
                  >
                    ← Do lewej
                  </button>
                  <button
                    type="button"
                    onClick={alignRight}
                    className="rounded-lg border border-[#1d241d]/15 bg-white py-1.5 font-medium text-[#52604e] hover:bg-[#e9e1d3]"
                  >
                    Do prawej →
                  </button>
                </div>
              </div>

              {selectedElement.type === "text" && (
                <InspectorSection title="Tekst">
                  <textarea
                    value={selectedElement.content || ""}
                    onChange={(e) => updateSelected({ content: e.target.value })}
                    rows={3}
                    className="w-full rounded-xl border border-[#1d241d]/20 bg-[#fdfaf3] p-2.5 text-xs outline-none focus:border-[#b15636]"
                  />
                  <p className="-mt-1.5 text-[0.65rem] text-[#66705f]">
                    Enter łamie linię dokładnie w tym miejscu.
                  </p>

                  <label className="block text-[0.7rem] font-semibold text-[#1d241d]">
                    Krój
                    <select
                      value={selectedElement.fontFamily || "serif"}
                      onChange={(e) =>
                        updateSelected({
                          fontFamily: e.target.value as CoverElement["fontFamily"],
                        })
                      }
                      className="mt-1 w-full rounded-lg border border-[#1d241d]/20 bg-[#fdfaf3] p-2 text-xs outline-none focus:border-[#b15636]"
                    >
                      <option value="serif">Szeryfowy (Georgia)</option>
                      <option value="sans">Bezszeryfowy (Inter)</option>
                      <option value="mono">Maszynowy</option>
                    </select>
                  </label>

                  <SliderRow
                    label="Rozmiar"
                    value={selectedElement.fontSize || 20}
                    min={8}
                    max={96}
                    format={(v) => `${v}px`}
                    onChange={(fontSize) => updateSelected({ fontSize })}
                  />
                  <SliderRow
                    label="Interlinia"
                    value={selectedElement.lineHeight ?? 1.25}
                    min={0.8}
                    max={2}
                    step={0.05}
                    format={(v) => v.toFixed(2)}
                    onChange={(lineHeight) => updateSelected({ lineHeight })}
                  />
                  <SliderRow
                    label="Rozstrzelenie liter"
                    value={selectedElement.letterSpacing ?? 0}
                    min={-3}
                    max={16}
                    step={0.5}
                    format={(v) => `${v}px`}
                    onChange={(letterSpacing) => updateSelected({ letterSpacing })}
                  />

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        updateSelected({
                          fontWeight: selectedElement.fontWeight === "bold" ? "normal" : "bold",
                        })
                      }
                      className={`rounded-lg px-2.5 py-1.5 font-bold ${
                        selectedElement.fontWeight === "bold"
                          ? "bg-[#1d241d] text-white"
                          : "border border-[#1d241d]/15 bg-[#fdfaf3]"
                      }`}
                    >
                      B
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateSelected({
                          fontStyle: selectedElement.fontStyle === "italic" ? "normal" : "italic",
                        })
                      }
                      className={`rounded-lg px-2.5 py-1.5 italic ${
                        selectedElement.fontStyle === "italic"
                          ? "bg-[#1d241d] text-white"
                          : "border border-[#1d241d]/15 bg-[#fdfaf3]"
                      }`}
                    >
                      I
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateSelected({
                          textTransform:
                            selectedElement.textTransform === "uppercase" ? "none" : "uppercase",
                        })
                      }
                      className={`rounded-lg px-2.5 py-1.5 ${
                        selectedElement.textTransform === "uppercase"
                          ? "bg-[#1d241d] text-white"
                          : "border border-[#1d241d]/15 bg-[#fdfaf3]"
                      }`}
                    >
                      AA
                    </button>
                  </div>

                  <Segmented
                    value={selectedElement.textAlign ?? "center"}
                    options={[
                      { value: "left", label: "Do lewej" },
                      { value: "center", label: "Środek" },
                      { value: "right", label: "Do prawej" },
                    ]}
                    onChange={(textAlign) => updateSelected({ textAlign })}
                  />

                  <ColorRow
                    label="Kolor tekstu"
                    color={selectedElement.color || "#1d241d"}
                    onColorChange={(color) => updateSelected({ color })}
                  />
                  <SliderRow
                    label="Cień tekstu"
                    value={Math.round((selectedElement.textShadow ?? 0) * 100)}
                    min={0}
                    max={100}
                    format={(v) => (v === 0 ? "brak" : `${v}%`)}
                    onChange={(v) => updateSelected({ textShadow: v / 100 })}
                  />
                </InspectorSection>
              )}

              {selectedElement.type === "text" && (
                <InspectorSection title="Tło tekstu">
                  <Segmented
                    value={
                      !selectedElement.backgroundColor
                        ? "none"
                        : selectedElement.backgroundColor2
                          ? "gradient"
                          : "solid"
                    }
                    options={[
                      { value: "none", label: "Brak" },
                      { value: "solid", label: "Kolor" },
                      { value: "gradient", label: "Gradient" },
                    ]}
                    onChange={(mode) => {
                      if (mode === "none") {
                        updateSelected({
                          backgroundColor: undefined,
                          backgroundColor2: undefined,
                        });
                      } else if (mode === "solid") {
                        updateSelected({
                          backgroundColor: selectedElement.backgroundColor ?? "#0a0a14",
                          backgroundColor2: undefined,
                          backgroundOpacity: selectedElement.backgroundOpacity ?? 1,
                        });
                      } else {
                        // A fade from transparent into the colour: the usual way
                        // to lay text over artwork without a hard edge.
                        const base = selectedElement.backgroundColor ?? "#0a0a14";
                        updateSelected({
                          backgroundColor: base,
                          backgroundColor2: base,
                          backgroundOpacity: 0,
                          backgroundOpacity2: 0.9,
                          backgroundAngle: selectedElement.backgroundAngle ?? 180,
                        });
                      }
                    }}
                  />

                  {selectedElement.backgroundColor && (
                    <div className="space-y-2.5 rounded-xl bg-[#fdfaf3] p-3">
                      <FillSwatch background={elementBackground(selectedElement) ?? "transparent"} />

                      <ColorRow
                        label={selectedElement.backgroundColor2 ? "Kolor początkowy" : "Kolor"}
                        color={selectedElement.backgroundColor}
                        opacity={selectedElement.backgroundOpacity ?? 1}
                        onColorChange={(backgroundColor) => updateSelected({ backgroundColor })}
                        onOpacityChange={(backgroundOpacity) => updateSelected({ backgroundOpacity })}
                      />

                      {selectedElement.backgroundColor2 && (
                        <>
                          <ColorRow
                            label="Kolor końcowy"
                            color={selectedElement.backgroundColor2}
                            opacity={selectedElement.backgroundOpacity2 ?? 1}
                            onColorChange={(backgroundColor2) => updateSelected({ backgroundColor2 })}
                            onOpacityChange={(backgroundOpacity2) =>
                              updateSelected({ backgroundOpacity2 })
                            }
                          />
                          <AnglePicker
                            angle={selectedElement.backgroundAngle ?? 180}
                            onChange={(backgroundAngle) => updateSelected({ backgroundAngle })}
                          />
                        </>
                      )}
                    </div>
                  )}

                  {selectedElement.backgroundColor && (
                    <>
                      <SliderRow
                        label="Zaokrąglenie rogów"
                        value={selectedElement.borderRadius ?? 0}
                        min={0}
                        max={40}
                        format={(v) => (v === 0 ? "ostre" : `${v}px`)}
                        onChange={(borderRadius) => updateSelected({ borderRadius })}
                      />
                      <SliderRow
                        label="Odstęp — góra"
                        value={selectedElement.paddingTop ?? DEFAULT_PADDING.top}
                        min={0}
                        max={160}
                        format={(v) => `${v}px`}
                        onChange={(paddingTop) => updateSelected({ paddingTop })}
                      />
                      <SliderRow
                        label="Odstęp — dół"
                        value={selectedElement.paddingBottom ?? DEFAULT_PADDING.bottom}
                        min={0}
                        max={80}
                        format={(v) => `${v}px`}
                        onChange={(paddingBottom) => updateSelected({ paddingBottom })}
                      />
                      <SliderRow
                        label="Odstęp — boki"
                        value={selectedElement.paddingX ?? DEFAULT_PADDING.x}
                        min={0}
                        max={60}
                        format={(v) => `${v}px`}
                        onChange={(paddingX) => updateSelected({ paddingX })}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateSelected({
                            x: 0,
                            width: 100,
                            borderRadius: 0,
                            paddingX: selectedElement.paddingX ?? 24,
                          })
                        }
                        className="w-full rounded-lg border border-[#1d241d]/15 bg-white py-1.5 text-[0.7rem] font-semibold text-[#52604e] hover:border-[#b15636] hover:text-[#1d241d]"
                      >
                        Rozciągnij na całą szerokość
                      </button>
                    </>
                  )}
                </InspectorSection>
              )}

              {selectedElement.type === "image" && (
                <InspectorSection title="Obraz">
                  <Segmented
                    value={selectedElement.fit ?? "natural"}
                    options={[
                      { value: "natural", label: "Proporcje" },
                      { value: "cover", label: "Wypełnij" },
                    ]}
                    onChange={(fit) =>
                      updateSelected({
                        fit,
                        height:
                          fit === "cover"
                            ? selectedElement.height ?? Math.max(10, 100 - selectedElement.y)
                            : selectedElement.height,
                      })
                    }
                  />

                  {selectedElement.fit === "cover" && (
                    <SliderRow
                      label="Wysokość"
                      value={Math.round(selectedElement.height ?? 100 - selectedElement.y)}
                      min={5}
                      max={100}
                      format={(v) => `${v}%`}
                      onChange={(height) => updateSelected({ height })}
                    />
                  )}

                  <button
                    type="button"
                    // A full-bleed image is a backdrop: send it under the text,
                    // otherwise it covers every element added before it.
                    onClick={() =>
                      sendToBack({ x: 0, y: 0, width: 100, height: 100, fit: "cover", anchor: "top" })
                    }
                    className="w-full rounded-lg bg-[#284c42] py-2 text-[0.7rem] font-bold text-[#f8f1dd] hover:bg-[#1d241d]"
                  >
                    Wypełnij całą okładkę
                  </button>

                  <SliderRow
                    label="Zaokrąglenie rogów"
                    value={selectedElement.borderRadius ?? 0}
                    min={0}
                    max={40}
                    format={(v) => (v === 0 ? "ostre" : `${v}px`)}
                    onChange={(borderRadius) => updateSelected({ borderRadius })}
                  />

                  <label className="flex cursor-pointer items-center justify-center rounded-lg border border-[#1d241d]/20 bg-[#fdfaf3] py-2 text-[0.7rem] font-bold text-[#1d241d] hover:border-[#b15636]">
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = "";
                        if (!file) return;
                        const formData = new FormData();
                        formData.append("bookId", bookId);
                        formData.append("image", file);
                        const res = await fetch("/api/uploads", { method: "POST", body: formData });
                        const data = await res.json();
                        if (res.ok && data.url) {
                          updateSelected({ content: data.url });
                        }
                      }}
                    />
                    <span>Zmień obraz</span>
                  </label>
                </InspectorSection>
              )}

              <InspectorSection title="Element">
                <div className="space-y-1.5">
                  <p className="text-[0.7rem] font-semibold text-[#1d241d]">Pozycja w pionie</p>
                  <Segmented
                    value={selectedElement.anchor ?? "top"}
                    options={[
                      { value: "top", label: "Swobodna" },
                      { value: "bottom", label: "Przy dolnej krawędzi" },
                    ]}
                    onChange={(anchor) => {
                      if (anchor === "top") {
                        // Keep it where it currently sits instead of jumping
                        // back to a stale stored top edge.
                        updateSelected({
                          anchor,
                          y: Math.round(measureTopPercent(selectedElement.id) * 10) / 10,
                        });
                      } else {
                        updateSelected({ anchor });
                      }
                    }}
                  />
                  {selectedElement.anchor === "bottom" && (
                    <SliderRow
                      label="Odstęp od dolnej krawędzi"
                      value={selectedElement.anchorOffset ?? 0}
                      min={0}
                      max={200}
                      format={(v) => `${v}px`}
                      onChange={(anchorOffset) => updateSelected({ anchorOffset })}
                    />
                  )}
                  {selectedElement.anchor === "bottom" && (
                    <p className="text-[0.65rem] leading-4 text-[#66705f]">
                      Element trzyma się dołu okładki niezależnie od wysokości — przeciągnięcie
                      go odpina.
                    </p>
                  )}
                </div>
                <SliderRow
                  label="Szerokość"
                  value={Math.round(selectedElement.width)}
                  min={10}
                  max={100}
                  format={(v) => `${v}%`}
                  onChange={(width) => updateSelected({ width })}
                />
                <SliderRow
                  label="Krycie"
                  value={Math.round((selectedElement.opacity ?? 1) * 100)}
                  min={5}
                  max={100}
                  format={(v) => `${v}%`}
                  onChange={(v) => updateSelected({ opacity: v / 100 })}
                />
              </InspectorSection>

              {/* Layer Controls & Duplication */}
              <div className="border-t border-[#1d241d]/10 pt-3 space-y-2">
                <p className="font-semibold text-[#1d241d]">Warstwy</p>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={bringForward}
                    className="rounded-lg border border-[#1d241d]/15 bg-white py-1.5 text-center font-medium text-[#52604e] hover:bg-[#e9e1d3]"
                  >
                    ⬆ Na wierzch
                  </button>
                  <button
                    type="button"
                    onClick={sendBackward}
                    className="rounded-lg border border-[#1d241d]/15 bg-white py-1.5 text-center font-medium text-[#52604e] hover:bg-[#e9e1d3]"
                  >
                    ⬇ Na spód
                  </button>
                  <button
                    type="button"
                    onClick={duplicateSelected}
                    className="rounded-lg border border-[#1d241d]/15 bg-white py-1.5 text-center font-medium text-[#52604e] hover:bg-[#e9e1d3]"
                  >
                    📋 Copy
                  </button>
                </div>
              </div>

              {/* Delete */}
              <div className="border-t border-[#1d241d]/15 pt-3">
                <button
                  type="button"
                  onClick={() => deleteElement(selectedElement.id)}
                  className="w-full rounded-xl border border-red-200 bg-red-50 py-2.5 font-bold text-red-700 transition hover:bg-red-100"
                >
                  Usuń element
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-10 text-center text-[#66705f]">
              <p className="font-serif text-lg">Nic nie zaznaczono</p>
              <p className="mt-1">Kliknij tekst lub obraz na okładce albo wybierz go z listy „Elementy” po lewej, żeby edytować jego właściwości.</p>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
