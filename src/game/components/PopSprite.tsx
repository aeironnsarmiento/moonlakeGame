import React, { useEffect, useState } from "react";

type PopSpriteProps = {
  x: number; // stage-local
  y: number; // stage-local (this is the "peeking" position when visible)
  src: string;
  sizePx: number;
  durationMs: number;
  isActive: boolean; // triggers the slide animation
  hideOffsetY?: number; // how far below to hide (default 150)
};

export default function PopSprite({
  x,
  y,
  src,
  sizePx,
  durationMs,
  isActive,
  hideOffsetY = 150,
}: PopSpriteProps) {
  // Use a key to force re-mount and restart animation
  const [animKey, setAnimKey] = useState(0);

  useEffect(() => {
    if (isActive) {
      setAnimKey((k) => k + 1);
    }
  }, [isActive]);

  // When not active: hidden below. When active: animation takes over.
  const style: React.CSSProperties = {
    position: "absolute",
    left: x,
    top: y,
    width: sizePx,
    height: "auto",
    // Default hidden state (when not animating)
    transform: `translate(-50%, -50%) translateY(${hideOffsetY}px)`,
    pointerEvents: "none",
    userSelect: "none",
    willChange: "transform",
  };

  // Only add animation when active
  if (isActive) {
    style.animation = `slideUpDown ${durationMs}ms ease-out forwards`;
  }

  return <img key={animKey} src={src} alt="pop" draggable={false} style={style} />;
}
