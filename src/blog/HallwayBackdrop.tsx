"use client";

import { useEffect, useRef } from "react";
import { C, drawCadet, r } from "@/game/art";

const NATIVE_W = 320;
const NATIVE_H = 180;

function drawHallway(ctx: CanvasRenderingContext2D, tick: number, moving: boolean, narrow: boolean) {
  r(ctx, 0, 0, NATIVE_W, NATIVE_H, C.void);

  // Far wall and ceiling, then a receding corridor so the flanks read as a hallway.
  r(ctx, 0, 0, NATIVE_W, 58, C.wallTop);
  r(ctx, 0, 58, NATIVE_W, 46, C.wall);
  for (let x = 8; x < NATIVE_W; x += 28) {
    r(ctx, x, 64, 22, 28, C.wallPanel);
    r(ctx, x, 64, 22, 1, C.wallDark);
    r(ctx, x + 8, 74, 6, 8, C.sky);
    r(ctx, x + 9, 75, 2, 2, C.star);
  }

  // Perspective floor: planks widen toward the viewer.
  for (let row = 0; row < 16; row++) {
    const y = 104 + row * 5;
    const inset = Math.max(0, 36 - row * 2);
    r(ctx, inset, y, NATIVE_W - inset * 2, 5, row % 2 ? C.floorA : C.floorB);
    r(ctx, inset, y, NATIVE_W - inset * 2, 1, C.floorHi);
    r(ctx, inset, y + 4, NATIVE_W - inset * 2, 1, C.floorSeam);
  }

  // Side walls framing the corridor.
  r(ctx, 0, 0, 18, NATIVE_H, C.trim);
  r(ctx, NATIVE_W - 18, 0, 18, NATIVE_H, C.trim);
  r(ctx, 18, 0, 2, NATIVE_H, C.wallDark);
  r(ctx, NATIVE_W - 20, 0, 2, NATIVE_H, C.wallDark);
  r(ctx, 4, 70, 10, 36, C.metalLo);
  r(ctx, NATIVE_W - 14, 70, 10, 36, C.metalLo);
  r(ctx, 6, 78, 6, 8, C.amber);
  r(ctx, NATIVE_W - 12, 78, 6, 8, C.cyan);

  // Doorways on each flank.
  r(ctx, 28, 62, 22, 42, C.trim);
  r(ctx, 31, 66, 16, 38, "#1a140f");
  r(ctx, NATIVE_W - 50, 62, 22, 42, C.trim);
  r(ctx, NATIVE_W - 47, 66, 16, 38, "#1a140f");

  const leftStep = moving ? tick / 8 : 0;
  const rightStep = moving ? tick / 8 + 2 : 0;
  // Keep the walkers on the outer flanks so the centre reading surface never covers them.
  const leftX = 34 + (moving ? Math.sin(tick / 40) * 6 : 0);
  const rightX = NATIVE_W - 34 + (moving ? Math.cos(tick / 44) * 6 : 0);
  drawCadet(ctx, leftX, 158, "right", leftStep, moving);
  drawCadet(ctx, rightX, 150, "left", rightStep, moving);

  if (narrow) {
    const headerX = moving ? 48 + ((tick / 1.6) % 224) : 160;
    drawCadet(ctx, headerX, 90, "right", leftStep, moving);
  }

  // Soft vignette so the hallway stays atmospheric behind the reading surface.
  ctx.fillStyle = "rgba(5, 7, 10, 0.28)";
  ctx.fillRect(0, 0, NATIVE_W, NATIVE_H);
}

export function HallwayBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let raf = 0;
    let running = true;

    const paint = () => {
      if (!running) return;
      const narrow = window.innerWidth < 720;
      const scale = narrow
        ? 3
        : Math.max(2, Math.ceil(Math.max(window.innerWidth / NATIVE_W, window.innerHeight / NATIVE_H)));
      canvas.width = NATIVE_W;
      canvas.height = NATIVE_H;
      canvas.style.width = `${NATIVE_W * scale}px`;
      canvas.style.height = `${NATIVE_H * scale}px`;
      ctx.imageSmoothingEnabled = false;
      drawHallway(ctx, frame, !reduced.matches, narrow);
      frame += 1;
      raf = window.requestAnimationFrame(paint);
    };

    paint();
    return () => {
      running = false;
      window.cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div className="blog-hallway" aria-hidden="true">
      <canvas ref={canvasRef} className="blog-hallway-canvas" />
    </div>
  );
}
