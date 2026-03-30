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

export default function ParticleBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mouseRef = useRef({ x: 0.5, y: 0.5 });
  const particlesRef = useRef<Particle[]>([]);
  const animRef = useRef<number>(0);
  const timeRef = useRef(0);

  const initParticles = useCallback((w: number, h: number) => {
    const count = Math.min(120, Math.floor((w * h) / 12000));
    const particles: Particle[] = [];
    for (let i = 0; i < count; i++) {
      particles.push({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * 0.3,
        vy: (Math.random() - 0.5) * 0.3,
        size: Math.random() * 2 + 0.5,
        opacity: Math.random() * 0.5 + 0.1,
        pulse: Math.random() * Math.PI * 2,
        pulseSpeed: Math.random() * 0.02 + 0.005,
      });
    }
    particlesRef.current = particles;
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
      ctx.scale(dpr, dpr);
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

      // Clear
      ctx.fillStyle = "#050505";
      ctx.fillRect(0, 0, w, h);

      // Central glow — shifts subtly with mouse
      const glowX = w * 0.5 + (mx - 0.5) * 60;
      const glowY = h * 0.38 + (my - 0.5) * 30;

      // Outer atmospheric glow
      const outerGlow = ctx.createRadialGradient(glowX, glowY, 0, glowX, glowY, w * 0.7);
      outerGlow.addColorStop(0, "rgba(120, 140, 255, 0.06)");
      outerGlow.addColorStop(0.3, "rgba(80, 100, 200, 0.03)");
      outerGlow.addColorStop(0.6, "rgba(40, 50, 120, 0.015)");
      outerGlow.addColorStop(1, "transparent");
      ctx.fillStyle = outerGlow;
      ctx.fillRect(0, 0, w, h);

      // Inner bright glow
      const innerGlow = ctx.createRadialGradient(glowX, glowY, 0, glowX, glowY, w * 0.3);
      innerGlow.addColorStop(0, "rgba(180, 200, 255, 0.08)");
      innerGlow.addColorStop(0.4, "rgba(140, 160, 255, 0.04)");
      innerGlow.addColorStop(1, "transparent");
      ctx.fillStyle = innerGlow;
      ctx.fillRect(0, 0, w, h);

      // Light rays — animated streaks emanating from center
      ctx.save();
      ctx.translate(glowX, glowY);
      const rayCount = 8;
      for (let i = 0; i < rayCount; i++) {
        const angle = (i / rayCount) * Math.PI * 2 + t * 0.001;
        const rayLen = w * 0.4 + Math.sin(t * 0.008 + i * 1.5) * w * 0.1;
        const rayWidth = 0.02 + Math.sin(t * 0.01 + i * 2) * 0.01;

        ctx.save();
        ctx.rotate(angle);
        const rayGrad = ctx.createLinearGradient(0, 0, rayLen, 0);
        rayGrad.addColorStop(0, "rgba(160, 180, 255, 0.04)");
        rayGrad.addColorStop(0.5, "rgba(120, 140, 255, 0.015)");
        rayGrad.addColorStop(1, "transparent");
        ctx.fillStyle = rayGrad;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(rayLen, -rayLen * rayWidth);
        ctx.lineTo(rayLen, rayLen * rayWidth);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();

      // Particles
      const particles = particlesRef.current;
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.pulse += p.pulseSpeed;
        p.x += p.vx;
        p.y += p.vy;

        // Wrap around
        if (p.x < -10) p.x = w + 10;
        if (p.x > w + 10) p.x = -10;
        if (p.y < -10) p.y = h + 10;
        if (p.y > h + 10) p.y = -10;

        // Subtle mouse repulsion
        const dx = p.x - mx * w;
        const dy = p.y - my * h;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 150) {
          const force = (150 - dist) / 150 * 0.02;
          p.vx += (dx / dist) * force;
          p.vy += (dy / dist) * force;
        }

        // Dampen velocity
        p.vx *= 0.999;
        p.vy *= 0.999;

        const alpha = p.opacity * (0.7 + 0.3 * Math.sin(p.pulse));
        const s = p.size;

        // Glow
        const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, s * 4);
        glow.addColorStop(0, `rgba(200, 210, 255, ${alpha})`);
        glow.addColorStop(0.5, `rgba(150, 170, 255, ${alpha * 0.3})`);
        glow.addColorStop(1, "transparent");
        ctx.fillStyle = glow;
        ctx.fillRect(p.x - s * 4, p.y - s * 4, s * 8, s * 8);

        // Core
        ctx.beginPath();
        ctx.arc(p.x, p.y, s, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(220, 230, 255, ${alpha})`;
        ctx.fill();
      }

      // Draw connections between nearby particles
      ctx.strokeStyle = "rgba(140, 160, 255, 0.03)";
      ctx.lineWidth = 0.5;
      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const dx = particles[i].x - particles[j].x;
          const dy = particles[i].y - particles[j].y;
          const d = dx * dx + dy * dy;
          if (d < 20000) {
            const alpha = (1 - d / 20000) * 0.06;
            ctx.strokeStyle = `rgba(140, 160, 255, ${alpha})`;
            ctx.beginPath();
            ctx.moveTo(particles[i].x, particles[i].y);
            ctx.lineTo(particles[j].x, particles[j].y);
            ctx.stroke();
          }
        }
      }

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
      style={{ pointerEvents: "auto" }}
    />
  );
}
