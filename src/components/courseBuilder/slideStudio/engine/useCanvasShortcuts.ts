import { useEffect } from "react";
import { ActiveSelection, Canvas as FabricCanvas, IText, Point } from "fabric";

const arrowDirections: Record<string, readonly [number, number]> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
};

interface UseCanvasShortcutsProps {
  canvas: FabricCanvas | null;
  onUndo: () => void;
  onRedo: () => void;
  onResetFit: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onDeleteSelected: () => void;
  onDuplicateSelected?: () => void;
  onGroupSelected?: () => void;
  onUngroupSelected?: () => void;
  isSpacePressedRef: React.MutableRefObject<boolean>;
  setIsPanningMode: (active: boolean) => void;
}

export function useCanvasShortcuts({
  canvas,
  onUndo,
  onRedo,
  onResetFit,
  onZoomIn,
  onZoomOut,
  onDeleteSelected,
  onDuplicateSelected,
  onGroupSelected,
  onUngroupSelected,
  isSpacePressedRef,
  setIsPanningMode,
}: UseCanvasShortcutsProps) {
  useEffect(() => {
    const isTextInputFocused = () => {
      const activeEl = document.activeElement;
      if (
        activeEl instanceof HTMLInputElement ||
        activeEl instanceof HTMLTextAreaElement ||
        activeEl instanceof HTMLSelectElement ||
        (activeEl instanceof HTMLElement && (
          activeEl.isContentEditable ||
          activeEl.getAttribute("role") === "slider" ||
          activeEl.getAttribute("role") === "spinbutton"
        ))
      ) {
        return true;
      }
      if (canvas) {
        const activeObj = canvas.getActiveObject();
        if (
          activeObj instanceof IText && activeObj.isEditing
        ) {
          return true;
        }
      }
      return false;
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (!canvas || e.defaultPrevented || e.isComposing || isTextInputFocused()) return;

      const direction = arrowDirections[e.key];
      const active = canvas.getActiveObject();
      if (direction && active && !e.altKey && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const targets = active instanceof ActiveSelection ? active.getObjects() : [active];
        let moved = false;
        for (const target of targets) {
          if ((target as { locked?: boolean }).locked) continue;
          const dx = target.lockMovementX ? 0 : direction[0] * step;
          const dy = target.lockMovementY ? 0 : direction[1] * step;
          if (!dx && !dy) continue;
          target.setXY(target.getXY().add(new Point(dx, dy)));
          target.setCoords();
          moved = true;
        }
        if (moved) {
          if (active instanceof ActiveSelection) active.triggerLayout();
          canvas.requestRenderAll();
          canvas.fire("object:modified", { target: active });
        }
        return;
      }

      // Spacebar for hand / pan tool
      if (
        e.code === "Space" &&
        !e.repeat &&
        !(e.target instanceof Element && e.target.closest("button, a"))
      ) {
        e.preventDefault();
        isSpacePressedRef.current = true;
        setIsPanningMode(true);
        if (canvas) {
          canvas.defaultCursor = "grab";
          canvas.hoverCursor = "grab";
        }
        return;
      }

      const isMac = navigator.platform.toUpperCase().indexOf("MAC") >= 0;
      const cmdOrCtrl = isMac ? e.metaKey : e.ctrlKey;

      if (cmdOrCtrl) {
        // Undo: Ctrl+Z
        if (e.key.toLowerCase() === "z" && !e.shiftKey) {
          e.preventDefault();
          onUndo();
          return;
        }

        // Redo: Ctrl+Y or Ctrl+Shift+Z
        if (
          e.key.toLowerCase() === "y" ||
          (e.key.toLowerCase() === "z" && e.shiftKey)
        ) {
          e.preventDefault();
          onRedo();
          return;
        }

        // Duplicate: Ctrl+D
        if (e.key.toLowerCase() === "d") {
          e.preventDefault();
          onDuplicateSelected?.();
          return;
        }

        // Group / Ungroup: Ctrl+G (or Ctrl+Shift+G)
        if (e.key.toLowerCase() === "g") {
          e.preventDefault();
          if (e.shiftKey) {
            onUngroupSelected?.();
          } else {
            onGroupSelected?.();
          }
          return;
        }


        // Reset Fit: Ctrl+0
        if (e.key === "0") {
          e.preventDefault();
          onResetFit();
          return;
        }

        // Zoom In: Ctrl + / Ctrl =
        if (e.key === "=" || e.key === "+") {
          e.preventDefault();
          onZoomIn();
          return;
        }

        // Zoom Out: Ctrl -
        if (e.key === "-") {
          e.preventDefault();
          onZoomOut();
          return;
        }
      }

      // Delete / Backspace for removing active object
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        onDeleteSelected();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") {
        isSpacePressedRef.current = false;
        setIsPanningMode(false);
        if (canvas) {
          canvas.defaultCursor = "default";
          canvas.hoverCursor = "move";
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [
    canvas,
    onUndo,
    onRedo,
    onResetFit,
    onZoomIn,
    onZoomOut,
    onDeleteSelected,
    onDuplicateSelected,
    onGroupSelected,
    onUngroupSelected,
    isSpacePressedRef,
    setIsPanningMode,
  ]);
}
