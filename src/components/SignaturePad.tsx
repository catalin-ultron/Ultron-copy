"use client";

import React, { useRef, useState, useCallback, useEffect } from "react";
import { Undo2, Type, PenTool, Upload, X } from "lucide-react";

// ── Types ──────────────────────────────────────────────────────────────────

type SignatureMode = "draw" | "type" | "upload";

interface SignaturePadProps {
  onChange: (value: { type: SignatureMode; value: string } | null) => void;
  defaultName?: string;
  className?: string;
}

// ── SVG path helper (quadratic Bezier from perfect-freehand output) ──────

function getSvgPathFromStroke(points: number[][]): string {
  if (!points.length) return "";
  const max = points.length - 1;
  const avg = (a: number, b: number) => (a + b) / 2;
  return points.reduce(
    (acc, point, i, arr) => {
      if (i === max) return acc + "Z";
      const next = arr[i + 1];
      return acc + `Q ${point[0]},${point[1]} ${avg(point[0], next[0])},${avg(point[1], next[1])} `;
    },
    `M ${avg(points[0][0], points[1]?.[0] || points[0][0])},${avg(points[0][1], points[1]?.[1] || points[0][1])} `
  );
}

// ── Simple stroke smoothing (replaces perfect-freehand for zero-dep) ──────
// Generates smooth outlines from input points with variable width

function getStroke(
  points: number[][],
  options: { size?: number; thinning?: number; smoothing?: number; streamline?: number } = {}
): number[][] {
  const { size = 8, thinning = 0.5, smoothing = 0.5, streamline = 0.5 } = options;
  if (points.length < 2) return [];

  // Smooth the input points
  const smoothed: number[][] = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const prev = smoothed[smoothed.length - 1];
    const curr = points[i];
    smoothed.push([
      prev[0] + (curr[0] - prev[0]) * (1 - streamline),
      prev[1] + (curr[1] - prev[1]) * (1 - streamline),
    ]);
  }

  // Calculate outline points (left and right of center line)
  const leftPoints: number[][] = [];
  const rightPoints: number[][] = [];

  for (let i = 0; i < smoothed.length; i++) {
    const p = smoothed[i];
    const next = smoothed[Math.min(i + 1, smoothed.length - 1)];
    const prev = smoothed[Math.max(i - 1, 0)];

    // Direction perpendicular to stroke
    const dx = next[0] - prev[0];
    const dy = next[1] - prev[1];
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;

    // Variable width based on position in stroke
    const t = i / (smoothed.length - 1);
    const taper = Math.min(t * 4, 1) * Math.min((1 - t) * 4, 1); // Taper at ends
    const w = (size / 2) * (1 - thinning * (1 - taper));

    leftPoints.push([p[0] + nx * w, p[1] + ny * w]);
    rightPoints.push([p[0] - nx * w, p[1] - ny * w]);
  }

  // Combine into a closed polygon
  return [...leftPoints, ...rightPoints.reverse()];
}

// ── Draw Tab ──────────────────────────────────────────────────────────────

function DrawTab({ onChange }: { onChange: (dataUrl: string | null) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const linesRef = useRef<number[][][]>([]);
  const currentLineRef = useRef<number[][]>([]);
  const isDrawingRef = useRef(false);
  const [canUndo, setCanUndo] = useState(false);

  const DPI = 2;

  const resizeCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * DPI;
    canvas.height = rect.height * DPI;
    redraw();
  }, []);

  useEffect(() => {
    resizeCanvas();
    window.addEventListener("resize", resizeCanvas);
    return () => window.removeEventListener("resize", resizeCanvas);
  }, [resizeCanvas]);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const strokeSize = Math.min(canvas.height, canvas.width) * 0.03;
    const allLines = [...linesRef.current];
    if (currentLineRef.current.length > 1) allLines.push(currentLineRef.current);

    for (const line of allLines) {
      const outline = getStroke(line, { size: strokeSize, thinning: 0.25, smoothing: 0.5, streamline: 0.5 });
      if (outline.length < 2) continue;
      const path = new Path2D(getSvgPathFromStroke(outline));
      ctx.fillStyle = "#000";
      ctx.fill(path);
    }
  }, []);

  const getPoint = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return [0, 0];
    const rect = canvas.getBoundingClientRect();
    return [
      Math.max(0, Math.min((e.clientX - rect.left) * DPI, canvas.width)),
      Math.max(0, Math.min((e.clientY - rect.top) * DPI, canvas.height)),
    ];
  }, []);

  const onPointerDown = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    currentLineRef.current = [getPoint(e)];
    redraw();
  }, [getPoint, redraw]);

  const onPointerMove = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    e.preventDefault();
    currentLineRef.current.push(getPoint(e));
    redraw();
  }, [getPoint, redraw]);

  const onPointerUp = useCallback(() => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    if (currentLineRef.current.length > 1) {
      linesRef.current.push([...currentLineRef.current]);
      setCanUndo(true);
    }
    currentLineRef.current = [];

    const canvas = canvasRef.current;
    if (canvas && linesRef.current.length > 0) {
      onChange(canvas.toDataURL("image/png"));
    } else {
      onChange(null);
    }
  }, [onChange]);

  const undo = useCallback(() => {
    linesRef.current.pop();
    setCanUndo(linesRef.current.length > 0);
    redraw();
    const canvas = canvasRef.current;
    if (canvas && linesRef.current.length > 0) {
      onChange(canvas.toDataURL("image/png"));
    } else {
      onChange(null);
    }
  }, [onChange, redraw]);

  const clear = useCallback(() => {
    linesRef.current = [];
    currentLineRef.current = [];
    setCanUndo(false);
    redraw();
    onChange(null);
  }, [onChange, redraw]);

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-end gap-2 px-3 py-2">
        <button onClick={undo} disabled={!canUndo}
          className="p-1.5 rounded-md text-[rgba(255,255,255,0.5)] hover:text-white transition-colors disabled:opacity-20"
          title="Undo">
          <Undo2 className="w-3.5 h-3.5" />
        </button>
        <button onClick={clear} disabled={!canUndo}
          className="p-1.5 rounded-md text-[rgba(255,255,255,0.5)] hover:text-white transition-colors disabled:opacity-20"
          title="Clear">
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <div className="flex-1 mx-3 mb-3 rounded-lg border border-[rgba(255,255,255,0.1)] bg-white overflow-hidden">
        <canvas
          ref={canvasRef}
          className="w-full h-full cursor-crosshair touch-none"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerLeave={onPointerUp}
        />
      </div>
      <p className="text-center text-[10px] text-[rgba(255,255,255,0.3)] pb-2">Draw your signature above</p>
    </div>
  );
}

// ── Type Tab ──────────────────────────────────────────────────────────────

function TypeTab({ onChange, defaultName }: { onChange: (value: string | null) => void; defaultName?: string }) {
  const [value, setValue] = useState(defaultName || "");

  useEffect(() => {
    if (defaultName && !value) setValue(defaultName);
  }, [defaultName]);

  const handleChange = (text: string) => {
    const trimmed = text.trimStart();
    setValue(trimmed);
    onChange(trimmed || null);
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex-1 flex items-center justify-center px-6">
        <div className="w-full border-b-2 border-[rgba(255,255,255,0.15)] pb-2">
          <input
            type="text"
            value={value}
            onChange={e => handleChange(e.target.value)}
            placeholder="Type your name"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            className="w-full bg-transparent text-center text-3xl text-white placeholder:text-[rgba(255,255,255,0.2)] focus:outline-none"
            style={{ fontFamily: "'Caveat', cursive", fontWeight: 600 }}
          />
        </div>
      </div>
      <p className="text-center text-[10px] text-[rgba(255,255,255,0.3)] pb-2">Your typed name will be used as your signature</p>
    </div>
  );
}

// ── Upload Tab ────────────────────────────────────────────────────────────

function UploadTab({ onChange }: { onChange: (dataUrl: string | null) => void }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);

  const handleFile = useCallback(async (file: File) => {
    if (!file.type.startsWith("image/")) return;
    if (file.size > 5 * 1024 * 1024) return; // 5MB max

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      setPreview(dataUrl);
      onChange(dataUrl);
    };
    reader.readAsDataURL(file);
  }, [onChange]);

  const clear = useCallback(() => {
    setPreview(null);
    onChange(null);
    if (fileRef.current) fileRef.current.value = "";
  }, [onChange]);

  return (
    <div className="flex flex-col h-full">
      <input ref={fileRef} type="file" accept="image/*" className="hidden"
        onChange={e => { const f = e.target.files?.[0]; if (f) handleFile(f); }} />
      <div className="flex-1 flex items-center justify-center px-6">
        {preview ? (
          <div className="relative w-full">
            <div className="w-full h-[120px] rounded-lg border border-[rgba(255,255,255,0.1)] bg-white flex items-center justify-center overflow-hidden">
              <img src={preview} alt="Signature" className="max-w-[80%] max-h-[80%] object-contain" />
            </div>
            <button onClick={clear}
              className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-[#333] border border-[rgba(255,255,255,0.2)] flex items-center justify-center text-[rgba(255,255,255,0.6)] hover:text-white transition-colors">
              <X className="w-3 h-3" />
            </button>
          </div>
        ) : (
          <button onClick={() => fileRef.current?.click()}
            className="w-full h-[120px] rounded-lg border-2 border-dashed border-[rgba(255,255,255,0.1)] hover:border-[rgba(255,255,255,0.2)] flex flex-col items-center justify-center gap-2 transition-all group">
            <Upload className="w-6 h-6 text-[rgba(255,255,255,0.25)] group-hover:text-[rgba(255,255,255,0.5)] transition-colors" />
            <span className="text-[12px] text-[rgba(255,255,255,0.35)] group-hover:text-[rgba(255,255,255,0.6)] transition-colors">Upload signature image</span>
          </button>
        )}
      </div>
      <p className="text-center text-[10px] text-[rgba(255,255,255,0.3)] pb-2">PNG, JPG up to 5MB</p>
    </div>
  );
}

// ── Main SignaturePad ─────────────────────────────────────────────────────

export default function SignaturePad({ onChange, defaultName, className = "" }: SignaturePadProps) {
  const [mode, setMode] = useState<SignatureMode>("draw");
  const [drawValue, setDrawValue] = useState<string | null>(null);
  const [typeValue, setTypeValue] = useState<string | null>(null);
  const [uploadValue, setUploadValue] = useState<string | null>(null);

  const tabs: { id: SignatureMode; label: string; icon: React.ReactNode }[] = [
    { id: "draw", label: "Draw", icon: <PenTool className="w-3.5 h-3.5" /> },
    { id: "type", label: "Type", icon: <Type className="w-3.5 h-3.5" /> },
    { id: "upload", label: "Upload", icon: <Upload className="w-3.5 h-3.5" /> },
  ];

  const handleDrawChange = useCallback((v: string | null) => {
    setDrawValue(v);
    onChange(v ? { type: "draw", value: v } : null);
  }, [onChange]);

  const handleTypeChange = useCallback((v: string | null) => {
    setTypeValue(v);
    onChange(v ? { type: "type", value: v } : null);
  }, [onChange]);

  const handleUploadChange = useCallback((v: string | null) => {
    setUploadValue(v);
    onChange(v ? { type: "upload", value: v } : null);
  }, [onChange]);

  // When switching tabs, emit the current value for the new tab
  const handleTabSwitch = (newMode: SignatureMode) => {
    setMode(newMode);
    if (newMode === "draw") onChange(drawValue ? { type: "draw", value: drawValue } : null);
    else if (newMode === "type") onChange(typeValue ? { type: "type", value: typeValue } : null);
    else onChange(uploadValue ? { type: "upload", value: uploadValue } : null);
  };

  return (
    <div className={`flex flex-col bg-[#1e1e1e] border border-[rgba(255,255,255,0.1)] rounded-xl overflow-hidden ${className}`}>
      {/* Tab bar */}
      <div className="flex border-b border-[rgba(255,255,255,0.08)]">
        {tabs.map(tab => (
          <button key={tab.id} onClick={() => handleTabSwitch(tab.id)}
            className={`flex-1 flex items-center justify-center gap-1.5 py-3 text-[12px] font-medium transition-all ${
              mode === tab.id
                ? "text-white border-b-2 border-white bg-[rgba(255,255,255,0.03)]"
                : "text-[rgba(255,255,255,0.4)] hover:text-[rgba(255,255,255,0.7)]"
            }`}>
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div className="h-[200px]">
        {mode === "draw" && <DrawTab onChange={handleDrawChange} />}
        {mode === "type" && <TypeTab onChange={handleTypeChange} defaultName={defaultName} />}
        {mode === "upload" && <UploadTab onChange={handleUploadChange} />}
      </div>
    </div>
  );
}
