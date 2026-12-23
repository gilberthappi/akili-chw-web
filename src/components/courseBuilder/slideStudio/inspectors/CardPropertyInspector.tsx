import React, { useState, useEffect } from "react";
import { Canvas as FabricCanvas, IText, Textbox, Path, Group, type FabricObject } from "fabric";
import { CUSTOM_CANVAS_PROPERTIES } from "../engine/constants";
import { BentCard, CornerRadii } from "../shapes/BentCard";
import { regenerateBlobPath } from "../shapes/OrganicBlob";
import { ColorPickerPopover } from "./ColorPickerPopover";
import { CornerRadiusControl } from "./CornerRadiusControl";
import { LightingInspector } from "./LightingInspector";
import { SlideBackgroundInspector } from "./SlideBackgroundInspector";
import { ImageMaskingInspector } from "./ImageMaskingInspector";
import { TypographyInspector } from "./TypographyInspector";
import { SvgColorInspector } from "./SvgColorInspector";
import { ArtboardBackgroundState } from "../media/types";
import { SlideTransitionType } from "../animation/types";
import { LayerTreePanel } from "../layers/LayerTreePanel";
import { AnimationInspector } from "./AnimationInspector";
import { groupActiveSelection, ungroupActiveGroup } from "../engine/useGroupEngine";
import {
  Layers,
  Trash2,
  Copy,
  Shuffle,
  Sliders,
  Folder,
  Ungroup,
  Sparkles,
} from "lucide-react";

interface CardPropertyInspectorProps {
  canvas: FabricCanvas | null;
  selectedObject: FabricObject | null;
  onModify: () => void;
  backgroundState?: ArtboardBackgroundState;
  onBackgroundChange?: (bg: ArtboardBackgroundState) => void;
  aspectRatioLabel?: string;
  slideTransition?: SlideTransitionType;
  onSlideTransitionChange?: (transition: SlideTransitionType) => void;
}

export const CardPropertyInspector: React.FC<CardPropertyInspectorProps> = ({
  canvas,
  selectedObject,
  onModify,
  backgroundState,
  onBackgroundChange,
  aspectRatioLabel,
  slideTransition,
  onSlideTransitionChange,
}) => {
  // Local Inspector States
  const [fillColor, setFillColor] = useState<string>("#ffffff");
  const [opacity, setOpacity] = useState<number>(1);
  const [strokeColor, setStrokeColor] = useState<string>("#e2e8f0");
  const [strokeWidth, setStrokeWidth] = useState<number>(2);
  const [strokeStyle, setStrokeStyle] = useState<"solid" | "dashed" | "dotted">("solid");
  const [strokeLineCap, setStrokeLineCap] = useState<"round" | "square" | "butt">("round");
  const [cornerRadii, setCornerRadii] = useState<CornerRadii>([24, 24, 24, 24]);
  const [fontSize, setFontSize] = useState<number>(32);
  const [fontFamily, setFontFamily] = useState<string>("Arial");
  const [width, setWidth] = useState<number>(0);
  const [height, setHeight] = useState<number>(0);
  const [posX, setPosX] = useState<number>(0);
  const [posY, setPosY] = useState<number>(0);
  const [angle, setAngle] = useState<number>(0);
  const [inspectorTab, setInspectorTab] = useState<"design" | "animate" | "layers">("design");
  const [blendMode, setBlendMode] = useState<string>("source-over");

  // Sync state whenever selectedObject changes or transforms
  useEffect(() => {
    if (!selectedObject) return;

    // Blend mode
    setBlendMode(selectedObject.globalCompositeOperation || "source-over");

    // Fill
    const fill = typeof selectedObject.fill === "string" ? selectedObject.fill : "#ffffff";
    setFillColor(fill);

    // Opacity
    setOpacity(selectedObject.opacity ?? 1);

    // Stroke
    const stroke = typeof selectedObject.stroke === "string" ? selectedObject.stroke : "#e2e8f0";
    setStrokeColor(stroke);
    setStrokeWidth(selectedObject.strokeWidth ?? 0);
    setStrokeLineCap((selectedObject.strokeLineCap as "round" | "square" | "butt") || "round");

    // Stroke dash
    if (selectedObject.strokeDashArray && selectedObject.strokeDashArray.length > 0) {
      if (selectedObject.strokeDashArray[0] === 3) {
        setStrokeStyle("dotted");
      } else {
        setStrokeStyle("dashed");
      }
    } else {
      setStrokeStyle("solid");
    }

    // Corner Radii (if BentCard)
    if (selectedObject instanceof BentCard || "cornerRadii" in selectedObject) {
      const radii = (selectedObject as BentCard).cornerRadii;
      if (Array.isArray(radii) && radii.length === 4) {
        setCornerRadii([...radii]);
      }
    }

    // Text properties (if IText or Textbox)
    if (selectedObject instanceof IText || selectedObject instanceof Textbox) {
      setFontSize(selectedObject.fontSize || 32);
      setFontFamily(selectedObject.fontFamily || "Arial");
    }

    // Transform dimensions and coordinates
    const syncTransform = () => {
      setWidth(Math.round(selectedObject.getScaledWidth()));
      setHeight(Math.round(selectedObject.getScaledHeight()));
      setPosX(Math.round(selectedObject.left || 0));
      setPosY(Math.round(selectedObject.top || 0));
      setAngle(Math.round(selectedObject.angle || 0));
    };

    syncTransform();

    if (canvas) {
      canvas.on("object:moving", syncTransform);
      canvas.on("object:scaling", syncTransform);
      canvas.on("object:resizing", syncTransform);
      canvas.on("text:changed", syncTransform);
      canvas.on("object:rotating", syncTransform);
      canvas.on("object:modified", syncTransform);
    }

    return () => {
      if (canvas) {
        canvas.off("object:moving", syncTransform);
        canvas.off("object:scaling", syncTransform);
        canvas.off("object:resizing", syncTransform);
        canvas.off("text:changed", syncTransform);
        canvas.off("object:rotating", syncTransform);
        canvas.off("object:modified", syncTransform);
      }
    };
  }, [selectedObject, canvas]);

  const topTabs = (
    <div className="flex border-b border-slate-200 bg-slate-50/80 p-1 shrink-0">
      <button
        type="button"
        onClick={() => setInspectorTab("design")}
        className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition text-center flex items-center justify-center space-x-1 ${
          inspectorTab === "design"
            ? "bg-white text-blue-600 shadow-2xs"
            : "text-slate-500 hover:text-slate-900"
        }`}
        title="Design properties"
      >
        <Sliders className="w-3.5 h-3.5" />
        <span>Design</span>
      </button>

      <button
        type="button"
        onClick={() => setInspectorTab("animate")}
        className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition text-center flex items-center justify-center space-x-1 ${
          inspectorTab === "animate"
            ? "bg-white text-blue-600 shadow-2xs"
            : "text-slate-500 hover:text-slate-900"
        }`}
        title="Element entrance animations & slide transitions"
      >
        <Sparkles className="w-3.5 h-3.5" />
        <span>Animate</span>
      </button>

      <button
        type="button"
        onClick={() => setInspectorTab("layers")}
        className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition text-center flex items-center justify-center space-x-1 ${
          inspectorTab === "layers"
            ? "bg-white text-blue-600 shadow-2xs"
            : "text-slate-500 hover:text-slate-900"
        }`}
        title="Layers & z-index hierarchy"
      >
        <Layers className="w-3.5 h-3.5" />
        <span>Layers</span>
      </button>
    </div>
  );

  if (inspectorTab === "animate") {
    return (
      <aside className="w-72 bg-white border-l border-slate-200 flex flex-col select-none flex-shrink-0 z-20 shadow-xs h-full">
        {topTabs}
        <AnimationInspector
          canvas={canvas}
          selectedObject={selectedObject}
          onModify={onModify}
          slideTransition={slideTransition}
          onSlideTransitionChange={onSlideTransitionChange}
        />
      </aside>
    );
  }

  if (inspectorTab === "layers") {
    return (
      <aside className="w-72 bg-white border-l border-slate-200 flex flex-col select-none flex-shrink-0 z-20 shadow-xs h-full">
        {topTabs}
        <LayerTreePanel
          canvas={canvas}
          selectedObject={selectedObject}
          onSelectObject={() => onModify()}
          onModify={onModify}
        />
      </aside>
    );
  }

  if (!selectedObject || !canvas) {
    if (backgroundState && onBackgroundChange) {
      return (
        <SlideBackgroundInspector
          background={backgroundState}
          onChange={onBackgroundChange}
          aspectRatioLabel={aspectRatioLabel}
          topSlot={topTabs}
        />
      );
    }
    return (
      <aside className="w-72 bg-white border-l border-slate-200 flex flex-col select-none flex-shrink-0 z-20 shadow-xs h-full">
        {topTabs}
        <div className="flex-1 p-5 flex flex-col items-center justify-center text-center">
          <div className="w-12 h-12 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-center text-slate-400 mb-3 shadow-2xs">
            <Layers className="w-6 h-6" />
          </div>
          <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider mb-1">
            No Element Selected
          </h3>
          <p className="text-xs text-slate-400 max-w-[200px]">
            Click on any card, shape, or heading on the slide to edit its geometry, bending, and colors.
          </p>
        </div>
      </aside>
    );
  }

  // Type Detection Flags
  const isGroup = selectedObject.type === "activeselection" || selectedObject.type === "group";
  const isCard = selectedObject instanceof BentCard || "cornerRadii" in selectedObject;
  const isText = selectedObject instanceof IText || selectedObject instanceof Textbox || selectedObject.type === "i-text" || selectedObject.type === "textbox";
  const shapeType = (selectedObject as unknown as { shapeType?: string }).shapeType;
  const isBlob = shapeType === "OrganicBlob";
  const isWave = shapeType === "WavyDivider";
  const isShield = shapeType === "ShieldBadge";
  const isBubble = shapeType === "SpeechBubble";
  const isChevron = shapeType === "ChevronArrow";
  const isPath = selectedObject instanceof Path || selectedObject.type === "path";
  const isSvgAsset = Boolean(
    (selectedObject as any).customType === "svg-asset" ||
    (selectedObject as any).isSvgAsset
  );
  const isConnector = shapeType === "ConnectorLine";
  const isStrokeable =
    !isSvgAsset &&
    (isCard || isPath || isBlob || isWave || isShield || isBubble || isChevron || isConnector);

  const getElementTitle = () => {
    if (isSvgAsset) return (selectedObject as any).svgName || "Vector Graphic";
    if (isConnector) return "Workflow Connector";
    if (isGroup) return `Multi-Selection (${(selectedObject as unknown as { _objects?: unknown[] })._objects?.length ?? ""})`;
    if (isCard) return "Container Card";
    if (isBlob) return "Organic Blob";
    if (isWave) return "Wave Divider";
    if (isShield) return "Medical Shield";
    if (isBubble) return "Speech Bubble";
    if (isChevron) return "Process Chevron";
    if (isText) return "Typography";
    if (isPath) return "Vector Path";
    return "Canvas Object";
  };

  // Property Handlers
  const handlePosXChange = (val: number) => {
    const num = isNaN(val) ? 0 : val;
    setPosX(num);
    selectedObject.set("left", num);
    selectedObject.setCoords();
    canvas.requestRenderAll();
    onModify();
  };

  const handlePosYChange = (val: number) => {
    const num = isNaN(val) ? 0 : val;
    setPosY(num);
    selectedObject.set("top", num);
    selectedObject.setCoords();
    canvas.requestRenderAll();
    onModify();
  };

  const handleWidthChange = (val: number) => {
    const num = Math.max(10, isNaN(val) ? 10 : val);
    if (selectedObject instanceof BentCard || selectedObject instanceof Textbox) {
      const left = selectedObject.getPositionByOrigin("left", "top");
      selectedObject.set("width", Math.max(1, num / selectedObject.scaleX - selectedObject.strokeWidth));
      selectedObject.setPositionByOrigin(left, "left", "top");
    } else {
      selectedObject.scaleToWidth(num);
    }
    selectedObject.setCoords();
    canvas.requestRenderAll();
    canvas.fire("object:modified", { target: selectedObject });
    onModify();
  };

  const handleHeightChange = (val: number) => {
    const num = Math.max(10, isNaN(val) ? 10 : val);
    if (selectedObject instanceof BentCard) {
      const top = selectedObject.getPositionByOrigin("left", "top");
      selectedObject.set("height", Math.max(1, num / selectedObject.scaleY - selectedObject.strokeWidth));
      selectedObject.setPositionByOrigin(top, "left", "top");
    } else {
      selectedObject.scaleToHeight(num);
    }
    selectedObject.setCoords();
    canvas.requestRenderAll();
    canvas.fire("object:modified", { target: selectedObject });
    onModify();
  };

  const handleAngleChange = (val: number) => {
    const num = isNaN(val) ? 0 : val;
    setAngle(num);
    selectedObject.set("angle", num);
    selectedObject.setCoords();
    canvas.requestRenderAll();
    onModify();
  };

  const handleFillChange = (newColor: string) => {
    setFillColor(newColor);
    selectedObject.set("fill", newColor);
    canvas.requestRenderAll();
    onModify();
  };

  const handleOpacityChange = (val: number) => {
    setOpacity(val);
    selectedObject.set("opacity", val);
    canvas.requestRenderAll();
    onModify();
  };

  const handleBlendModeChange = (val: string) => {
    setBlendMode(val);
    selectedObject.set("globalCompositeOperation", val as GlobalCompositeOperation);
    canvas.requestRenderAll();
    onModify();
  };

  const handleGroupSelection = () => {
    if (!canvas) return;
    groupActiveSelection(canvas);
    onModify();
  };

  const handleUngroupSelection = () => {
    if (!canvas) return;
    ungroupActiveGroup(canvas);
    onModify();
  };

  const handleStrokeColorChange = (newColor: string) => {
    setStrokeColor(newColor);
    selectedObject.set("stroke", newColor);
    canvas.requestRenderAll();
    onModify();
  };

  const handleStrokeWidthChange = (val: number) => {
    setStrokeWidth(val);
    selectedObject.set("strokeWidth", val);
    if (val > 0 && !selectedObject.stroke) {
      selectedObject.set("stroke", strokeColor || "#e2e8f0");
    }
    canvas.requestRenderAll();
    onModify();
  };

  const handleStrokeStyleChange = (style: "solid" | "dashed" | "dotted") => {
    setStrokeStyle(style);
    if (style === "dashed") {
      selectedObject.set("strokeDashArray", [8, 8]);
    } else if (style === "dotted") {
      selectedObject.set("strokeDashArray", [3, 3]);
    } else {
      selectedObject.set("strokeDashArray", undefined);
    }
    canvas.requestRenderAll();
    onModify();
  };

  const handleStrokeLineCapChange = (cap: "round" | "square" | "butt") => {
    setStrokeLineCap(cap);
    selectedObject.set("strokeLineCap", cap);
    canvas.requestRenderAll();
    onModify();
  };

  const handleCornerRadiiChange = (radii: CornerRadii) => {
    setCornerRadii(radii);
    if (selectedObject instanceof BentCard || "setCornerRadii" in selectedObject) {
      (selectedObject as BentCard).setCornerRadii(radii);
    } else if ("rx" in selectedObject && "ry" in selectedObject) {
      (selectedObject as unknown as { rx: number; ry: number }).rx = radii[0];
      (selectedObject as unknown as { rx: number; ry: number }).ry = radii[0];
    }
    canvas.requestRenderAll();
    onModify();
  };

  const handleFontSizeChange = (size: number) => {
    const val = Math.max(8, isNaN(size) ? 16 : size);
    setFontSize(val);
    if (selectedObject instanceof IText || selectedObject instanceof Textbox) {
      selectedObject.set("fontSize", val);
      selectedObject.setCoords();
      canvas.requestRenderAll();
      onModify();
    }
  };

  const handleFontFamilyChange = (family: string) => {
    setFontFamily(family);
    if (selectedObject instanceof IText || selectedObject instanceof Textbox) {
      selectedObject.set("fontFamily", family);
      selectedObject.setCoords();
      canvas.requestRenderAll();
      onModify();
    }
  };

  const handleShuffleBlob = () => {
    if (isBlob && selectedObject instanceof Path) {
      regenerateBlobPath(selectedObject);
      canvas.requestRenderAll();
      onModify();
    }
  };

  const handleDelete = () => {
    canvas.remove(selectedObject);
    canvas.discardActiveObject();
    canvas.requestRenderAll();
    onModify();
  };

  const handleDuplicate = () => {
    selectedObject.clone(CUSTOM_CANVAS_PROPERTIES).then((cloned) => {
      cloned.set({
        left: (cloned.left || 0) + 30,
        top: (cloned.top || 0) + 30,
      });
      canvas.add(cloned);
      canvas.setActiveObject(cloned);
      canvas.requestRenderAll();
      onModify();
    });
  };

  return (
    <aside className="w-72 bg-white border-l border-slate-200 overflow-y-auto flex flex-col select-none flex-shrink-0 z-20 shadow-xs divide-y divide-slate-100">
      {topTabs}

      {/* ── Group / Ungroup Action Banners ───────────────────────────────── */}
      {selectedObject.type === "activeselection" && (
        <div className="p-3 bg-blue-50/60 border-b border-blue-100 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Folder className="w-4 h-4 text-blue-600" />
            <span className="text-xs font-bold text-blue-900">Multi-Selected</span>
          </div>
          <button
            type="button"
            onClick={handleGroupSelection}
            className="px-2.5 py-1 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg shadow-2xs transition flex items-center space-x-1"
            title="Group Selected Objects (Ctrl+G)"
          >
            <Folder className="w-3 h-3" />
            <span>Group</span>
          </button>
        </div>
      )}

      {selectedObject.type === "group" && (
        <div className="p-3 bg-indigo-50/60 border-b border-indigo-100 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Folder className="w-4 h-4 text-indigo-600" />
            <span className="text-xs font-bold text-indigo-900">Group Container</span>
          </div>
          <button
            type="button"
            onClick={handleUngroupSelection}
            className="px-2.5 py-1 text-xs font-semibold text-indigo-700 bg-white hover:bg-indigo-50 border border-indigo-200 rounded-lg shadow-2xs transition flex items-center space-x-1"
            title="Ungroup into individual elements (Ctrl+Shift+G)"
          >
            <Ungroup className="w-3 h-3" />
            <span>Ungroup</span>
          </button>
        </div>
      )}

      {/* ── Header: Element Title & Quick Actions ────────────────────────── */}
      <div className="p-4 flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <span className="w-2 h-2 rounded-full bg-blue-600" />
          <span className="text-xs font-bold text-slate-900 tracking-tight">
            {getElementTitle()}
          </span>
        </div>

        <div className="flex items-center space-x-1">
          <button
            type="button"
            onClick={handleDuplicate}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-50 rounded-lg transition"
            title="Duplicate (Ctrl+D)"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleDelete}
            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
            title="Delete (Delete)"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* ── Section: Transform & Dimensions ──────────────────────────────── */}
      <div className="p-4 space-y-2.5">
        <span className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
          Transform & Dimensions
        </span>
        <div className="grid grid-cols-2 gap-2 text-xs">
          {/* X */}
          <div className="flex items-center space-x-1.5 bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-200 focus-within:border-blue-500 focus-within:bg-white transition">
            <span className="text-slate-400 font-mono text-[10px] w-3">X</span>
            <input
              type="number"
              value={posX}
              onChange={(e) => handlePosXChange(Number(e.target.value))}
              className="w-full bg-transparent outline-hidden font-mono font-semibold text-slate-800 text-right"
            />
          </div>

          {/* Y */}
          <div className="flex items-center space-x-1.5 bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-200 focus-within:border-blue-500 focus-within:bg-white transition">
            <span className="text-slate-400 font-mono text-[10px] w-3">Y</span>
            <input
              type="number"
              value={posY}
              onChange={(e) => handlePosYChange(Number(e.target.value))}
              className="w-full bg-transparent outline-hidden font-mono font-semibold text-slate-800 text-right"
            />
          </div>

          {/* W */}
          <div className="flex items-center space-x-1.5 bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-200 focus-within:border-blue-500 focus-within:bg-white transition">
            <span className="text-slate-400 font-mono text-[10px] w-3">W</span>
            <input
              type="number"
              min={10}
              value={width}
              onChange={(e) => handleWidthChange(Number(e.target.value))}
              className="w-full bg-transparent outline-hidden font-mono font-semibold text-slate-800 text-right"
            />
          </div>

          {/* H */}
          <div className="flex items-center space-x-1.5 bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-200 focus-within:border-blue-500 focus-within:bg-white transition">
            <span className="text-slate-400 font-mono text-[10px] w-3">H</span>
            <input
              type="number"
              min={10}
              value={height}
              onChange={(e) => handleHeightChange(Number(e.target.value))}
              className="w-full bg-transparent outline-hidden font-mono font-semibold text-slate-800 text-right"
            />
          </div>

          {/* Angle / Rotation */}
          <div className="col-span-2 flex items-center space-x-1.5 bg-slate-50 px-2.5 py-1.5 rounded-lg border border-slate-200 focus-within:border-blue-500 focus-within:bg-white transition">
            <span className="text-slate-400 font-mono text-[10px] w-3">∠</span>
            <input
              type="number"
              value={angle}
              onChange={(e) => handleAngleChange(Number(e.target.value))}
              className="w-full bg-transparent outline-hidden font-mono font-semibold text-slate-800 text-right"
            />
            <span className="text-slate-400 font-mono text-[10px]">deg</span>
          </div>
        </div>
      </div>

      {/* ── Section: Corner Curvature (Only for Bent Cards) ───────────────── */}
      {isCard && (
        <div className="p-4">
          <CornerRadiusControl
            radii={cornerRadii}
            onChange={handleCornerRadiiChange}
          />
        </div>
      )}

      {/* ── Section: Organic Blob Controls ───────────────────────────────── */}
      {isBlob && (
        <div className="p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Organic Spline
            </span>
            <button
              type="button"
              onClick={handleShuffleBlob}
              className="flex items-center space-x-1 px-2.5 py-1 bg-sky-50 text-sky-700 hover:bg-sky-100 border border-sky-200 rounded-lg text-xs font-semibold transition"
              title="Generate a new randomized organic spline curve"
            >
              <Shuffle className="w-3 h-3" />
              <span>Shuffle Shape</span>
            </button>
          </div>
          <span className="block text-[10px] text-slate-400">
            C1-smooth Catmull-Rom spline with randomized radial anchors.
          </span>
        </div>
      )}

      {/* ── Section: Typography Studio (When Text is selected) ──────────── */}
      {selectedObject instanceof IText && (
        <TypographyInspector
          key={
            (selectedObject as unknown as { id?: string }).id ||
            `text-${(selectedObject as unknown as { text?: string }).text?.slice(0, 10)}`
          }
          textObj={selectedObject}
          canvas={canvas}
          onModify={onModify}
        />
      )}

      {/* ── Section: SVG Color Palette Inspector (Multi-color SVGs) ─────── */}
      {isSvgAsset && (
        <>
          <SvgColorInspector
            svgGroup={selectedObject as Group}
            onModify={onModify}
          />
          {/* Opacity Slider for SVG */}
          <div className="p-4 pt-0 space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                Asset Opacity
              </span>
              <span className="font-mono font-semibold text-slate-800">
                {Math.round(opacity * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={opacity}
              onChange={(e) => handleOpacityChange(Number(e.target.value))}
              className="w-full accent-blue-600 cursor-pointer"
            />
          </div>
        </>
      )}

      {/* ── Section: Fill Color & Opacity (For Shapes & Cards) ───────────── */}
      {!isText && !isSvgAsset && (
        <div className="p-4 space-y-3">
          <ColorPickerPopover
            label="Fill Color"
            color={fillColor}
            onChange={handleFillChange}
          />

          {/* Opacity Slider */}
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                Opacity
              </span>
              <span className="font-mono font-semibold text-slate-800">
                {Math.round(opacity * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={opacity}
              onChange={(e) => handleOpacityChange(Number(e.target.value))}
              className="w-full accent-blue-600 cursor-pointer"
            />
          </div>

          {/* Blend Mode */}
          <div className="space-y-1.5 pt-1">
            <span className="block text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Blend Mode
            </span>
            <select
              value={blendMode}
              onChange={(e) => handleBlendModeChange(e.target.value)}
              className="w-full text-xs bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 outline-hidden focus:border-blue-500 font-medium text-slate-800"
            >
              <option value="source-over">Normal</option>
              <option value="multiply">Multiply (Darken)</option>
              <option value="screen">Screen (Lighten)</option>
              <option value="overlay">Overlay (Contrast)</option>
              <option value="darken">Darken</option>
              <option value="lighten">Lighten</option>
            </select>
          </div>
        </div>
      )}

      {!isText && !isSvgAsset && !isConnector && (
        <LightingInspector
          canvas={canvas}
          selectedObject={selectedObject}
          onModify={onModify}
        />
      )}

      {/* ── Section: Image & Masking (For Cards & All Vector Shapes) ───── */}
      {isStrokeable && (
        <ImageMaskingInspector
          key={
            (selectedObject as unknown as { id?: string; shapeType?: string }).id ||
            (selectedObject as unknown as { shapeType?: string }).shapeType ||
            `shape-${(selectedObject as unknown as { type?: string }).type}`
          }
          shape={selectedObject}
          canvas={canvas}
          onModify={onModify}
        />
      )}

      {/* ── Section: Border & Stroke Controls ───────────────────────────── */}
      {isStrokeable && (
        <div className="p-4 space-y-3">
          <ColorPickerPopover
            label="Stroke / Border"
            color={strokeColor}
            onChange={handleStrokeColorChange}
          />

          {/* Stroke Width */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                Stroke Width
              </span>
              <span className="font-mono font-semibold text-slate-800">
                {strokeWidth}px
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={24}
              value={strokeWidth}
              onChange={(e) => handleStrokeWidthChange(Number(e.target.value))}
              className="w-full accent-blue-600 cursor-pointer"
            />
          </div>

          {/* Stroke Style Buttons */}
          <div className="space-y-1.5 pt-1">
            <span className="block text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
              Dash Style
            </span>
            <div className="grid grid-cols-3 gap-1 text-[11px]">
              <button
                type="button"
                onClick={() => handleStrokeStyleChange("solid")}
                className={`px-2 py-1 rounded-md border font-medium transition ${
                  strokeStyle === "solid"
                    ? "bg-blue-50 text-blue-700 border-blue-200 font-semibold"
                    : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                }`}
              >
                Solid
              </button>
              <button
                type="button"
                onClick={() => handleStrokeStyleChange("dashed")}
                className={`px-2 py-1 rounded-md border font-medium transition ${
                  strokeStyle === "dashed"
                    ? "bg-blue-50 text-blue-700 border-blue-200 font-semibold"
                    : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                }`}
              >
                Dashed
              </button>
              <button
                type="button"
                onClick={() => handleStrokeStyleChange("dotted")}
                className={`px-2 py-1 rounded-md border font-medium transition ${
                  strokeStyle === "dotted"
                    ? "bg-blue-50 text-blue-700 border-blue-200 font-semibold"
                    : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                }`}
              >
                Dotted
              </button>
            </div>
          </div>

          {/* Line Cap (Only for vector paths and strokes) */}
          {(isPath || isBlob || isWave) && (
            <div className="space-y-1.5 pt-1">
              <span className="block text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                Line End Cap
              </span>
              <div className="grid grid-cols-3 gap-1 text-[11px]">
                {(["round", "square", "butt"] as const).map((cap) => (
                  <button
                    key={cap}
                    type="button"
                    onClick={() => handleStrokeLineCapChange(cap)}
                    className={`px-2 py-1 rounded-md border font-medium capitalize transition ${
                      strokeLineCap === cap
                        ? "bg-blue-50 text-blue-700 border-blue-200 font-semibold"
                        : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    {cap}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

    </aside>
  );
};
