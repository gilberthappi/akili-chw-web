import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { Link, useBlocker, useNavigate, useParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { StaticCanvas, type FabricObject } from "fabric";
import {
  ArrowLeft,
  Undo2,
  Redo2,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Grid,
  Monitor,
  Smartphone,
  Square,
  Download,
  SlidersHorizontal,
} from "lucide-react";
import toast from "react-hot-toast";
import { SlideStudioCanvas } from "@/components/courseBuilder/slideStudio/SlideStudioCanvas";
import { createCourseContentId } from "@/components/courseBuilder/createCourseContentId";
import { ARTBOARD_PRESETS } from "@/components/courseBuilder/slideStudio/engine/constants";
import {
  SlideStudioCanvasRef,
  StudioAspectRatio,
} from "@/components/courseBuilder/slideStudio/engine/types";
import { SlideTransitionType } from "@/components/courseBuilder/slideStudio/animation/types";
import { StudioToolDock } from "@/components/courseBuilder/slideStudio/dock/StudioToolDock";
import { CardPropertyInspector } from "@/components/courseBuilder/slideStudio/inspectors/CardPropertyInspector";
import {
  ArtboardBackgroundState,
  DEFAULT_ARTBOARD_BG,
  DEFAULT_IMAGE_FILTERS,
} from "@/components/courseBuilder/slideStudio/media/types";
import { ImageEngine } from "@/components/courseBuilder/slideStudio/media/ImageEngine";
import { renderSlidePng } from "@/components/courseBuilder/slideStudio/media/renderSlidePng";
import {
  CourseStudioOutline,
  StudioChapterNode,
  StudioSectionNode,
} from "@/components/courseBuilder/slideStudio/CourseStudioOutline";
import { getCourseById, publishCourseStudio, saveCourseStudio, type CourseStudioSlideInput } from "@/services/course.service";
import { uploadImage } from "@/services/uploader.api";
import { courseKeys } from "@/utils/constants/queryKeys";
import type { ICourse } from "@/types";

const blankSlide = () => ({ id: createCourseContentId(), title: "Slide 1", placeholder: true });
const UNTITLED_COURSE = "Untitled course";
const AUTOSAVE_DELAY_MS = 900;

interface SlideDesign {
  canvas: Record<string, unknown>;
  background: ArtboardBackgroundState;
  ratio: StudioAspectRatio;
  transition: SlideTransitionType;
}

function readSlideDesign(json: Record<string, unknown>): SlideDesign {
  const { studio, ...canvas } = json;
  const settings = studio as Partial<Omit<SlideDesign, "canvas">> | undefined;
  return {
    canvas,
    background: settings?.background ?? DEFAULT_ARTBOARD_BG,
    ratio: settings?.ratio && Object.prototype.hasOwnProperty.call(ARTBOARD_PRESETS, settings.ratio) ? settings.ratio : "16:9",
    transition: settings?.transition ?? "fade",
  };
}

async function uploadSlidePreview(id: string, design: SlideDesign) {
  const artboard = ARTBOARD_PRESETS[design.ratio];
  const canvas = new StaticCanvas(undefined, { width: artboard.width, height: artboard.height, enableRetinaScaling: false });
  try {
    await canvas.loadFromJSON(design.canvas);
    const blob = await renderSlidePng(canvas, artboard, design.background, 1);
    const upload = await uploadImage(new File([blob], `slide-${id}.png`, { type: "image/png" }));
    if (!upload.data?.url) throw new Error("The slide preview could not be uploaded");
    return upload.data.url;
  } finally {
    await canvas.dispose();
  }
}

async function storeSlideImages(canvasJson: Record<string, unknown>, uploaded: Map<string, string>) {
  const images = new Set<string>();
  JSON.stringify(canvasJson, (_key, value: unknown) => {
    if (typeof value === "string" && value.startsWith("data:image/")) images.add(value);
    return value;
  });
  if (!images.size) return canvasJson;

  for (const image of images) {
    if (uploaded.has(image)) continue;
    const blob = await (await fetch(image)).blob();
    const extension = blob.type.split("/")[1]?.split("+")[0] || "png";
    const upload = await uploadImage(new File([blob], `slide-image.${extension}`, { type: blob.type }));
    if (!upload.data?.url) throw new Error("A slide image could not be uploaded");
    uploaded.set(image, upload.data.url);
  }

  return JSON.parse(JSON.stringify(canvasJson, (_key, value: unknown) =>
    typeof value === "string" ? (uploaded.get(value) ?? value) : value,
  )) as Record<string, unknown>;
}

function createBlankOutline(): {
  sections: StudioSectionNode[];
  activeSlideId: string;
} {
  const slide = blankSlide();
  const chapter: StudioChapterNode = {
    id: createCourseContentId(),
    title: "Chapter 1",
    slides: [slide],
  };
  const section: StudioSectionNode = {
    id: createCourseContentId(),
    title: "Section 1",
    chapters: [chapter],
  };
  return { sections: [section], activeSlideId: slide.id };
}

function outlineFromCourse(course: ICourse): StudioSectionNode[] {
  const sections = (course.sections ?? []).map((section, sectionIndex) => ({
    id: section.id,
    title: section.title || `Section ${sectionIndex + 1}`,
    chapters: (section.chapters ?? []).map((chapter, chapterIndex) => {
      const slides = (chapter.slides ?? []).map((slide, slideIndex) => ({
        id: slide.id,
        title: slide.note || `Slide ${slideIndex + 1}`,
      }));
      return {
        id: chapter.id,
        title: chapter.title || `Chapter ${chapterIndex + 1}`,
        slides: slides.length
          ? slides
          : [blankSlide()],
      };
    }),
  }));

  return sections;
}

function studioOutlinePayload(sections: StudioSectionNode[]) {
  return sections.map(({ id, title, chapters }) => ({
    id,
    title: title.trim(),
    chapters: chapters.map(({ id, title, slides }) => ({
      id,
      title: title.trim(),
      slides: slides.map((slide) => ({ ...slide, title: slide.title.trim() })),
    })),
  }));
}

interface SaveFailure {
  draftSignature: string;
  coverFile: File | null;
  changedSlides: Record<string, number>;
  message: string;
}

export default function SlideDesignStudio() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { courseId } = useParams<{ courseId?: string }>();
  const canvasRef = useRef<SlideStudioCanvasRef>(null);
  const slideDesigns = useRef(new Map<string, SlideDesign>());
  const storedSlideIds = useRef(new Set<string>());
  const uploadedFileSlideIds = useRef(new Set<string>());
  const uploadedPreviews = useRef(new Map<string, { signature: string; file: string }>());
  const uploadedSlideImages = useRef(new Map<string, string>());
  const visibleSlideId = useRef<string>();
  const [blank] = useState(createBlankOutline);
  const [newCourseId] = useState(createCourseContentId);
  const savedCourseId = useRef<string>();
  const saving = useRef(false);
  const editorSession = useRef<AbortController>();
  const chosenIcon = useRef<File | null>(null);
  const uploadedIcon = useRef<{ file: File; url: string }>();

  const [courseTitle, setCourseTitle] = useState("");
  const [shortName, setShortName] = useState("");
  const [description, setDescription] = useState("");
  const [coverUrl, setCoverUrl] = useState("");
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState("");
  const [sections, setSections] = useState<StudioSectionNode[]>(blank.sections);
  const [activeSlideId, setActiveSlideId] = useState(blank.activeSlideId);
  const [loadedCourseId, setLoadedCourseId] = useState<string>();
  const [loadError, setLoadError] = useState(false);
  const [savedOutline, setSavedOutline] = useState(() => JSON.stringify({
    title: UNTITLED_COURSE,
    shortName: "",
    description: "",
    coverIcon: "",
    sections: studioOutlinePayload(blank.sections),
  }));
  const [changedSlides, setChangedSlides] = useState<Record<string, number>>({});
  const [isLoadingSlide, setIsLoadingSlide] = useState(false);
  const [slideLoadError, setSlideLoadError] = useState(false);
  const [isPublished, setIsPublished] = useState(false);
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [ratio, setRatio] = useState<StudioAspectRatio>("16:9");
  const [zoom, setZoom] = useState<number>(1);
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [saveFailure, setSaveFailure] = useState<SaveFailure>();
  const [canUndo, setCanUndo] = useState<boolean>(false);
  const [canRedo, setCanRedo] = useState<boolean>(false);
  const [selectedObject, setSelectedObject] = useState<FabricObject | null>(null);
  const [isPenActive, setIsPenActive] = useState<boolean>(false);
  const [showProperties, setShowProperties] = useState(false);
  const [backgroundState, setBackgroundState] =
    useState<ArtboardBackgroundState>(DEFAULT_ARTBOARD_BG);
  const [slideTransition, setSlideTransition] =
    useState<SlideTransitionType>("fade");
  const zoomPercent = Math.round(zoom * 100);
  const draft = useMemo(() => ({
    title: courseTitle.trim() || UNTITLED_COURSE,
    shortName: shortName.trim(),
    description: description.trim(),
    coverIcon: coverUrl,
    sections: studioOutlinePayload(sections),
  }), [courseTitle, shortName, description, coverUrl, sections]);
  const draftSignature = useMemo(() => JSON.stringify(draft), [draft]);
  const hasUnsavedChanges = Boolean(
    coverFile || savedOutline !== draftSignature || Object.keys(changedSlides).length,
  );
  const saveError = saveFailure?.draftSignature === draftSignature &&
    saveFailure.coverFile === coverFile && saveFailure.changedSlides === changedSlides
    ? saveFailure.message
    : undefined;
  const missingOutlineTitle = draft.sections.some((section) =>
    !section.title || section.chapters.some((chapter) => !chapter.title || chapter.slides.some((slide) => !slide.title)),
  );
  const canSave = hasUnsavedChanges && !isLoadingSlide && !missingOutlineTitle &&
    (!courseId || loadedCourseId === courseId);

  useEffect(() => {
    const session = new AbortController();
    editorSession.current = session;
    return () => session.abort();
  }, [courseId]);

  const blocker = useBlocker(({ nextLocation }) =>
    hasUnsavedChanges &&
    !(!courseId && savedCourseId.current && nextLocation.pathname === `/courses/course-studio/${savedCourseId.current}`),
  );

  useEffect(() => {
    if (blocker.state === "blocked") {
      if (window.confirm("Some course changes are still unsaved. Leave Course Studio?")) blocker.proceed();
      else blocker.reset();
    }
  }, [blocker]);

  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warnBeforeUnload);
    return () => window.removeEventListener("beforeunload", warnBeforeUnload);
  }, [hasUnsavedChanges]);

  useEffect(() => {
    const retryOnReconnect = () => setSaveFailure(undefined);
    window.addEventListener("online", retryOnReconnect);
    return () => window.removeEventListener("online", retryOnReconnect);
  }, []);

  const markCanvasChanged = useCallback(() => {
    const id = visibleSlideId.current;
    if (id && !uploadedFileSlideIds.current.has(id)) {
      setChangedSlides((current) => ({ ...current, [id]: (current[id] ?? 0) + 1 }));
    }
  }, []);

  // Sync undo/redo availability from canvas
  const updateHistoryState = useCallback(() => {
    if (canvasRef.current) {
      setCanUndo(canvasRef.current.canUndo);
      setCanRedo(canvasRef.current.canRedo);
    }
  }, []);
  const handleHistoryChange = useCallback((undo: boolean, redo: boolean) => {
    setCanUndo(undo);
    setCanRedo(redo);
  }, []);

  const activeSlide = sections
    .flatMap((section) => section.chapters)
    .flatMap((chapter) => chapter.slides)
    .find((slide) => slide.id === activeSlideId);
  const isUploadedFileSlide = uploadedFileSlideIds.current.has(activeSlideId);

  useEffect(() => {
    if (!courseId || savedCourseId.current === courseId) return;
    let cancelled = false;
    setLoadError(false);
    setLoadedCourseId(undefined);
    visibleSlideId.current = undefined;
    getCourseById(courseId)
      .then((response) => {
        if (cancelled) return;
        const course = response.data;
        if (!course) throw new Error("Course not found");
        const nextSections = outlineFromCourse(course);
        const firstSlide = nextSections.flatMap((section) => section.chapters).find((chapter) => chapter.slides.length)?.slides[0];
        slideDesigns.current.clear();
        storedSlideIds.current.clear();
        uploadedFileSlideIds.current.clear();
        uploadedPreviews.current.clear();
        uploadedSlideImages.current.clear();
        for (const section of course.sections ?? []) {
          for (const chapter of section.chapters ?? []) {
            for (const slide of chapter.slides ?? []) {
              storedSlideIds.current.add(slide.id);
              if (slide.canvasJson) slideDesigns.current.set(slide.id, readSlideDesign(slide.canvasJson));
              else if (slide.file) uploadedFileSlideIds.current.add(slide.id);
            }
          }
        }
        setChangedSlides({});
        setSaveFailure(undefined);
        chosenIcon.current = null;
        uploadedIcon.current = undefined;
        setCoverFile(null);
        setCourseTitle(course.title);
        setShortName(course.shortName ?? "");
        setDescription(course.description ?? "");
        setCoverUrl(course.coverIcon || "");
        setSections(nextSections);
        setActiveSlideId(firstSlide?.id ?? "");
        setIsPublished(course.isPublished);
        setSavedOutline(JSON.stringify({
          title: course.title.trim() || UNTITLED_COURSE,
          shortName: course.shortName?.trim() ?? "",
          description: course.description?.trim() ?? "",
          coverIcon: course.coverIcon || "",
          sections: studioOutlinePayload(nextSections),
        }));
        setLoadedCourseId(courseId);
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [courseId]);

  useEffect(() => {
    if (!coverFile) {
      setCoverPreview("");
      return;
    }
    const preview = URL.createObjectURL(coverFile);
    setCoverPreview(preview);
    return () => URL.revokeObjectURL(preview);
  }, [coverFile]);

  useEffect(() => {
    if ((courseId && loadedCourseId !== courseId) || visibleSlideId.current === activeSlideId) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const controller = new AbortController();
    visibleSlideId.current = undefined;
    setSelectedObject(null);
    setSlideLoadError(false);
    const design = slideDesigns.current.get(activeSlideId);
    const nextRatio = design?.ratio ?? "16:9";
    setRatio(nextRatio);
    canvas.changeRatio(nextRatio);
    setBackgroundState(design?.background ?? DEFAULT_ARTBOARD_BG);
    setSlideTransition(design?.transition ?? "fade");

    if (!design) {
      canvas.clearCanvas();
      visibleSlideId.current = activeSlideId;
      setIsLoadingSlide(false);
      return;
    }

    setIsLoadingSlide(true);
    canvas.loadCanvasJson(design.canvas, controller.signal)
      .then(() => {
        if (!controller.signal.aborted) visibleSlideId.current = activeSlideId;
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          canvas.clearCanvas();
          setSlideLoadError(true);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoadingSlide(false);
      });

    return () => controller.abort();
  }, [activeSlideId, courseId, loadedCourseId]);

  const rememberCurrentCanvas = useCallback(() => {
    if (visibleSlideId.current !== activeSlideId || !changedSlides[activeSlideId]) return;
    const canvas = canvasRef.current?.getCanvasJson();
    if (canvas) {
      slideDesigns.current.set(activeSlideId, {
        canvas: JSON.parse(JSON.stringify(canvas)),
        ratio,
        background: backgroundState,
        transition: slideTransition,
      });
    }
  }, [activeSlideId, changedSlides, ratio, backgroundState, slideTransition]);

  const handleSelectSlide = (slideId: string) => {
    if (slideId === activeSlideId) return;
    rememberCurrentCanvas();
    visibleSlideId.current = undefined;
    setActiveSlideId(slideId);
  };

  const handleAddSection = () => {
    const slide = blankSlide();
    setSections((current) => [
      ...current,
      {
        id: createCourseContentId(),
        title: `Section ${current.length + 1}`,
        chapters: [
          { id: createCourseContentId(), title: "Chapter 1", slides: [slide] },
        ],
      },
    ]);
    handleSelectSlide(slide.id);
  };

  const handleAddChapter = (sectionId: string) => {
    const slide = blankSlide();
    setSections((current) =>
      current.map((section) =>
        section.id === sectionId
          ? {
              ...section,
              chapters: [
                ...section.chapters,
                {
                  id: createCourseContentId(),
                  title: `Chapter ${section.chapters.length + 1}`,
                  slides: [slide],
                },
              ],
            }
          : section
      )
    );
    handleSelectSlide(slide.id);
  };

  const handleAddSlide = (sectionId: string, chapterId: string) => {
    const slide = { id: createCourseContentId(), title: "New slide" };
    setSections((current) =>
      current.map((section) =>
        section.id === sectionId
          ? {
              ...section,
              chapters: section.chapters.map((chapter) =>
                chapter.id === chapterId
                  ? {
                      ...chapter,
                      slides: [
                        ...chapter.slides,
                        { ...slide, title: `Slide ${chapter.slides.length + 1}` },
                      ],
                    }
                  : chapter
              ),
            }
          : section
      )
    );
    handleSelectSlide(slide.id);
  };

  const handleChangeRatio = (newRatio: StudioAspectRatio) => {
    if (newRatio === ratio) return;
    setRatio(newRatio);
    canvasRef.current?.changeRatio(newRatio);
    markCanvasChanged();
    updateHistoryState();
  };

  const handleZoomIn = () => {
    const current = canvasRef.current?.getZoom() ?? 1;
    canvasRef.current?.setZoom(current * 1.15);
    updateHistoryState();
  };

  const handleZoomOut = () => {
    const current = canvasRef.current?.getZoom() ?? 1;
    canvasRef.current?.setZoom(current * 0.85);
    updateHistoryState();
  };

  const handleResetFit = () => {
    canvasRef.current?.resetZoomToFit();
    updateHistoryState();
  };

  const handleSetZoom = (targetZoom: number) => {
    canvasRef.current?.setZoom(targetZoom);
    updateHistoryState();
  };

  const handleUndo = () => {
    canvasRef.current?.undo();
    updateHistoryState();
  };

  const handleRedo = () => {
    canvasRef.current?.redo();
    updateHistoryState();
  };

  const saveDraft = useCallback(async () => {
    if (!canSave || saving.current) return;
    const session = editorSession.current;
    if (!session || session.signal.aborted) return;
    saving.current = true;
    setIsSaving(true);
    try {
      rememberCurrentCanvas();
      const designs = new Map(slideDesigns.current);
      const storedIds = new Set(storedSlideIds.current);
      let icon = draft.coverIcon;
      if (coverFile) {
        if (uploadedIcon.current?.file === coverFile) {
          icon = uploadedIcon.current.url;
        } else {
          const upload = await uploadImage(coverFile);
          if (!upload.data?.url) throw new Error("The course icon could not be uploaded");
          icon = upload.data.url;
          uploadedIcon.current = { file: coverFile, url: icon };
        }
      }
      const outline = { ...draft, coverIcon: icon };
      const savedSlideIds: string[] = [];
      const sections = [];
      for (const section of outline.sections) {
        const chapters = [];
        for (const chapter of section.chapters) {
          const slides: CourseStudioSlideInput[] = [];
          for (const { id, title, placeholder } of chapter.slides) {
            if (session.signal.aborted) return;
            const stored = storedIds.has(id);
            const modified = Boolean(changedSlides[id]);
            if (placeholder && !stored && !modified) continue;

            const slide: CourseStudioSlideInput = { id, title };
            if (!stored || modified) {
              const design = designs.get(id) ?? readSlideDesign({ objects: [] });
              const { canvas, ...studio } = design;
              const canvasJson = await storeSlideImages({ ...canvas, studio }, uploadedSlideImages.current);
              const signature = JSON.stringify(canvasJson);
              let preview = uploadedPreviews.current.get(id);
              if (preview?.signature !== signature) {
                preview = { signature, file: await uploadSlidePreview(id, design) };
                uploadedPreviews.current.set(id, preview);
              }
              slide.design = { canvasJson, file: preview.file };
            }
            slides.push(slide);
            savedSlideIds.push(id);
          }
          chapters.push({ id: chapter.id, title: chapter.title, slides });
        }
        sections.push({ id: section.id, title: section.title, chapters });
      }
      if (session.signal.aborted) return;
      const response = await saveCourseStudio(courseId ?? newCourseId, {
        ...outline,
        sections,
        createIfMissing: !courseId,
      });
      if (session.signal.aborted) return;
      const saved = response.data;
      if (!saved?.id || response.statusCode >= 400) throw new Error(response.message || "Could not save the course");

      setCoverUrl(icon);
      if (chosenIcon.current === coverFile) {
        chosenIcon.current = null;
        setCoverFile(null);
      }
      savedSlideIds.forEach((id) => storedSlideIds.current.add(id));
      setSavedOutline(JSON.stringify(outline));
      setChangedSlides((current) => Object.fromEntries(
        Object.entries(current).filter(([id, version]) => version !== changedSlides[id]),
      ));
      setSaveFailure(undefined);
      setIsPublished(saved.isPublished);
      queryClient.invalidateQueries({ queryKey: courseKeys.all });
      if (!courseId) {
        savedCourseId.current = saved.id;
        setLoadedCourseId(saved.id);
        navigate(`/courses/course-studio/${saved.id}`, { replace: true });
      }
    } catch (error) {
      if (session.signal.aborted) return;
      const message = (error as { response?: { data?: { message?: string } } }).response?.data?.message;
      setSaveFailure({
        draftSignature,
        coverFile,
        changedSlides,
        message: message || (error instanceof Error ? error.message : "Could not save the course"),
      });
    } finally {
      saving.current = false;
      if (!editorSession.current?.signal.aborted) setIsSaving(false);
    }
  }, [canSave, rememberCurrentCanvas, draft, coverFile, changedSlides, courseId, newCourseId, draftSignature, queryClient, navigate]);

  useEffect(() => {
    if (!canSave || isSaving || isPublishing || saveError) return;
    const timeout = window.setTimeout(() => void saveDraft(), AUTOSAVE_DELAY_MS);
    return () => window.clearTimeout(timeout);
  }, [canSave, isSaving, isPublishing, saveError, saveDraft]);

  const handlePublish = async () => {
    if (!courseId || isPublished || hasUnsavedChanges || saving.current) return;
    const session = editorSession.current;
    if (!session || session.signal.aborted) return;
    saving.current = true;
    setIsPublishing(true);
    try {
      const response = await publishCourseStudio(courseId);
      if (session.signal.aborted) return;
      if (!response.data?.isPublished || response.statusCode >= 400) {
        throw new Error(response.message || "Could not publish the course");
      }
      setIsPublished(true);
      void queryClient.invalidateQueries({ queryKey: courseKeys.all });
      toast.success("Course published");
    } catch (error) {
      if (session.signal.aborted) return;
      const message = (error as { response?: { data?: { message?: string } } }).response?.data?.message;
      toast.error(message || (error instanceof Error ? error.message : "Could not publish the course"));
    } finally {
      saving.current = false;
      if (!editorSession.current?.signal.aborted) setIsPublishing(false);
    }
  };

  const saveStatus = isSaving ? "Saving…"
    : saveError ? "Autosave failed"
    : missingOutlineTitle ? "Name each section, chapter, and slide to save"
    : hasUnsavedChanges ? "Changes queued"
    : "Saved";

  const handleExportPng = async () => {
    if (!canvasRef.current) return;
    try {
      const blob = await canvasRef.current.exportHighResBlob(2);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(activeSlide?.title || courseTitle || "slide").toLowerCase().replace(/\s+/g, "-")}.png`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Exported high-res PNG image");
    } catch (err) {
      toast.error("Failed to export image");
    }
  };

  if (courseId && loadedCourseId !== courseId) {
    return (
      <main className="grid min-h-dvh place-content-center gap-3 bg-slate-100 text-center text-sm text-slate-700">
        <p role={loadError ? "alert" : "status"}>{loadError ? "Could not load this course" : "Loading course…"}</p>
        {loadError && <Link to="/courses" className="font-semibold text-blue-700">Back to courses</Link>}
      </main>
    );
  }

  return (
    <div className="h-dvh w-full overflow-hidden flex flex-col bg-slate-100 select-none">
      {/* ── Studio Top Header Bar ────────────────────────────────────────── */}
      <header className="flex shrink-0 flex-wrap items-center justify-between border-b border-slate-200 bg-white px-2 shadow-xs z-30 lg:h-14 lg:flex-nowrap lg:px-4">
        {/* Left: Back & Slide Title */}
        <div className="flex min-w-0 flex-1 items-center space-x-3 py-1 pr-2">
          <button
            onClick={() => navigate("/courses")}
            aria-label="Back to courses"
            title="Return to Courses"
            className="group flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-sm transition hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700"
          >
            <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" />
          </button>

          <div className="h-5 w-px bg-slate-200" />

          {/* Inline Editable Title */}
          {isEditingTitle ? (
            <input
              type="text"
              aria-label="Course title"
              value={courseTitle}
              autoFocus
              onBlur={() => setIsEditingTitle(false)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === "Escape") {
                  setIsEditingTitle(false);
                }
              }}
              onChange={(e) => {
                setCourseTitle(e.target.value);
              }}
              className="min-w-0 flex-1 text-sm font-semibold text-slate-900 border border-blue-400 rounded px-2 py-0.5 outline-hidden focus:ring-2 focus:ring-blue-500/20"
            />
          ) : (
            <button
              type="button"
              onClick={() => setIsEditingTitle(true)}
              className="group flex min-w-0 flex-1 items-center space-x-1.5 cursor-pointer px-2 py-1 rounded hover:bg-slate-50"
              title={`${courseTitle} (Click to rename)`}
            >
              <span className="text-sm font-semibold text-slate-800 tracking-tight truncate block">
                {courseTitle.trim() || UNTITLED_COURSE}
              </span>
              <span className="text-xs text-slate-400 group-hover:text-blue-600 transition shrink-0">
                ✏️
              </span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowProperties((open) => !open)}
          aria-pressed={showProperties}
          className="flex items-center gap-1 rounded-md px-2 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 lg:hidden"
        >
          <SlidersHorizontal className="h-4 w-4" />
          Properties
        </button>

        <div className="flex w-full items-center space-x-2 overflow-x-auto py-1 [&>*]:shrink-0 lg:w-auto lg:shrink-0">
          <div className="flex items-center space-x-1 bg-slate-50 p-0.5 rounded-lg border border-slate-200">
            <button
              onClick={handleUndo}
              disabled={!canUndo}
              title="Undo (Ctrl+Z)"
              className={`p-1.5 rounded transition ${
                canUndo
                  ? "text-slate-700 hover:bg-white hover:shadow-2xs"
                  : "text-slate-300 cursor-not-allowed"
              }`}
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              onClick={handleRedo}
              disabled={!canRedo}
              title="Redo (Ctrl+Y)"
              className={`p-1.5 rounded transition ${
                canRedo
                  ? "text-slate-700 hover:bg-white hover:shadow-2xs"
                  : "text-slate-300 cursor-not-allowed"
              }`}
            >
              <Redo2 className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center space-x-1 bg-slate-50 p-0.5 rounded-lg border border-slate-200 text-xs">
            <button
              onClick={handleZoomOut}
              title="Zoom Out (Ctrl -)"
              className="p-1.5 text-slate-700 hover:bg-white rounded transition hover:shadow-2xs"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={() => handleSetZoom(1.0)}
              title="Click to reset to 100%"
              className="px-2 py-0.5 font-semibold text-slate-800 hover:bg-white rounded transition hover:shadow-2xs min-w-[50px] text-center"
            >
              {zoomPercent}%
            </button>

            <button
              onClick={handleZoomIn}
              title="Zoom In (Ctrl +)"
              className="p-1.5 text-slate-700 hover:bg-white rounded transition hover:shadow-2xs"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={handleResetFit}
              title="Fit Artboard to Viewport (Ctrl+0)"
              className="flex items-center space-x-1 px-2 py-1 text-slate-600 hover:text-blue-700 hover:bg-white rounded transition hover:shadow-2xs ml-0.5 font-medium"
            >
              <Maximize2 className="w-3 h-3" />
              <span className="text-[11px]">Fit</span>
            </button>
          </div>

          <button
            onClick={() => setShowGrid((g) => !g)}
            title={showGrid ? "Hide Grid" : "Show Grid"}
            className={`p-1.5 rounded-lg border transition ${
              showGrid
                ? "bg-blue-50 text-blue-700 border-blue-200"
                : "bg-slate-50 text-slate-500 border-slate-200 hover:text-slate-900"
            }`}
          >
            <Grid className="w-4 h-4" />
          </button>

          <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 text-xs">
            <button
              onClick={() => handleChangeRatio("16:9")}
              className={`flex items-center space-x-1.5 px-2.5 py-1 rounded-md transition font-medium ${
                ratio === "16:9"
                  ? "bg-white text-blue-700 shadow-xs font-semibold"
                  : "text-slate-600 hover:text-slate-900"
              }`}
              title="16:9 Landscape Presentation (1920 × 1080)"
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>16:9</span>
            </button>

            <button
              onClick={() => handleChangeRatio("9:16")}
              className={`flex items-center space-x-1.5 px-2.5 py-1 rounded-md transition font-medium ${
                ratio === "9:16"
                  ? "bg-white text-blue-700 shadow-xs font-semibold"
                  : "text-slate-600 hover:text-slate-900"
              }`}
              title="9:16 Mobile Story (1080 × 1920)"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>9:16</span>
            </button>

            <button
              onClick={() => handleChangeRatio("4:3")}
              className={`flex items-center space-x-1.5 px-2.5 py-1 rounded-md transition font-medium ${
                ratio === "4:3"
                  ? "bg-white text-blue-700 shadow-xs font-semibold"
                  : "text-slate-600 hover:text-slate-900"
              }`}
              title="4:3 Standard (1440 × 1080)"
            >
              <Square className="w-3.5 h-3.5" />
              <span>4:3</span>
            </button>
          </div>

          <button
            onClick={handleExportPng}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-100 rounded-lg border border-slate-200 transition flex items-center space-x-1.5"
            title="Download Lossless 2x PNG"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span>Export PNG</span>
          </button>

          {(courseId || hasUnsavedChanges) && (
            <span
              role="status"
              title={saveError}
              className={`rounded px-2 py-1 text-xs ${saveError ? "bg-red-50 text-red-700" : "bg-slate-100 text-slate-700"}`}
            >
              {isPublished ? "Published" : "Draft"} · {saveStatus}
            </span>
          )}
          {saveError && (
            <button
              type="button"
              onClick={() => setSaveFailure(undefined)}
              className="rounded-lg border border-blue-200 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-50"
            >
              Retry autosave
            </button>
          )}
          {courseId && !isPublished && (
            <button
              type="button"
              onClick={handlePublish}
              disabled={hasUnsavedChanges || isSaving || isPublishing}
              className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {isPublishing ? "Publishing…" : "Publish"}
            </button>
          )}
        </div>
      </header>

      {/* ── Studio Body: design rail, course sidebar, canvas, inspector ─ */}
      <div className="flex min-h-0 flex-1 overflow-hidden relative">
        <StudioToolDock
          isPenActive={isPenActive}
          onTogglePenTool={() => {
            canvasRef.current?.togglePenTool();
            setIsPenActive(canvasRef.current?.isPenActive ?? false);
          }}
          onAddBentCard={(radii, title, fill) => {
            canvasRef.current?.addBentCard(radii, title, fill);
            updateHistoryState();
          }}
          onAddOrganicBlob={() => {
            canvasRef.current?.addOrganicBlob();
            updateHistoryState();
          }}
          onAddWavyDivider={() => {
            canvasRef.current?.addWavyDivider();
            updateHistoryState();
          }}
          onAddShieldBadge={() => {
            canvasRef.current?.addShieldBadge();
            updateHistoryState();
          }}
          onAddSpeechBubble={() => {
            canvasRef.current?.addSpeechBubble();
            updateHistoryState();
          }}
          onAddChevronArrow={() => {
            canvasRef.current?.addChevronArrow();
            updateHistoryState();
          }}
          onAddPhotoCard={(url, title) => {
            const canvas = canvasRef.current?.getFabricCanvas();
            const active = canvas?.getActiveObject();
            if (
              active &&
              active.type !== "activeselection" &&
              active.type !== "group" &&
              ("cornerRadii" in active ||
                "shapeType" in active ||
                "_renderPathCommands" in active ||
                "embeddedImage" in active)
            ) {
              ImageEngine.setShapeEmbeddedImage(active, {
                url,
                name: title || "Masked Photo",
                naturalWidth: 800,
                naturalHeight: 600,
                fitMode: "cover",
                zoom: 1.0,
                panX: 0,
                panY: 0,
                opacity: 1.0,
                filters: { ...DEFAULT_IMAGE_FILTERS },
              });
              // Force selection state refresh
              setSelectedObject(active);
              canvas?.requestRenderAll();
              updateHistoryState();
              const label =
                (active as unknown as { shapeType?: string }).shapeType ||
                "shape";
              toast.success(`Photo masked into ${label}!`);
            } else {
              canvasRef.current?.addPhotoCard(url, title);
              updateHistoryState();
            }
          }}
          onAddHeading={(text, size) => {
            canvasRef.current?.addText(text || "Slide Title", size || 36);
            updateHistoryState();
          }}
          onAddCurvedText={(text, curvature, size, options) => {
            canvasRef.current?.addCurvedText(
              text || "Curved Headline",
              curvature ?? 45,
              size ?? 36,
              options
            );
            updateHistoryState();
          }}
          onAddBodyText={(text) => {
            canvasRef.current?.addText(
              text || "Double click to edit body description.",
              18
            );
            updateHistoryState();
          }}
          onAddSvgAsset={(svgString, name) => {
            canvasRef.current?.addSvgAsset(svgString, name);
            updateHistoryState();
          }}
          onAddConnectorLine={() => {
            canvasRef.current?.addConnectorLine();
            updateHistoryState();
          }}
          currentSlideTitle={activeSlide?.title || courseTitle || "Untitled course"}
          onGetCanvasJson={() => canvasRef.current?.getCanvasJson() ?? {}}
          onLoadTemplateJson={async (json) => {
            await canvasRef.current?.loadCanvasJson(json);
            markCanvasChanged();
            updateHistoryState();
            toast.success("Template loaded onto canvas!");
          }}
          canvas={canvasRef.current?.getFabricCanvas() ?? null}
          selectedObject={selectedObject}
          onSelectObject={(obj) => setSelectedObject(obj)}
          onModify={() => {
            markCanvasChanged();
            updateHistoryState();
          }}
        />

        <CourseStudioOutline
          shortName={shortName}
          description={description}
          coverUrl={coverPreview || coverUrl}
          sections={sections}
          activeSlideId={activeSlideId}
          onShortName={setShortName}
          onDescription={setDescription}
          onCover={(file) => {
            chosenIcon.current = file;
            setCoverFile(file);
          }}
          onRenameSection={(sectionId, title) =>
            setSections((current) =>
              current.map((section) =>
                section.id === sectionId ? { ...section, title } : section
              )
            )
          }
          onRenameChapter={(sectionId, chapterId, title) =>
            setSections((current) =>
              current.map((section) =>
                section.id === sectionId
                  ? {
                      ...section,
                      chapters: section.chapters.map((chapter) =>
                        chapter.id === chapterId ? { ...chapter, title } : chapter
                      ),
                    }
                  : section
              )
            )
          }
          onRenameSlide={(slideId, title) =>
            setSections((current) =>
              current.map((section) => ({
                ...section,
                chapters: section.chapters.map((chapter) => ({
                  ...chapter,
                  slides: chapter.slides.map((slide) =>
                    slide.id === slideId ? { ...slide, title, placeholder: false } : slide
                  ),
                })),
              }))
            )
          }
          onAddSection={handleAddSection}
          onAddChapter={handleAddChapter}
          onAddSlide={handleAddSlide}
          onSelectSlide={handleSelectSlide}
        />

        <main className="min-w-0 flex-1 relative overflow-hidden">
          <SlideStudioCanvas
            ref={canvasRef}
            ratio={ratio}
            showGrid={showGrid}
            background={backgroundState}
            onViewportChange={setZoom}
            onHistoryChange={handleHistoryChange}
            onCanvasChange={markCanvasChanged}
            onSelectionChange={(active) => {
              setSelectedObject(active);
            }}
          />
          {(isLoadingSlide || slideLoadError) && (
            <div className="absolute inset-0 z-10 grid place-content-center bg-slate-100 text-sm text-slate-700">
              <p role={slideLoadError ? "alert" : "status"}>
                {slideLoadError ? "Could not load the slide design" : "Loading slide…"}
              </p>
            </div>
          )}
          {isUploadedFileSlide && (
            <div className="absolute inset-0 z-10 grid place-content-center gap-2 bg-slate-100 px-6 text-center text-sm text-slate-700">
              <p>This slide uses an uploaded file.</p>
              <Link
                to={`/courses/builder?courseId=${encodeURIComponent(courseId ?? "")}`}
                className="font-semibold text-blue-700"
              >
                Open in Course Builder
              </Link>
            </div>
          )}
        </main>

        <div className={`${showProperties ? "flex" : "hidden"} absolute inset-y-0 right-0 z-30 max-w-full overflow-y-auto bg-white shadow-lg lg:static lg:z-20 lg:flex lg:shrink-0 lg:shadow-none`}>
          <CardPropertyInspector
            canvas={canvasRef.current?.getFabricCanvas() ?? null}
            selectedObject={selectedObject}
            onModify={() => {
              markCanvasChanged();
              updateHistoryState();
            }}
            backgroundState={backgroundState}
            onBackgroundChange={(newBg) => {
              setBackgroundState(newBg);
              markCanvasChanged();
            }}
            aspectRatioLabel={ratio}
            slideTransition={slideTransition}
            onSlideTransitionChange={(tr) => {
              setSlideTransition(tr);
              markCanvasChanged();
            }}
          />
        </div>
      </div>
    </div>
  );
}
