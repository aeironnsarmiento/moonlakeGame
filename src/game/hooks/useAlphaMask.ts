import { useEffect, useRef, useState } from "react";

type Mask = {
  width: number;
  height: number;
  solid: Uint8Array; // 1 = solid, 0 = empty
};

type SampleAtScreen = (screenX: number, screenY: number) => boolean;

function maskAt(mask: Mask, ix: number, iy: number): boolean {
  if (ix < 0 || iy < 0 || ix >= mask.width || iy >= mask.height) return false;
  return mask.solid[iy * mask.width + ix] === 1;
}

async function buildAlphaMask(img: HTMLImageElement, alphaThreshold: number): Promise<Mask> {
  const bitmap = await createImageBitmap(img);

  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;

  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas context missing");

  ctx.drawImage(bitmap, 0, 0);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imageData.data;

  const solid = new Uint8Array(canvas.width * canvas.height);

  // RGBA: alpha at i+3
  for (let i = 0, px = 0; i < data.length; i += 4, px++) {
    solid[px] = data[i + 3] >= alphaThreshold ? 1 : 0;
  }

  return { width: canvas.width, height: canvas.height, solid };
}

/**
 * Build a solid-mask from an image's alpha channel and sample it using SCREEN coordinates.
 * The image can be scaled in CSS; we map screen position -> image pixel correctly.
 */
export function useAlphaMask(
  imageRef: React.RefObject<HTMLImageElement | null>,
  options?: { alphaThreshold?: number }
): { ready: boolean; sampleAtScreen: SampleAtScreen } {
  const alphaThreshold = options?.alphaThreshold ?? 20;

  const maskRef = useRef<Mask | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const img = imageRef.current;
    if (!img) return;

    const load = async () => {
      maskRef.current = await buildAlphaMask(img, alphaThreshold);
      setReady(true);
    };

    if (img.complete && img.naturalWidth > 0) {
      void load();
    } else {
      img.addEventListener("load", () => void load(), { once: true });
    }
  }, [imageRef, alphaThreshold]);

  const sampleAtScreen: SampleAtScreen = (screenX, screenY) => {
    const img = imageRef.current;
    const mask = maskRef.current;
    if (!img || !mask) return false;

    const rect = img.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return false;

    // screen -> normalized in image rect
    const u = (screenX - rect.left) / rect.width;
    const v = (screenY - rect.top) / rect.height;

    if (u < 0 || u > 1 || v < 0 || v > 1) return false;

    const ix = Math.floor(u * mask.width);
    const iy = Math.floor(v * mask.height);
    return maskAt(mask, ix, iy);
  };

  return { ready, sampleAtScreen };
}
