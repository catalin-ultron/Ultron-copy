"use client";

import { useEffect, useRef, useCallback } from "react";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  opacity: number;
  pulse: number;
  pulseSpeed: number;
}

interface CloudLayer {
  x: number;
  y: number;
  radius: number;
  vx: number;
  vy: number;
  opacity: number;
  color: string;
  pulse: number;
  pulseSpeed: number;
}

export default function ParticleBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mouseRef = useRef({ x: 0.6, y: 0.4 });
  const particlesRef = useRef<Particle[]>([]);
  const cloudsRef = useRef<CloudLayer[]>([]);
  const animRef = useRef<number>(0);
  const timeRef = useRef(0);

  const initParticles = useCallback((w: number, h: number) => {
    // Sparse, subtle star particles
    const count = Math.min(80, Math.floor((w * h) / 18000));
    const particles: Particle[] = [];
    for (let i = 0; i < count; i++) {
      particles.push({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.15,
        vy: (Math.random() - 0.5) * 0.15,
        size: Math.random() * 1.5 + 0.3,
        opacity: Math.random() * 0.4 + 0.05,
        pulse: Math.random() * Math.PI * 2,
        pulseSpeed: Math.random() * 0.015 + 0.003,
      });
    }
    particlesRef.current = particles;

    // Volumetric fog/cloud layers — the key to the Grok look
    const clouds: CloudLayer[] = [];
    const cloudColors = [
      "80, 120, 200",  // blue
      "100, 140, 220", // lighter blue
      "60, 80, 160",   // deep blue
      "140, 160, 240", // periwinkle
      "200, 210, 255", // near-white blue
      "40, 60, 140",   // dark blue
    ];
    for (let i = 0; i < 18; i++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = Math.random() * w * 0.3;
      clouds.push({
        x: w * 0.55 + Math.cos(angle) * dist,
        y: h * 0.35 + Math.sin(angle) * dist * 0.6,
        radius: w * (0.15 + Math.random() * 0.25),
        vx: (Math.random() - 0.5) * 0.2,
        vy: (Math.random() - 0.5) * 0.1,
        opacity: 0.015 + Math.random() * 0.035,
        color: cloudColors[i % cloudColors.length],
        pulse: Math.random() * Math.PI * 2,
        pulseSpeed: 0.003 + Math.random() * 0.006,
      });
    }
    cloudsRef.current = clouds;
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio, 2);
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      canvas.style.width = window.innerWidth + "px";
      canvas.style.height = window.innerHeight + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      initParticles(window.innerWidth, window.innerHeight);
    };

    const onMouse = (e: MouseEvent) => {
      mouseRef.current.x = e.clientX / window.innerWidth;
      mouseRef.current.y = e.clientY / window.innerHeight;
    };

    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("mousemove", onMouse);

    const draw = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const mx = mouseRef.current.x;
      const my = mouseRef.current.y;
      timeRef.current += 1;
      const t = timeRef.current;

      // Deep dark background
      ctx.fillStyle = "#030308";
      ctx.fillRect(0, 0, w, h);

      // Light source position — upper right, like Grok
      const lightX = w * 0.7 + (mx - 0.5) * 40;
      const lightY = h * 0.28 + (my - 0.5) * 20;

      // === VOLUMETRIC FOG CLOUDS ===
      const clouds = cloudsRef.current;
      for (let i = 0; i < clouds.length; i++) {
        const c = clouds[i];
        c.pulse += c.pulseSpeed;
        c.x += c.vx + Math.sin(t * 0.002 + i) * 0.1;
        c.y += c.vy + Math.cos(t * 0.0015 + i * 0.7) * 0.05;

        // Soft wrap
        if (c.x < -c.radius) c.x = w + c.radius * 0.5;
        if (c.x > w + c.radius) c.x = -c.radius * 0.5;

        const alpha = c.opacity * (0.7 + 0.3 * Math.sin(c.pulse));
        const grad = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, c.radius);
        grad.addColorStop(0, `rgba(${c.color}, ${alpha * 1.5})`);
        grad.addColorStop(0.3, `rgba(${c.color}, ${alpha * 0.8})`);
        grad.addColorStop(0.6, `rgba(${c.color}, ${alpha * 0.3})`);
        grad.addColorStop(1, "transparent");
        ctx.fillStyle = grad;
        ctx.fillRect(c.x - c.radius, c.y - c.radius, c.radius * 2, c.radius * 2);
      }

      // === MAIN LIGHT SOURCE — bright white/blue bloom ===
      const bloomR = w * 0.5;
      const bloom = ctx.createRadialGradient(lightX, lightY, 0, lightX, lightY, bloomR);
      bloom.addColorStop(0, "rgba(200, 220, 255, 0.12)");
      bloom.addColorStop(0.15, "rgba(160, 180, 255, 0.07)");
      bloom.addColorStop(0.4, "rgba(100, 130, 220, 0.03)");
      bloom.addColorStop(0.7, "rgba(60, 80, 180, 0.01)");
      bloom.addColorStop(1, "transparent");
      ctx.fillStyle = bloom;
      ctx.fillRect(0, 0, w, h);

      // Hot core of light
      const coreR = w * 0.15;
      const core = ctx.createRadialGradient(lightX, lightY, 0, lightX, lightY, coreR);
      core.addColorStop(0, "rgba(255, 255, 255, 0.08)");
      core.addColorStop(0.3, "rgba(220, 230, 255, 0.04)");
      core.addColorStop(1, "transparent");
      ctx.fillStyle = core;
      ctx.fillRect(lightX - coreR, lightY - coreR, coreR * 2, coreR * 2);

      // === LIGHT RAYS — volumetric god rays from light source ===
      ctx.save();
      ctx.translate(lightX, lightY);
      const rayCount = 12;
      for (let i = 0; i < rayCount; i++) {
        const baseAngle = (i / rayCount) * Math.PI * 2;
        const angle = baseAngle + Math.sin(t * 0.003 + i * 1.2) * 0.08;
        const rayLen = w * (0.3 + 0.15 * Math.sin(t * 0.005 + i * 2.1));
        const spread = 0.04 + 0.02 * Math.sin(t * 0.007 + i * 1.7);
        const rayAlpha = 0.015 + 0.01 * Math.sin(t * 0.004 + i * 3);

        ctx.save();
        ctx.rotate(angle);
        const rayGrad = ctx.createLinearGradient(0, 0, rayLen, 0);
        rayGrad.addColorStop(0, `rgba(180, 200, 255, ${rayAlpha * 2})`);
        rayGrad.addColorStop(0.3, `rgba(140, 170, 255, ${rayAlpha})`);
        rayGrad.addColorStop(0.7, `rgba(100, 130, 220, ${rayAlpha * 0.4})`);
        rayGrad.addColorStop(1, "transparent");
        ctx.fillStyle = rayGrad;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(rayLen, -rayLen * spread);
        ctx.lineTo(rayLen, rayLen * spread);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();

      // === HORIZONTAL LIGHT STREAK — the bright band across Grok's middle ===
      const streakY = h * 0.35;
      const streakGrad = ctx.createRadialGradient(
        lightX, streakY, 0,
        lightX, streakY, w * 0.7
      );
      streakGrad.addColorStop(0, "rgba(180, 200, 255, 0.06)");
      streakGrad.addColorStop(0.2, "rgba(120, 150, 230, 0.03)");
      streakGrad.addColorStop(0.5, "rgba(80, 100, 180, 0.01)");
      streakGrad.addColorStop(1, "transparent");
      ctx.save();
      ctx.scale(1, 0.3);
      ctx.fillStyle = streakGrad;
      ctx.fillRect(0, (streakY - w * 0.7) / 0.3, w, (w * 1.4) / 0.3);
      ctx.restore();

      // === STAR PARTICLES ===
      const particles = particlesRef.current;
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.pulse += p.pulseSpeed;
        p.x += p.vx;
        p.y += p.vy;

        if (p.x < -10) p.x = w + 10;
        if (p.x > w + 10) p.x = -10;
        if (p.y < -10) p.y = h + 10;
        if (p.y > h + 10) p.y = -10;

        const alpha = p.opacity * (0.5 + 0.5 * Math.sin(p.pulse));
        const s = p.size;

        // Soft glow
        const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, s * 3);
        glow.addColorStop(0, `rgba(200, 215, 255, ${alpha * 0.8})`);
        glow.addColorStop(0.4, `rgba(160, 180, 255, ${alpha * 0.2})`);
        glow.addColorStop(1, "transparent");
        ctx.fillStyle = glow;
        ctx.fillRect(p.x - s * 3, p.y - s * 3, s * 6, s * 6);

        // Bright core
        ctx.beginPath();
        ctx.arc(p.x, p.y, s * 0.6, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(230, 240, 255, ${alpha})`;
        ctx.fill();
      }

      // Sparse connections — very subtle
      ctx.lineWidth = 0.3;
      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const dx = particles[i].x - particles[j].x;
          const dy = particles[i].y - particles[j].y;
          const d = dx * dx + dy * dy;
          if (d < 25000) {
            const alpha = (1 - d / 25000) * 0.04;
            ctx.strokeStyle = `rgba(120, 150, 220, ${alpha})`;
            ctx.beginPath();
            ctx.moveTo(particles[i].x, particles[i].y);
            ctx.lineTo(particles[j].x, particles[j].y);
            ctx.stroke();
          }
        }
      }

      // === TOP VIGNETTE — dark fade at edges ===
      const topVig = ctx.createLinearGradient(0, 0, 0, h * 0.25);
      topVig.addColorStop(0, "rgba(3, 3, 8, 0.7)");
      topVig.addColorStop(1, "transparent");
      ctx.fillStyle = topVig;
      ctx.fillRect(0, 0, w, h * 0.25);

      const botVig = ctx.createLinearGradient(0, h * 0.8, 0, h);
      botVig.addColorStop(0, "transparent");
      botVig.addColorStop(1, "rgba(3, 3, 8, 0.8)");
      ctx.fillStyle = botVig;
      ctx.fillRect(0, h * 0.8, w, h * 0.2);

      // Side vignettes
      const leftVig = ctx.createLinearGradient(0, 0, w * 0.2, 0);
      leftVig.addColorStop(0, "rgba(3, 3, 8, 0.6)");
      leftVig.addColorStop(1, "transparent");
      ctx.fillStyle = leftVig;
      ctx.fillRect(0, 0, w * 0.2, h);

      const rightVig = ctx.createLinearGradient(w * 0.8, 0, w, 0);
      rightVig.addColorStop(0, "transparent");
      rightVig.addColorStop(1, "rgba(3, 3, 8, 0.5)");
      ctx.fillStyle = rightVig;
      ctx.fillRect(w * 0.8, 0, w * 0.2, h);

      animRef.current = requestAnimationFrame(draw);
    };

    animRef.current = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(animRef.current);
      window.removeEventListener("resize", resize);
      window.removeEventListener("mousemove", onMouse);
    };
  }, [initParticles]);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 z-0"
    />
  );
}
