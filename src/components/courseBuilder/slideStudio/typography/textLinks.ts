import { IText } from "fabric";

export type LinkedText = IText & { studioLink?: string };

// Fabric uses these properties when cloning text and serializing it inside groups.
IText.customProperties = [...IText.customProperties, "studioLink"];

export function getTextLink(value?: string): string | undefined {
  if (!value?.trim()) return;
  try {
    const url = new URL(value.trim());
    if (url.protocol === "https:" || url.protocol === "http:") return url.href;
  } catch {
    return;
  }
}
