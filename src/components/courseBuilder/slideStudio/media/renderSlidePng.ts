import type { StaticCanvas } from "fabric";
import { ImageEngine } from "./ImageEngine";
import type { ArtboardBackgroundState } from "./types";

export async function renderSlidePng(
  canvas: StaticCanvas,
  { width, height }: { width: number; height: number },
  background: ArtboardBackgroundState,
  multiplier: number,
): Promise<Blob> {
  const w = width * multiplier;
  const h = height * multiplier;

  // Create offscreen canvas to composite slide background + fabric objects
  const offscreen = document.createElement("canvas");
  offscreen.width = w;
  offscreen.height = h;
  const ctx = offscreen.getContext("2d");
  if (!ctx) throw new Error("Offscreen 2D context creation failed");

  // 1. Draw Slide Background
  if (background.type === "image" && background.imageUrl) {
    try {
      const bgImg = await ImageEngine.loadImage(background.imageUrl);
      const { dx, dy, dw, dh } = ImageEngine.computeInFrameRect(
        w,
        h,
        bgImg.naturalWidth,
        bgImg.naturalHeight,
        background.imageMode || "cover",
        1,
        0,
        0
      );
      ctx.save();
      if (background.blur && background.blur > 0) {
        ctx.filter = `blur(${background.blur * multiplier}px)`;
      }
      ctx.drawImage(bgImg, dx + w / 2, dy + h / 2, dw, dh);
      ctx.restore();

      if (background.overlayOpacity && background.overlayOpacity > 0) {
        ctx.fillStyle = background.overlayColor || "#0f172a";
        ctx.globalAlpha = background.overlayOpacity;
        ctx.fillRect(0, 0, w, h);
        ctx.globalAlpha = 1;
      }
    } catch {
      ctx.fillStyle = background.color || "#0f172a";
      ctx.fillRect(0, 0, w, h);
    }
  } else if (background.type === "gradient" && background.gradient) {
    const g = background.gradient;
    const rad = (g.angle * Math.PI) / 180;
    const x2 = w * Math.cos(rad);
    const y2 = h * Math.sin(rad);
    const grad = ctx.createLinearGradient(0, 0, Math.abs(x2), Math.abs(y2));
    g.stops.forEach((s) => grad.addColorStop(s.offset, s.color));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  } else {
    ctx.fillStyle = background.color || "#ffffff";
    ctx.fillRect(0, 0, w, h);
  }

  // 2. Render Fabric objects on top
  const viewport = canvas.viewportTransform;
  let dataUrl: string;
  canvas.setViewportTransform([1, 0, 0, 1, 0, 0]);
  try {
    dataUrl = canvas.toDataURL({ format: "png", multiplier, width, height, left: 0, top: 0 });
  } finally {
    canvas.setViewportTransform(viewport);
    canvas.requestRenderAll();
  }

  const objectsImg = await ImageEngine.loadImage(dataUrl);
  ctx.drawImage(objectsImg, 0, 0, w, h);

  return new Promise<Blob>((resolve, reject) => {
    offscreen.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Failed to export high-res PNG"));
    }, "image/png");
  });
}
