import React, { useMemo } from "react";

type LakeEventSpriteProps = {
  x: number; // stage-local
  y: number; // stage-local
  durationMs: number;
  src: string;
  widthPx: number;
};

export default function LakeEventSprite({ x, y, durationMs, src, widthPx }: LakeEventSpriteProps) {
  const style = useMemo<React.CSSProperties>(() => {
    return {
      position: "absolute",
      left: x,
      top: y,
      width: widthPx,
      height: "auto",
      transform: "translate(-50%, -50%)",
      pointerEvents: "none",
      animation: `spriteSlide ${durationMs}ms ease-out forwards`,
      willChange: "transform, opacity",
    };
  }, [x, y, durationMs, widthPx]);

  return <img src={src} alt="lake event" draggable={false} style={style} className="lake-event-sprite" />;
}
