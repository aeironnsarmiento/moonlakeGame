import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Ripple from "./Ripple";
import PopSprite from "./PopSprite";
import wooperUrl from "../../assets/images/wooper.png";
import carnationUrl from "../../assets/images/carnation.png";

type Vec2 = { x: number; y: number };
type Sample = { p: Vec2; t: number };

type PebbleProps = {
  stageRef: React.RefObject<HTMLDivElement | null>;
  groundRef: React.RefObject<HTMLImageElement | null>; // kept for later hill collision
  lakeRef: React.RefObject<HTMLImageElement | null>;
  overlayRef: React.RefObject<HTMLDivElement | null>;
};

type RippleData = { id: number; x: number; y: number; size: number };

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function sub(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x - b.x, y: a.y - b.y };
}

function mul(a: Vec2, s: number): Vec2 {
  return { x: a.x * s, y: a.y * s };
}

function length(a: Vec2): number {
  return Math.hypot(a.x, a.y);
}

export default function Pebble({ stageRef, lakeRef, overlayRef }: PebbleProps) {
  // -------------------------
  // Pebble visuals & motion
  // -------------------------
  const baseDiameter: number = 46;
  const baseR: number = baseDiameter / 2;

  const INITIAL_POS: Vec2 = { x: 320, y: 240 };
  const [pos, setPos] = useState<Vec2>(INITIAL_POS);
  const posRef = useRef<Vec2>(pos);
  useEffect(() => {
    posRef.current = pos;
  }, [pos]);

  // Fake depth z (0..1): 0 near (big), 1 far (small)
  const [z, setZ] = useState<number>(0);
  const zRef = useRef<number>(0);

  const [isDragging, setIsDragging] = useState<boolean>(false);
  const dragRef = useRef<{ pointerId: number; offset: Vec2 } | null>(null);

  const velRef = useRef<Vec2>({ x: 0, y: 0 });
  const vzRef = useRef<number>(0);

  const isSimulatingRef = useRef<boolean>(false);
  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number | null>(null);

  const samplesRef = useRef<Sample[]>([]);

  // -------------------------
  // Ripples + Wooper sprite
  // -------------------------
  const [ripples, setRipples] = useState<RippleData[]>([]);
  const rippleIdRef = useRef<number>(0);

  // Wooper is always rendered, but slides up when active
  const [wooperActive, setWooperActive] = useState<boolean>(false);

  // Carnation appears when pebble falls below screen with scale > 0.15
  const [showCarnation, setShowCarnation] = useState<boolean>(false);

  // -------------------------
  // Typewriter text with multiple dialogues
  // -------------------------
  const dialogues = [
    "I wonder if my honey will be my valentine...",
    "Maybe I should throw a pebble in the lake...",
    "They say if you make a wish, it comes true!",
    "WHY DID YOU THROW IT THAT FAR",
    "YAYAYAY!!!",
  ];
  const THROW_TOO_FAR_INDEX = 3; // index of the "too far" dialogue
  const SUCCESS_INDEX = 4; // index of the success dialogue
  const [dialogueIndex, setDialogueIndex] = useState<number>(0);
  const [displayedText, setDisplayedText] = useState<string>("");
  const [isTypingComplete, setIsTypingComplete] = useState<boolean>(false);

  const currentMessage = dialogues[dialogueIndex];

  useEffect(() => {
    // Reset when dialogue changes
    setDisplayedText("");
    setIsTypingComplete(false);
  }, [dialogueIndex]);

  useEffect(() => {
    if (displayedText.length < currentMessage.length) {
      const timeout = setTimeout(() => {
        setDisplayedText(currentMessage.slice(0, displayedText.length + 1));
      }, 80); // typing speed in ms
      return () => clearTimeout(timeout);
    } else {
      setIsTypingComplete(true);
    }
  }, [displayedText, currentMessage]);

  function goToPrevDialogue(): void {
    if (dialogueIndex > 0) {
      setDialogueIndex(dialogueIndex - 1);
    }
  }

  function goToNextDialogue(): void {
    if (dialogueIndex < dialogues.length - 1) {
      setDialogueIndex(dialogueIndex + 1);
    }
  }

  function resetGame(): void {
    // Stop any ongoing simulation
    stopSimulation();
    
    // Reset pebble position and physics
    setPos(INITIAL_POS);
    posRef.current = INITIAL_POS;
    setZ(0);
    zRef.current = 0;
    velRef.current = { x: 0, y: 0 };
    vzRef.current = 0;
    
    // Reset dialogue
    setDialogueIndex(0);
    
    // Reset wooper
    setWooperActive(false);
    
    // Reset carnation
    setShowCarnation(false);
    
    // Clear ripples
    setRipples([]);
  }

  function spawnRipple(stageX: number, stageY: number, strength01: number): void {
    const id = rippleIdRef.current++;
    const size = 14 + strength01 * 10;

    setRipples((prev) => [...prev, { id, x: stageX, y: stageY, size }]);

    window.setTimeout(() => {
      setRipples((prev) => prev.filter((r) => r.id !== id));
    }, 1300);
  }

  // ---------- EASY POSITION KNOBS ----------
  // Stage-local coordinates. Tweak freely.
  const POP_X: number = 760;
  const POP_Y: number = 620; // the "peeking" position when visible
  const POP_SIZE_PX: number = 220;
  const POP_DURATION_MS: number = 1400; // slide up duration
  const POP_HIDE_OFFSET: number = 150; // how far below to hide

  // ----------------------------------------

  function triggerWooperSlide(): void {
    // If already active, restart animation by toggling off then on
    if (wooperActive) {
      setWooperActive(false);
      requestAnimationFrame(() => {
        setWooperActive(true);
      });
    } else {
      setWooperActive(true);
    }
    // Wooper stays visible - no timeout to hide
  }

  // -------------------------
  // TUNING
  // -------------------------
  const THROW_SCALE: number = 1.15;
  const X_THROW_FACTOR: number = 0.6;
  const Y_THROW_FACTOR: number = 0.3;
  const MAX_THROW_SPEED: number = 4500;

  const GRAVITY_PX_S2: number = 1200;
  const AIR_DRAG: number = 0.995;
  const BOUNCE: number = 0.55;

  // Z (forward)
  const MAX_Z: number = 1;
  const MIN_SCALE: number = 0.05;
  const Z_THROW_SCALE: number = 0.00045;
  const MAX_VZ: number = 3.2;
  const Z_DRAG: number = 1.5;
  const PERSPECTIVE_SLOWDOWN: number = 0.7;
  const FORWARD_DROP: number = 220;

  // Flick sampling
  const SAMPLE_WINDOW_MS: number = 70;

  // Lake hit detection
  const LAKE_SURFACE_Y_FACTOR: number = 0.35; // tweak if splash feels too high/low
  const LAKE_CENTER_BAND: number = 0.22; // +- percent of stage width from center

  // -------------------------
  // Helpers
  // -------------------------
  function getStageRect(): DOMRect | null {
    const el = stageRef.current;
    return el ? el.getBoundingClientRect() : null;
  }

  function stagePointFromEvent(e: React.PointerEvent<HTMLDivElement>): Vec2 {
    const rect = getStageRect();
    if (!rect) return { x: 0, y: 0 };
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  // z=0 => scale 1, z=1 => MIN_SCALE
  function currentScale(currentZ: number): number {
    return 1 - currentZ * (1 - MIN_SCALE);
  }

  function stopSimulation(): void {
    isSimulatingRef.current = false;
    lastTimeRef.current = null;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }

  function recordSample(p: Vec2, t: number): void {
    const samples = samplesRef.current;
    samples.push({ p, t });

    const cutoff = t - SAMPLE_WINDOW_MS;
    while (samples.length > 0 && samples[0].t < cutoff) samples.shift();
  }

  function computeReleaseVelocity(): { v2d: Vec2; rawSpeed: number } {
    const samples = samplesRef.current;
    if (samples.length < 2) return { v2d: { x: 0, y: 0 }, rawSpeed: 0 };

    let sumVx = 0;
    let sumVy = 0;
    let sumW = 0;

    for (let i = 1; i < samples.length; i++) {
      const a = samples[i - 1];
      const b = samples[i];
      const dt = (b.t - a.t) / 1000;
      if (dt <= 0) continue;

      const dp = sub(b.p, a.p);
      const vx = dp.x / dt;
      const vy = dp.y / dt;

      const w = i;
      sumVx += vx * w;
      sumVy += vy * w;
      sumW += w;
    }

    if (sumW === 0) return { v2d: { x: 0, y: 0 }, rawSpeed: 0 };

    const rawVx = sumVx / sumW;
    const rawVy = sumVy / sumW;
    const rawSpeed = Math.hypot(rawVx, rawVy);

    let v: Vec2 = {
      x: rawVx * THROW_SCALE * X_THROW_FACTOR,
      y: rawVy * THROW_SCALE * Y_THROW_FACTOR,
    };

    const spd2d = length(v);
    if (spd2d > MAX_THROW_SPEED) v = mul(v, MAX_THROW_SPEED / spd2d);

    return { v2d: v, rawSpeed };
  }

  function computeInitialVzFromRawSpeed(rawSpeed: number): number {
    const vz = rawSpeed * Z_THROW_SCALE;
    return clamp(vz, 0, MAX_VZ);
  }

  // Convert lake image rect into stage-local lake surface Y
  function getLakeSurfaceStageY(): number | null {
    const stageEl = stageRef.current;
    const lakeEl = lakeRef.current;
    if (!stageEl || !lakeEl) return null;

    const stageRect = stageEl.getBoundingClientRect();
    const lakeRect = lakeEl.getBoundingClientRect();

    const yOnScreen = lakeRect.top + lakeRect.height * LAKE_SURFACE_Y_FACTOR;
    return yOnScreen - stageRect.top;
  }

  function startSimulation(): void {
    if (isSimulatingRef.current) return;
    isSimulatingRef.current = true;
    lastTimeRef.current = null;

    let hasEnteredLake = false;

    const tick = (t: number) => {
      if (!isSimulatingRef.current) return;

      const rect = getStageRect();
      if (!rect) {
        rafRef.current = requestAnimationFrame(tick);
        return;
      }

      const last = lastTimeRef.current ?? t;
      let dt = (t - last) / 1000;
      lastTimeRef.current = t;
      dt = clamp(dt, 0, 1 / 30);

      // ---- Z integrate ----
      let zNow = zRef.current;
      let vz = vzRef.current;

      zNow = zNow + vz * dt;
      if (zNow > MAX_Z) {
        zNow = MAX_Z;
        vz = 0;
      } else if (zNow < 0) {
        zNow = 0;
        vz = 0;
      }

      vz *= Math.exp(-Z_DRAG * dt);

      zRef.current = zNow;
      vzRef.current = vz;
      setZ(zNow);

      const perspective = 1 - zNow * PERSPECTIVE_SLOWDOWN;

      // ---- 2D integrate ----
      const v = velRef.current;

      v.y += GRAVITY_PX_S2 * dt;
      v.y += zNow * FORWARD_DROP * dt;

      const next: Vec2 = {
        x: posRef.current.x + v.x * dt * perspective,
        y: posRef.current.y + v.y * dt * perspective,
      };

      // ---- Lake entry -> ripple + pop sprite over hill ----
      const lakeSurfaceY = getLakeSurfaceStageY();
      if (lakeSurfaceY !== null) {
        const prevY = posRef.current.y;
        const crossingDown = prevY < lakeSurfaceY && next.y >= lakeSurfaceY && v.y > 0;

        const centerX = rect.width / 2;
        const bandPx = rect.width * LAKE_CENTER_BAND;
        const inMiddle = Math.abs(next.x - centerX) <= bandPx;

        if (!hasEnteredLake && crossingDown && inMiddle) {
          const strength01 = clamp(length(v) / 1800, 0, 1);
          spawnRipple(next.x, lakeSurfaceY, strength01);

          // Trigger wooper to slide up from behind the hill
          triggerWooperSlide();

          hasEnteredLake = true;
        }

        // allow multiple hits if it goes back above the surface
        if (next.y < lakeSurfaceY - 12) hasEnteredLake = false;
      }

      // ---- Bounds (left/right walls bounce; top/bottom open) ----
      const s = currentScale(zNow);
      const rScaled = baseR * s;

      const minX = rScaled;
      const maxX = rect.width - rScaled;

      let bounded: Vec2 = next;

      if (bounded.x < minX) {
        bounded = { x: minX, y: bounded.y };
        velRef.current.x = -velRef.current.x * BOUNCE;
      } else if (bounded.x > maxX) {
        bounded = { x: maxX, y: bounded.y };
        velRef.current.x = -velRef.current.x * BOUNCE;
      }

      // top and bottom intentionally open - pebble can fall off screen

      velRef.current.x *= AIR_DRAG;
      velRef.current.y *= AIR_DRAG;

      posRef.current = bounded;
      setPos(bounded);

      // Stop simulation if pebble falls off screen (goal post!)
      if (bounded.y > rect.height + 200) {
        const finalScale = currentScale(zNow);
        
        if (finalScale <= 0.15) {
          // Pebble was thrown too far - fail
          setDialogueIndex(THROW_TOO_FAR_INDEX);
        } else {
          // Success! Show carnation and celebration
          setDialogueIndex(SUCCESS_INDEX);
          setShowCarnation(true);
        }
        stopSimulation();
        return;
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
  }

  // -------------------------
  // Pointer handlers
  // -------------------------
  function onPebblePointerDown(e: React.PointerEvent<HTMLDivElement>): void {
    stopSimulation();
    e.currentTarget.setPointerCapture(e.pointerId);

    const p = stagePointFromEvent(e);
    dragRef.current = {
      pointerId: e.pointerId,
      offset: { x: posRef.current.x - p.x, y: posRef.current.y - p.y },
    };

    samplesRef.current = [];
    recordSample(p, e.timeStamp);

    zRef.current = 0;
    setZ(0);

    vzRef.current = 0;
    velRef.current = { x: 0, y: 0 };

    setIsDragging(true);
  }

  function onStagePointerMove(e: React.PointerEvent<HTMLDivElement>): void {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    const rect = getStageRect();
    if (!rect) return;

    const p = stagePointFromEvent(e);
    recordSample(p, e.timeStamp);

    const next: Vec2 = {
      x: p.x + drag.offset.x,
      y: p.y + drag.offset.y,
    };

    const s = currentScale(zRef.current);
    const rScaled = baseR * s;

    const clampedPos: Vec2 = {
      x: clamp(next.x, rScaled, rect.width - rScaled),
      y: clamp(next.y, rScaled, rect.height - rScaled),
    };

    posRef.current = clampedPos;
    setPos(clampedPos);
  }

  function onStagePointerUpOrCancel(e: React.PointerEvent<HTMLDivElement>): void {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    dragRef.current = null;
    setIsDragging(false);

    const { v2d, rawSpeed } = computeReleaseVelocity();
    velRef.current = v2d;
    vzRef.current = computeInitialVzFromRawSpeed(rawSpeed * THROW_SCALE);

    if (length(v2d) > 20 || vzRef.current > 0.05) startSimulation();
  }

  useEffect(() => {
    return () => stopSimulation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pebbleStyle = useMemo<React.CSSProperties>(() => {
    const s = currentScale(z);
    const size = baseDiameter * s;

    return {
      position: "absolute",
      left: pos.x - size / 2,
      top: pos.y - size / 2,
      width: size,
      height: size,
      borderRadius: "50%",
      background: "#666",
      boxShadow: "0 10px 18px rgba(0,0,0,0.25)",
      cursor: isDragging ? "grabbing" : "grab",
      touchAction: "none",
      userSelect: "none",
    };
  }, [pos.x, pos.y, z, isDragging]);

  return (
    <div
      onPointerMove={onStagePointerMove}
      onPointerUp={onStagePointerUpOrCancel}
      onPointerCancel={onStagePointerUpOrCancel}
      style={{ position: "absolute", inset: 0 }}
    >
      {/* Typewriter text at top */}
      <div
        style={{
          position: "absolute",
          top: 30,
          left: 0,
          right: 0,
          textAlign: "center",
          fontSize: 28,
          fontFamily: "Georgia, serif",
          color: "#fff",
          textShadow: "0 2px 8px rgba(0,0,0,0.5)",
          pointerEvents: "none",
          userSelect: "none",
        }}
      >
        {displayedText}
        {!isTypingComplete && <span style={{ opacity: 0.7 }}>|</span>}
      </div>

      {/* Dialogue navigation arrows - bottom left */}
      <div
        style={{
          position: "absolute",
          bottom: 30,
          left: 30,
          display: "flex",
          gap: 12,
          zIndex: 10,
        }}
      >
        <button
          onClick={goToPrevDialogue}
          disabled={dialogueIndex === 0}
          style={{
            width: 44,
            height: 44,
            borderRadius: "50%",
            border: "2px solid rgba(255,255,255,0.6)",
            background: dialogueIndex === 0 ? "rgba(0,0,0,0.2)" : "rgba(0,0,0,0.4)",
            color: dialogueIndex === 0 ? "rgba(255,255,255,0.3)" : "#fff",
            fontSize: 20,
            cursor: dialogueIndex === 0 ? "not-allowed" : "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
          aria-label="Previous dialogue"
        >
          ◀
        </button>
        <button
          onClick={goToNextDialogue}
          disabled={dialogueIndex === dialogues.length - 1}
          style={{
            width: 44,
            height: 44,
            borderRadius: "50%",
            border: "2px solid rgba(255,255,255,0.6)",
            background: dialogueIndex === dialogues.length - 1 ? "rgba(0,0,0,0.2)" : "rgba(0,0,0,0.4)",
            color: dialogueIndex === dialogues.length - 1 ? "rgba(255,255,255,0.3)" : "#fff",
            fontSize: 20,
            cursor: dialogueIndex === dialogues.length - 1 ? "not-allowed" : "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
          aria-label="Next dialogue"
        >
          ▶
        </button>
        <button
          onClick={resetGame}
          style={{
            width: 44,
            height: 44,
            borderRadius: "50%",
            border: "2px solid rgba(255,255,255,0.6)",
            background: "rgba(0,0,0,0.4)",
            color: "#fff",
            fontSize: 18,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
          aria-label="Reset game"
        >
          ↺
        </button>
      </div>

      {/* Ripples in pebble layer (between lake & hill) */}
      {ripples.map((r) => (
        <Ripple key={r.id} x={r.x} y={r.y} size={r.size} />
      ))}

      {/* Wooper always exists, hidden below - slides up when active */}
      <PopSprite
        x={POP_X}
        y={POP_Y}
        src={wooperUrl}
        sizePx={POP_SIZE_PX}
        durationMs={POP_DURATION_MS}
        isActive={wooperActive}
        hideOffsetY={POP_HIDE_OFFSET}
      />

      {/* Carnation appears when pebble falls below screen */}
      {showCarnation && (
        <img
          src={carnationUrl}
          alt="Carnation bouquet"
          style={{
            position: "absolute",
            left: "50%",
            top: "50%",
            transform: "translate(-50%, -50%)",
            maxWidth: "60%",
            maxHeight: "70%",
            pointerEvents: "none",
            animation: "fadeIn 0.5s ease-out",
            zIndex: 9999,
          }}
        />
      )}

      {/* Pebble */}
      <div role="button" aria-label="Pebble" onPointerDown={onPebblePointerDown} style={pebbleStyle} />
    </div>
  );
}
