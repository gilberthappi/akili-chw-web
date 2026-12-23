import { ChangeEvent, useEffect, useId, useRef, useState } from "react";
import { ChevronRight, ImagePlus, Pin, PinOff, Plus } from "lucide-react";

export interface StudioSlideNode {
  id: string;
  title: string;
  placeholder?: boolean;
}

export interface StudioChapterNode {
  id: string;
  title: string;
  slides: StudioSlideNode[];
}

export interface StudioSectionNode {
  id: string;
  title: string;
  chapters: StudioChapterNode[];
}

interface CourseStudioOutlineProps {
  shortName: string;
  description: string;
  coverUrl: string;
  sections: StudioSectionNode[];
  activeSlideId: string;
  onShortName: (value: string) => void;
  onDescription: (value: string) => void;
  onCover: (file: File) => void;
  onRenameSection: (sectionId: string, title: string) => void;
  onRenameChapter: (sectionId: string, chapterId: string, title: string) => void;
  onRenameSlide: (slideId: string, title: string) => void;
  onAddSection: () => void;
  onAddChapter: (sectionId: string) => void;
  onAddSlide: (sectionId: string, chapterId: string) => void;
  onSelectSlide: (slideId: string) => void;
}

const fieldClass =
  "w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-blue-400 focus:bg-white focus:ring-2 focus:ring-blue-500/15";

interface OutlineToggleProps {
  label: string;
  expanded: boolean;
  panelId: string;
  onToggle: () => void;
  showLabel?: boolean;
}

function OutlineToggle({ label, expanded, panelId, onToggle, showLabel }: OutlineToggleProps) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-expanded={expanded}
      aria-controls={panelId}
      onClick={onToggle}
      className="inline-flex shrink-0 items-center gap-1 rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-blue-500"
    >
      <ChevronRight aria-hidden="true" className={`h-3.5 w-3.5 transition-transform ${expanded ? "rotate-90" : ""}`} />
      {showLabel && <span className="text-[11px] font-semibold uppercase tracking-wide">{label}</span>}
    </button>
  );
}

export function CourseStudioOutline({
  shortName,
  description,
  coverUrl,
  sections,
  activeSlideId,
  onShortName,
  onDescription,
  onCover,
  onRenameSection,
  onRenameChapter,
  onRenameSlide,
  onAddSection,
  onAddChapter,
  onAddSlide,
  onSelectSlide,
}: CourseStudioOutlineProps) {
  const coverInputRef = useRef<HTMLInputElement>(null);
  const [pinned, setPinned] = useState(() => window.matchMedia("(min-width: 1024px)").matches);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const open = pinned || hovered || focused;
  const outlineId = useId();
  const [courseInfoExpanded, setCourseInfoExpanded] = useState(true);
  const activeSection = sections.find((section) =>
    section.chapters.some((chapter) => chapter.slides.some((slide) => slide.id === activeSlideId)),
  );
  const activeChapter = activeSection?.chapters.find((chapter) =>
    chapter.slides.some((slide) => slide.id === activeSlideId),
  );
  const activeSectionId = activeSection?.id;
  const activeChapterId = activeChapter?.id;
  const [expandedSectionId, setExpandedSectionId] = useState(activeSectionId);
  const [expandedChapterId, setExpandedChapterId] = useState(activeChapterId);

  useEffect(() => {
    setExpandedSectionId(activeSectionId);
    setExpandedChapterId(activeChapterId);
  }, [activeSectionId, activeChapterId]);

  const handleCover = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    onCover(file);
    event.target.value = "";
  };

  return (
    <div
      className={`relative h-full w-8 shrink-0 transition-[width] duration-200 motion-reduce:transition-none ${
        open ? "lg:w-[272px]" : "lg:w-3"
      }`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={(event) => setFocused(event.target.matches(":focus-visible"))}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setFocused(false);
        }
      }}
    >
    {!pinned && (
      <button
        type="button"
        onClick={() => setPinned(true)}
        className="absolute inset-0 z-30 border-r border-slate-200 bg-white text-xs font-semibold text-slate-600 [writing-mode:vertical-rl] lg:hidden"
      >
        Course outline
      </button>
    )}
    <aside
      className={`absolute inset-y-0 left-0 z-20 flex flex-col overflow-hidden border-r border-slate-200 bg-white transition-[width] duration-200 motion-reduce:transition-none lg:w-full lg:transition-none ${
        pinned ? "w-[min(272px,calc(100vw-104px))] shadow-lg"
        : open ? "invisible w-0 lg:visible lg:shadow-lg"
        : "invisible w-0 lg:visible"
      }`}
    >
      <span
        className={`pointer-events-none absolute left-0.5 top-1/2 -translate-y-1/2 text-[10px] font-semibold tracking-wide text-slate-400 [writing-mode:vertical-rl] ${
          open ? "opacity-0" : "opacity-100"
        }`}
      >
        Course
      </span>
      <div className="border-b border-slate-100 px-3 py-2">
        <div className="flex items-center justify-between">
          <OutlineToggle
            label="Course info"
            expanded={courseInfoExpanded}
            panelId={`${outlineId}-course-info`}
            onToggle={() => setCourseInfoExpanded((current) => !current)}
            showLabel
          />
          <button
            type="button"
            onClick={() => setPinned((current) => !current)}
            aria-pressed={pinned}
            title={pinned ? "Unpin course panel" : "Keep course panel open"}
            className={`rounded-md p-1 transition ${
              pinned
                ? "bg-indigo-50 text-indigo-700"
                : "text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            }`}
          >
            {pinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
          </button>
        </div>
        <div id={`${outlineId}-course-info`} hidden={!courseInfoExpanded}>
          <button
            type="button"
            onClick={() => coverInputRef.current?.click()}
            className="mt-2 flex h-16 w-full items-center gap-2 overflow-hidden rounded-xl border border-dashed border-slate-200 bg-slate-50 px-2 text-left hover:border-blue-300 hover:bg-blue-50/40"
          >
            {coverUrl ? (
              <img src={coverUrl} alt="" className="h-12 w-12 rounded-lg object-cover" />
            ) : (
              <span className="flex h-12 w-12 items-center justify-center rounded-lg bg-white text-slate-400">
                <ImagePlus className="h-4 w-4" />
              </span>
            )}
            <span className="text-xs font-medium text-slate-600">Course icon</span>
          </button>
          <input
            ref={coverInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleCover}
          />
          <label className="mt-2 block text-[11px] font-medium text-slate-500">
            Short name
            <input
              value={shortName}
              onChange={(event) => onShortName(event.target.value)}
              maxLength={40}
              className={`${fieldClass} mt-1`}
            />
          </label>
          <label className="mt-2 block text-[11px] font-medium text-slate-500">
            Description
            <textarea
              value={description}
              onChange={(event) => onDescription(event.target.value)}
              rows={2}
              className={`${fieldClass} mt-1 resize-none`}
            />
          </label>
        </div>
      </div>

      <div className="flex items-center justify-between px-3 py-2">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
          Outline
        </p>
        <button
          type="button"
          onClick={onAddSection}
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-50"
        >
          <Plus className="h-3 w-3" />
          Section
        </button>
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-3 pb-4">
        {sections.map((section, sectionIndex) => (
          <div key={section.id}>
            <div className="flex items-center gap-1">
              <OutlineToggle
                label={section.title || `Section ${sectionIndex + 1}`}
                expanded={expandedSectionId === section.id}
                panelId={`${outlineId}-section-${section.id}`}
                onToggle={() => {
                  setExpandedSectionId(expandedSectionId === section.id ? undefined : section.id);
                  setExpandedChapterId(undefined);
                }}
              />
              <input
                value={section.title}
                onChange={(event) => onRenameSection(section.id, event.target.value)}
                className="min-w-0 flex-1 bg-transparent text-xs font-semibold text-slate-800 outline-none"
                aria-label={`Section ${sectionIndex + 1} title`}
              />
            </div>
            <div
              id={`${outlineId}-section-${section.id}`}
              hidden={expandedSectionId !== section.id}
              className="mt-1 space-y-2 border-l border-slate-200 pl-2"
            >
              {section.chapters.map((chapter, chapterIndex) => (
                <div key={chapter.id}>
                  <div className="flex items-center gap-1">
                    <OutlineToggle
                      label={chapter.title || `Chapter ${chapterIndex + 1}`}
                      expanded={expandedSectionId === section.id && expandedChapterId === chapter.id}
                      panelId={`${outlineId}-chapter-${chapter.id}`}
                      onToggle={() => setExpandedChapterId(expandedChapterId === chapter.id ? undefined : chapter.id)}
                    />
                    <input
                      value={chapter.title}
                      onChange={(event) =>
                        onRenameChapter(section.id, chapter.id, event.target.value)
                      }
                      className="min-w-0 flex-1 bg-transparent text-[11px] font-medium text-slate-600 outline-none"
                      aria-label={`Chapter ${chapterIndex + 1} title`}
                    />
                  </div>
                  <div
                    id={`${outlineId}-chapter-${chapter.id}`}
                    hidden={expandedChapterId !== chapter.id}
                    className="mt-1 space-y-1"
                  >
                    {chapter.slides.map((slide, slideIndex) => {
                      const selected = slide.id === activeSlideId;
                      return (
                        <div
                          key={slide.id}
                          onClick={() => onSelectSlide(slide.id)}
                          className={`flex w-full cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1 text-left ${
                            selected
                              ? "bg-blue-50 ring-1 ring-blue-200"
                              : "hover:bg-slate-50"
                          }`}
                        >
                          <span
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[10px] font-semibold ${
                              selected
                                ? "bg-blue-600 text-white"
                                : "bg-slate-100 text-slate-500"
                            }`}
                          >
                            {slideIndex + 1}
                          </span>
                          <input
                            value={slide.title}
                            onChange={(event) => onRenameSlide(slide.id, event.target.value)}
                            onClick={(event) => event.stopPropagation()}
                            className="min-w-0 flex-1 bg-transparent text-[11px] text-slate-700 outline-none"
                            aria-label={`Slide ${slideIndex + 1} title`}
                          />
                        </div>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() => onAddSlide(section.id, chapter.id)}
                      className="inline-flex items-center gap-1 px-1.5 py-1 text-[11px] font-medium text-slate-500 hover:text-blue-700"
                    >
                      <Plus className="h-3 w-3" />
                      Slide
                    </button>
                  </div>
                </div>
              ))}
              <button
                type="button"
                onClick={() => onAddChapter(section.id)}
                className="inline-flex items-center gap-1 px-1 py-1 text-[11px] font-medium text-slate-500 hover:text-blue-700"
              >
                <Plus className="h-3 w-3" />
                Chapter
              </button>
            </div>
          </div>
        ))}
      </div>
    </aside>
    </div>
  );
}
