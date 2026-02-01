import React from "react";

type RippleProps = {
  x: number; // stage-local
  y: number; // stage-local
  size?: number;
};

export default function Ripple({ x, y, size = 18 }: RippleProps) {
  return (
    <div
      className="ripple"
      style={{
        left: x,
        top: y,
        width: size,
        height: size,
      }}
    />
  );
}
