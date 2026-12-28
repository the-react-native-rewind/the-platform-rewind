"use client";

import { useEffect, useRef } from "react";
import { C, drawCadet, r } from "@/game/art";

const NATIVE_W = 384;
const NATIVE_H = 224;

function drawTopDownHallway(ctx: CanvasRenderingContext2D) {
  r(ctx, 0, 0, NATIVE_W, NATIVE_H, C.void);

  // Outer void, then a top-down corridor in the same language as the Rewind Room.
  const hallL = 72;
  const hallR = 312;
  r(ctx, hallL, 0, hallR - hallL, NATIVE_H, C.wall);

  for (let y = 8; y < NATIVE_H; y += 16) {
    r(ctx, hallL + 8, y, hallR - hallL - 16, 12, C.wallPanel);
    r(ctx, hallL + 8, y, hallR - hallL - 16, 1, C.wallDark);
  }

  // Floor running down the corridor.
  for (let row = 0; row * 8 < NATIVE_H; row++) {
    const y = row * 8;
    r(ctx, hallL + 28, y, hallR - hallL - 56, 8, row % 2 ? C.floorA : C.floorB);
    r(ctx, hallL + 28, y, hallR - hallL - 56, 1, C.floorHi);
    r(ctx, hallL + 28, y + 7, hallR - hallL - 56, 1, C.floorSeam);
  }

  // Side walls and door recesses.
  r(ctx, hallL, 0, 10, NATIVE_H, C.trim);
  r(ctx, hallR - 10, 0, 10, NATIVE_H, C.trim);
  r(ctx, hallL + 10, 0, 2, NATIVE_H, C.wallDark);
  r(ctx, hallR - 12, 0, 2, NATIVE_H, C.wallDark);

  r(ctx, hallL - 18, 46, 18, 28, C.trim);
  r(ctx, hallL - 14, 50, 12, 22, "#1a140f");
  r(ctx, hallR, 132, 18, 28, C.trim);
  r(ctx, hallR + 2, 136, 12, 22, "#1a140f");

  // A plant and a crate, drawn as quiet top-down props.
  r(ctx, hallL + 36, 38, 10, 8, C.pot);
  r(ctx, hallL + 34, 30, 14, 10, C.leaf);
  r(ctx, hallL + 38, 26, 6, 6, C.leafHi);
  r(ctx, hallR - 52, 168, 16, 14, C.card);
  r(ctx, hallR - 52, 168, 16, 2, C.cardHi);
  r(ctx, hallR - 50, 172, 12, 1, C.cardLo);

  // The developer, standing still in the corridor.
  drawCadet(ctx, 148, 156, "down", 0, false);

  // Heavy fade so the scene is ambient depth, never a competing picture.
  ctx.fillStyle = "rgba(5, 7, 10, 0.52)";
  ctx.fillRect(0, 0, NATIVE_W, NATIVE_H);
}

export function HallwayBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const paint = () => {
      const scale = Math.max(
        2,
        Math.ceil(Math.max(window.innerWidth / NATIVE_W, window.innerHeight / NATIVE_H)),
      );
      canvas.width = NATIVE_W;
      canvas.height = NATIVE_H;
      canvas.style.width = `${NATIVE_W * scale}px`;
      canvas.style.height = `${NATIVE_H * scale}px`;
      ctx.imageSmoothingEnabled = false;
      drawTopDownHallway(ctx);
    };

    paint();
    window.addEventListener("resize", paint);
    return () => window.removeEventListener("resize", paint);
  }, []);

  return (
    <div className="blog-hallway" aria-hidden="true">
      <canvas ref={canvasRef} className="blog-hallway-canvas" />
    </div>
  );
}
