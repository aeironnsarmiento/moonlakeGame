import React, { useRef } from "react";
import backgroundUrl from "../../assets/images/background.png";
import lakeBgUrl from "../../assets/images/lakebg.png";
import hillBgUrl from "../../assets/images/hillbg.png";

type MapRefs = {
  stageRef: React.RefObject<HTMLDivElement | null>;
  groundRef: React.RefObject<HTMLImageElement | null>;
  lakeRef: React.RefObject<HTMLImageElement | null>;
  overlayRef: React.RefObject<HTMLDivElement | null>; // TOP overlay above hill
};

type Props = {
  children: (refs: MapRefs) => React.ReactNode;
};

function layerStyle(zIndex: number): React.CSSProperties {
  return {
    position: "absolute",
    inset: 0,
    zIndex,
    pointerEvents: "none",
  };
}

function imgStyle(): React.CSSProperties {
  return {
    width: "100%",
    height: "100%",
    objectFit: "contain",
    objectPosition: "bottom center",
    userSelect: "none",
  };
}

export default function Map({ children }: Props) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const groundRef = useRef<HTMLImageElement | null>(null);
  const lakeRef = useRef<HTMLImageElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);

  return (
    <div
      ref={stageRef}
      style={{
        width: "100vw",
        height: "100vh",
        position: "relative",
        overflow: "hidden",
        background: "white",
      }}
    >
      {/* BACKGROUND */}
      <div style={layerStyle(0)}>
        <img src={backgroundUrl} alt="background" draggable={false} style={imgStyle()} />
      </div>

      {/* LAKE (behind pebble) */}
      <div style={layerStyle(1)}>
        <img ref={lakeRef} src={lakeBgUrl} alt="lake" draggable={false} style={imgStyle()} />
      </div>

      {/* GAME OBJECTS (pebble + ripples) */}
      <div style={{ position: "absolute", inset: 0, zIndex: 2 }}>
        {children({ stageRef, groundRef, lakeRef, overlayRef })}
      </div>

      {/* HILL (in front of pebble) */}
      <div style={layerStyle(3)}>
        <img ref={groundRef} src={hillBgUrl} alt="hill" draggable={false} style={imgStyle()} />
      </div>

      {/* TOP OVERLAY (above hill) */}
      <div
        ref={overlayRef}
        style={{
          position: "absolute",
          inset: 0,
          zIndex: 4,
          pointerEvents: "none",
        }}
      />
    </div>
  );
}
