"use client";

import { useEffect, useRef } from "react";

export default function ParticleBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mouseRef = useRef({ x: 0.55, y: 0.4 });
  const animRef = useRef<number>(0);
  const timeRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;

    let w = 0, h = 0;

    // Light ray beams
    interface Ray {
      x: number; angle: number; width: number; length: number;
      speed: number; opacity: number; color: string; phase: number;
      type: "blue" | "orange";
    }
    let rays: Ray[] = [];

    // Fog clouds
    interface Cloud {
      x: number; y: number; r: number;
      vx: number; vy: number;
      opacity: number; color: string;
      phase: number; speed: number;
      layer: "back" | "front";
    }
    let clouds: Cloud[] = [];

    const init = () => {
      const dpr = Math.min(window.devicePixelRatio, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = w + "px";
      canvas.style.height = h + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Diagonal light rays — flowing from upper-right to lower-left
      rays = [];
      const blueColors = [
        "30, 120, 255",
        "50, 140, 255",
        "70, 160, 255",
        "40, 100, 240",
        "60, 130, 255",
        "80, 170, 255",
        "100, 180, 255",
        "45, 110, 250",
        "90, 165, 255",
        "35, 125, 245",
      ];
      // Blue rays — the dominant streaks
      for (let i = 0; i < 14; i++) {
        rays.push({
          x: w * (-0.2 + (i / 14) * 1.4),
          angle: -0.55 + (Math.random() - 0.5) * 0.15, // diagonal ~-30deg
          width: 2 + Math.random() * 6,
          length: Math.max(w, h) * (1.2 + Math.random() * 0.6),
          speed: 0.15 + Math.random() * 0.25,
          opacity: 0.04 + Math.random() * 0.08,
          color: blueColors[i % blueColors.length],
          phase: Math.random() * Math.PI * 2,
          type: "blue",
        });
      }
      // Thinner, brighter blue accent rays
      for (let i = 0; i < 6; i++) {
        rays.push({
          x: w * (0.1 + (i / 6) * 0.8),
          angle: -0.55 + (Math.random() - 0.5) * 0.1,
          width: 0.5 + Math.random() * 1.5,
          length: Math.max(w, h) * (1.3 + Math.random() * 0.5),
          speed: 0.2 + Math.random() * 0.3,
          opacity: 0.1 + Math.random() * 0.15,
          color: blueColors[i % blueColors.length],
          phase: Math.random() * Math.PI * 2,
          type: "blue",
        });
      }
      // Orange accent rays — thin, sparse
      for (let i = 0; i < 4; i++) {
        rays.push({
          x: w * (0.3 + (i / 4) * 0.6),
          angle: -0.55 + (Math.random() - 0.5) * 0.12,
          width: 0.5 + Math.random() * 1.5,
          length: Math.max(w, h) * (1.2 + Math.random() * 0.5),
          speed: 0.18 + Math.random() * 0.2,
          opacity: 0.06 + Math.random() * 0.08,
          color: "218, 120, 50",
          phase: Math.random() * Math.PI * 2,
          type: "orange",
        });
      }

      // Fog clouds for atmosphere
      clouds = [];
      const fogColors = [
        "30, 80, 180",
        "40, 100, 200",
        "20, 60, 150",
        "50, 110, 210",
        "25, 70, 160",
        "60, 120, 220",
        "15, 50, 130",
        "35, 90, 190",
      ];
      // Back clouds
      for (let i = 0; i < 12; i++) {
        clouds.push({
          x: w * (0.2 + Math.random() * 0.7),
          y: h * (0.1 + Math.random() * 0.5),
          r: w * (0.1 + Math.random() * 0.25),
          vx: (Math.random() - 0.5) * 0.12,
          vy: (Math.random() - 0.5) * 0.05,
          opacity: 0.015 + Math.random() * 0.025,
          color: fogColors[i % fogColors.length],
          phase: Math.random() * Math.PI * 2,
          speed: 0.002 + Math.random() * 0.003,
          layer: "back",
        });
      }
      // Front clouds — pass in front of text
      for (let i = 0; i < 8; i++) {
        clouds.push({
          x: w * (0.1 + Math.random() * 0.8),
          y: h * (0.15 + Math.random() * 0.4),
          r: w * (0.06 + Math.random() * 0.15),
          vx: (Math.random() - 0.5) * 0.18,
          vy: (Math.random() - 0.5) * 0.06,
          opacity: 0.008 + Math.random() * 0.018,
          color: fogColors[i % fogColors.length],
          phase: Math.random() * Math.PI * 2,
          speed: 0.003 + Math.random() * 0.004,
          layer: "front",
        });
      }
    };

    const onMouse = (e: MouseEvent) => {
      mouseRef.current.x = e.clientX / w;
      mouseRef.current.y = e.clientY / h;
    };

    const drawCloud = (c: Cloud, t: number) => {
      c.phase += c.speed;
      c.x += c.vx + Math.sin(t * 0.001 + c.phase) * 0.2;
      c.y += c.vy + Math.cos(t * 0.0008 + c.phase * 0.7) * 0.1;
      if (c.x < -c.r * 1.5) c.x = w + c.r;
      if (c.x > w + c.r * 1.5) c.x = -c.r;

      const alpha = c.opacity * (0.6 + 0.4 * Math.sin(c.phase));
      const grad = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, c.r);
      grad.addColorStop(0, `rgba(${c.color}, ${alpha * 2})`);
      grad.addColorStop(0.3, `rgba(${c.color}, ${alpha})`);
      grad.addColorStop(0.6, `rgba(${c.color}, ${alpha * 0.3})`);
      grad.addColorStop(1, "transparent");
      ctx.fillStyle = grad;
      ctx.fillRect(c.x - c.r, c.y - c.r, c.r * 2, c.r * 2);
    };

    const drawRay = (ray: Ray, _t: number) => {
      ray.phase += ray.speed * 0.01;
      const shimmer = 0.6 + 0.4 * Math.sin(ray.phase);
      const alpha = ray.opacity * shimmer;

      const cos = Math.cos(ray.angle);
      const sin = Math.sin(ray.angle);

      // Start and end points
      const sx = ray.x;
      const sy = -ray.length * 0.2;
      const ex = sx + cos * ray.length;
      const ey = sy + sin * ray.length;

      // Draw the ray as a line with gradient
      ctx.save();

      // Glow around the ray
      if (ray.width > 2) {
        ctx.beginPath();
        const perpX = -sin;
        const perpY = cos;
        const glowW = ray.width * 6;
        ctx.moveTo(sx + perpX * glowW, sy + perpY * glowW);
        ctx.lineTo(ex + perpX * glowW, ey + perpY * glowW);
        ctx.lineTo(ex - perpX * glowW, ey - perpY * glowW);
        ctx.lineTo(sx - perpX * glowW, sy - perpY * glowW);
        ctx.closePath();
        const glowGrad = ctx.createLinearGradient(sx, sy, ex, ey);
        glowGrad.addColorStop(0, "transparent");
        glowGrad.addColorStop(0.2, `rgba(${ray.color}, ${alpha * 0.15})`);
        glowGrad.addColorStop(0.5, `rgba(${ray.color}, ${alpha * 0.25})`);
        glowGrad.addColorStop(0.8, `rgba(${ray.color}, ${alpha * 0.15})`);
        glowGrad.addColorStop(1, "transparent");
        ctx.fillStyle = glowGrad;
        ctx.fill();
      }

      // Core ray
      ctx.beginPath();
      const perpX = -sin;
      const perpY = cos;
      const hw = ray.width * 0.5;
      ctx.moveTo(sx + perpX * hw, sy + perpY * hw);
      ctx.lineTo(ex + perpX * hw, ey + perpY * hw);
      ctx.lineTo(ex - perpX * hw, ey - perpY * hw);
      ctx.lineTo(sx - perpX * hw, sy - perpY * hw);
      ctx.closePath();
      const coreGrad = ctx.createLinearGradient(sx, sy, ex, ey);
      coreGrad.addColorStop(0, "transparent");
      coreGrad.addColorStop(0.15, `rgba(${ray.color}, ${alpha * 0.3})`);
      coreGrad.addColorStop(0.4, `rgba(${ray.color}, ${alpha * 0.7})`);
      coreGrad.addColorStop(0.6, `rgba(${ray.color}, ${alpha})`);
      coreGrad.addColorStop(0.85, `rgba(${ray.color}, ${alpha * 0.5})`);
      coreGrad.addColorStop(1, "transparent");
      ctx.fillStyle = coreGrad;
      ctx.fill();

      ctx.restore();
    };

    const draw = () => {
      timeRef.current += 1;
      const t = timeRef.current;

      // Dark background
      ctx.fillStyle = "#0A0A0A";
      ctx.fillRect(0, 0, w, h);

      // Subtle ambient glow — blue tint in center-right
      const amb = ctx.createRadialGradient(w * 0.6, h * 0.35, 0, w * 0.6, h * 0.35, w * 0.7);
      amb.addColorStop(0, "rgba(20, 50, 120, 0.15)");
      amb.addColorStop(0.3, "rgba(15, 40, 100, 0.08)");
      amb.addColorStop(0.6, "rgba(10, 25, 60, 0.03)");
      amb.addColorStop(1, "transparent");
      ctx.fillStyle = amb;
      ctx.fillRect(0, 0, w, h);

      // === BACK FOG ===
      for (const c of clouds) {
        if (c.layer === "back") drawCloud(c, t);
      }

      // === LIGHT RAYS — diagonal beams ===
      // Slowly drift the rays
      for (const ray of rays) {
        ray.x += Math.sin(t * 0.0005 + ray.phase) * 0.08;
        drawRay(ray, t);
      }

      // === ULTRON TEXT ===
      const fontSize = Math.min(w * 0.135, h * 0.2, 170);
      const textX = w * 0.5;
      const textY = h * 0.34;

      ctx.save();
      ctx.font = `600 ${fontSize}px "Outfit", "Inter", system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      // Text gradient — metallic with light from upper right
      const tg = ctx.createLinearGradient(
        textX - fontSize * 2, textY - fontSize * 0.4,
        textX + fontSize * 2.5, textY + fontSize * 0.6
      );
      tg.addColorStop(0, "rgba(255,255,255,0.06)");
      tg.addColorStop(0.12, "rgba(255,255,255,0.12)");
      tg.addColorStop(0.28, "rgba(180,195,220,0.3)");
      tg.addColorStop(0.42, "rgba(255,255,255,0.6)");
      tg.addColorStop(0.52, "rgba(255,255,255,0.88)");
      tg.addColorStop(0.6, "rgba(240,245,255,0.92)");
      tg.addColorStop(0.72, "rgba(200,210,230,0.45)");
      tg.addColorStop(0.85, "rgba(140,155,180,0.15)");
      tg.addColorStop(1, "rgba(80,90,110,0.04)");

      // Glow pass
      ctx.shadowColor = "rgba(50, 120, 255, 0.12)";
      ctx.shadowBlur = 100;
      ctx.fillStyle = tg;
      ctx.fillText("ULTRON", textX, textY);

      // Sharp pass
      ctx.shadowColor = "rgba(100, 160, 255, 0.06)";
      ctx.shadowBlur = 30;
      ctx.fillText("ULTRON", textX, textY);
      ctx.shadowBlur = 0;
      ctx.shadowColor = "transparent";

      ctx.restore();

      // === FRONT FOG — passes over the text ===
      for (const c of clouds) {
        if (c.layer === "front") drawCloud(c, t);
      }

      // === VIGNETTE ===
      const topV = ctx.createLinearGradient(0, 0, 0, h * 0.18);
      topV.addColorStop(0, "rgba(10, 10, 10, 0.75)");
      topV.addColorStop(1, "transparent");
      ctx.fillStyle = topV;
      ctx.fillRect(0, 0, w, h * 0.18);

      const botV = ctx.createLinearGradient(0, h * 0.78, 0, h);
      botV.addColorStop(0, "transparent");
      botV.addColorStop(1, "rgba(10, 10, 10, 0.9)");
      ctx.fillStyle = botV;
      ctx.fillRect(0, h * 0.78, w, h * 0.22);

      const leftV = ctx.createLinearGradient(0, 0, w * 0.12, 0);
      leftV.addColorStop(0, "rgba(10, 10, 10, 0.6)");
      leftV.addColorStop(1, "transparent");
      ctx.fillStyle = leftV;
      ctx.fillRect(0, 0, w * 0.12, h);

      animRef.current = requestAnimationFrame(draw);
    };

    init();
    window.addEventListener("resize", init);
    window.addEventListener("mousemove", onMouse);
    animRef.current = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(animRef.current);
      window.removeEventListener("resize", init);
      window.removeEventListener("mousemove", onMouse);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 z-0"
    />
  );
}
