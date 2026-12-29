"use client";

import { useEffect, useRef } from "react";

type Arm = {
  angle: number;
  length: number;
  wobble: number;
  phase: number;
};

type Group = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  arms: Arm[];
  bobAmp: number;
  bobPhase: number;
  bobSpeed: number;
  alpha: number;
};

const GROUP_COUNT = 8;
const DOT_COLOR = "160, 210, 255";
const LINE_COLOR = "160, 210, 255";

function makeGroup(width: number, height: number): Group {
  const armCount = Math.random() < 0.5 ? 2 : 3;
  const baseAngle = Math.random() * Math.PI * 2;
  const arms: Arm[] = Array.from({ length: armCount }, (_, i) => ({
    angle: baseAngle + (i * Math.PI * 2) / armCount + (Math.random() - 0.5),
    length: 36 + Math.random() * 54,
    wobble: 0.12 + Math.random() * 0.2,
    phase: Math.random() * Math.PI * 2,
  }));

  return {
    x: 60 + Math.random() * Math.max(1, width - 120),
    y: 60 + Math.random() * Math.max(1, height - 120),
    vx: (Math.random() - 0.5) * 0.35,
    vy: (Math.random() - 0.5) * 0.35,
    arms,
    bobAmp: 6 + Math.random() * 10,
    bobPhase: Math.random() * Math.PI * 2,
    bobSpeed: 0.35 + Math.random() * 0.4,
    alpha: 0.45 + Math.random() * 0.35,
  };
}

export default function ConnectedLines() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    let width = 0;
    let height = 0;
    let groups: Group[] = [];
    let frame = 0;
    let time = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (groups.length === 0) {
        groups = Array.from({ length: GROUP_COUNT }, () =>
          makeGroup(width, height)
        );
      }
    };

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      ctx.lineCap = "round";

      for (const g of groups) {
        const cy = g.y + Math.sin(time * g.bobSpeed + g.bobPhase) * g.bobAmp;
        const cx = g.x;

        ctx.strokeStyle = `rgba(${LINE_COLOR}, ${g.alpha * 0.6})`;
        ctx.lineWidth = 1.2;
        for (const arm of g.arms) {
          const a = arm.angle + Math.sin(time * 0.6 + arm.phase) * arm.wobble;
          const ex = cx + Math.cos(a) * arm.length;
          const ey = cy + Math.sin(a) * arm.length;
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.lineTo(ex, ey);
          ctx.stroke();

          ctx.fillStyle = `rgba(${DOT_COLOR}, ${g.alpha * 0.5})`;
          ctx.beginPath();
          ctx.arc(ex, ey, 1.4, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.fillStyle = `rgba(${DOT_COLOR}, ${g.alpha})`;
        ctx.beginPath();
        ctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = `rgba(${DOT_COLOR}, ${g.alpha * 0.2})`;
        ctx.beginPath();
        ctx.arc(cx, cy, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const step = () => {
      time += 0.016;
      for (const g of groups) {
        g.x += g.vx;
        g.y += g.vy;
        if (g.x < 40 || g.x > width - 40) g.vx *= -1;
        if (g.y < 40 || g.y > height - 40) g.vy *= -1;
        g.x = Math.max(40, Math.min(width - 40, g.x));
        g.y = Math.max(40, Math.min(height - 40, g.y));
        for (const arm of g.arms) {
          arm.angle += 0.0015;
        }
      }
      draw();
      frame = window.requestAnimationFrame(step);
    };

    resize();
    draw();

    if (!reduceMotion) {
      frame = window.requestAnimationFrame(step);
    }

    window.addEventListener("resize", resize);

    return () => {
      window.removeEventListener("resize", resize);
      window.cancelAnimationFrame(frame);
    };
  }, []);

  return <canvas ref={canvasRef} className="bg-lines" aria-hidden="true" />;
}
