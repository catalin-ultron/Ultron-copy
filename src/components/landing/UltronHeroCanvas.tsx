"use client";

import React, { useEffect, useRef } from "react";

/* ── GLSL Shaders ── */

const VERT_SRC = `#version 300 es
in vec2 aPosition;
void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;

const FRAG_SRC = `#version 300 es
precision highp float;

uniform float uTime;
uniform vec2 uMouse;
uniform vec2 uResolution;

out vec4 fragColor;

vec3 mod289v3(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289v4(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289v4(((x * 34.0) + 10.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

float snoise(vec3 v) {
  const vec2 C = vec2(1.0/6.0, 1.0/3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289v3(i);
  vec4 p = permute(permute(permute(
    i.z + vec4(0.0, i1.z, i2.z, 1.0))
    + i.y + vec4(0.0, i1.y, i2.y, 1.0))
    + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m*m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
}

float fbm3(vec3 p) {
  float v = 0.0, a = 0.5, f = 1.0;
  for (int i = 0; i < 3; i++) { v += a * snoise(p * f); f *= 2.05; a *= 0.48; }
  return v;
}

float fbm4(vec3 p) {
  float v = 0.0, a = 0.5, f = 1.0;
  for (int i = 0; i < 3; i++) { v += a * snoise(p * f); f *= 2.05; a *= 0.48; }
  return v;
}

vec2 curlNoise(vec3 p) {
  float e = 0.012;
  float dy = snoise(vec3(p.x, p.y + e, p.z)) - snoise(vec3(p.x, p.y - e, p.z));
  float dx = snoise(vec3(p.x + e, p.y, p.z)) - snoise(vec3(p.x - e, p.y, p.z));
  return vec2(dy, -dx) / (2.0 * e);
}

float filament(float nx, float ny, float centre, float freq, float drft, float seed, float thickness, float amplitude) {
  float ax = nx + drft;
  vec2 curl = curlNoise(vec3(nx * 4.0 + seed * 0.06, ny * 3.2, uTime * 0.13));
  float cs = 0.8 + fract(seed * 0.618) * 0.4;
  float cx = ax + curl.x * 0.032 * cs;
  float cy = ny + curl.y * 0.024 * cs;
  float ribbonY = centre + sin(cx * freq + seed * 6.0) * amplitude;
  float dist = abs(cy - ribbonY);
  float envelope = exp(-(dist * dist) / (thickness * thickness));
  float along = snoise(vec3(cx * 1.5, ribbonY * 1.2, seed + 10.0));
  return envelope * (0.7 + along * 0.3);
}

void main() {
  vec2 uv = gl_FragCoord.xy / uResolution;
  float nx = uv.x;
  float ny = 1.0 - uv.y;

  float drift = uTime * 1.4;
  float ax = nx + drift;
  float mx = uMouse.x;
  float my = uMouse.y;

  float aspect = uResolution.x / uResolution.y;
  float vertScale = min(aspect, 1.0);

  float centre = 0.48 - nx * 0.04
    + snoise(vec3(ax * 0.9, 0.0, 0.0)) * 0.026
    + sin(ax * 2.4) * 0.012;

  float dy = ny - centre;
  float streamCarry = 0.10 + 0.90 * exp(-(1.02 - nx) * 1.85);

  // Per-letter obstacle deflection (scaled down on mobile/portrait)
  float fixedCentre = 0.46;
  float isMobile = step(aspect, 1.0);
  float letterHalfH = mix(0.08, 0.10, isMobile);
  float lL[6] = float[6](0.25, 0.34, 0.39, 0.46, 0.52, 0.61);
  float lR[6] = float[6](0.34, 0.39, 0.46, 0.52, 0.61, 0.72);
  float obstacleScale = mix(1.0, 0.4, isMobile);

  float deflection = 0.0;
  if (isMobile < 0.5) {
    for (int i = 0; i < 6; i++) {
      float lcx = (lL[i] + lR[i]) * 0.5;
      float lhw = (lR[i] - lL[i]) * 0.5;
      float gx = exp(-pow((nx - lcx) / (lhw * 0.9), 2.0));
      float gy = exp(-pow((ny - fixedCentre) / (letterHalfH * 0.85), 2.0));
      deflection += gx * gy * 0.028;
    }
  }
  float dyForEnv = dy + sign(dy) * deflection;

  float edgeNoise = snoise(vec3(ax * 6.0, ny * 5.0, uTime * 0.09)) * 0.025;
  float spread = (0.06 + nx * 0.52 + edgeNoise) * (0.7 + 0.3 * vertScale);
  float baseEnv = exp(-(dyForEnv * dyForEnv) / (spread * spread));

  float t1 = fbm4(vec3(ax * 1.6, ny * 2.8, 0.0));
  float t2 = fbm3(vec3(ax * 3.1 + 0.7, ny * 4.2, 1.0));
  float t3 = snoise(vec3(ax * 1.5, ny * 2.4, 2.0));
  float t4 = snoise(vec3(ax * 0.6, ny * 0.9, 3.0));

  vec2 cloudCurl = curlNoise(vec3(nx * 2.0, ny * 1.6, uTime * 0.07));
  float warpX = t4 * 0.18 + t2 * 0.04 + cloudCurl.x * 0.032;
  float warpY = t3 * 0.09 + t1 * 0.03 + cloudCurl.y * 0.026;
  float t5 = fbm3(vec3(ax * 2.1 + warpX, ny * 2.8 + warpY, 4.0));

  float turbulence = 0.6 + t1 * 0.16 + t2 * 0.10 + t3 * 0.06 + t5 * 0.10;

  float coreSpread = 0.045 + streamCarry * 0.065;
  float coreDy = dy + t4 * 0.015;
  float coreBeam = exp(-(coreDy * coreDy) / (coreSpread * coreSpread));
  float coreFlow = 0.56 + 0.44 * snoise(vec3(ax * 2.4 - warpX * 0.4, ny * 4.6 + warpY * 0.3, 5.0));

  float arcFactor = clamp((nx - 0.18) / 0.62, 0.0, 1.0);
  float curvedArc = pow(arcFactor, 0.4);

  float filamentSum = 0.0;
  for (int i = 0; i < 20; i++) {
    float fi = float(i);
    float t = fi / 19.0;
    float baseOffset = (t - 0.5) * 2.0;
    float fanSpread = 0.10 + arcFactor * 0.28;
    float offset = baseOffset * fanSpread;
    float freq = 1.4 + mod(fi * 0.31, 1.0);
    float driftMult = 0.92 + t * 0.16;
    float seed = fi * 1.3;
    float thick = 0.034 + mod(fi * 0.17, 0.016) + streamCarry * 0.032;
    float amp = (0.03 + mod(fi * 0.21, 0.04)) * (0.5 + 0.5 * vertScale);
    filamentSum += filament(nx, ny, centre + curvedArc * offset * vertScale, freq, drift * driftMult, seed, thick, amp);
  }
  filamentSum /= 20.0;

  float wordFade = smoothstep(0.16, 0.30, nx);
  float filamentIntensity = filamentSum * (0.40 + streamCarry * 0.60) * wordFade;

  float srcX = 1.05;
  float srcY = centre + t4 * 0.008;
  float srcDx = nx - srcX;
  float srcDy = ny - srcY;

  float rightFade = clamp((nx - 0.4) / 0.6, 0.0, 1.0);
  float srcBloomH = 0.028 + rightFade * 0.08;
  float srcBloomV = 0.026 + rightFade * 0.22;
  float srcCoreV  = 0.009 + rightFade * 0.05;
  float srcHazeH  = 0.08  + rightFade * 0.18;
  float srcHazeV  = 0.065 + rightFade * 0.40;

  float srcBloom = exp(-(srcDx * srcDx / srcBloomH + srcDy * srcDy / srcBloomV) * 1.6);
  float srcCore  = exp(-(srcDx * srcDx / 0.009     + srcDy * srcDy / srcCoreV ) * 2.5);
  float srcHaze  = exp(-(srcDx * srcDx / srcHazeH   + srcDy * srcDy / srcHazeV ) * 1.1);

  float tailDx = max(0.0, 1.02 - nx);
  float tailCarry = exp(-tailDx * 1.6);
  float tailSpread = 0.04 + tailCarry * 0.16 * (0.15 + nx * 0.85);
  float blueTail = exp(-(dy * dy) / (tailSpread * tailSpread)) * tailCarry;

  float leftPersistence = smoothstep(0.16, 0.30, nx);

  float intensity = 0.0;
  intensity += baseEnv * turbulence * (0.20 + streamCarry * 0.38);
  intensity += coreBeam * coreFlow * (0.15 + streamCarry * 0.22);
  intensity += blueTail * (0.16 + turbulence * 0.10);
  intensity += srcHaze * 0.16;
  intensity += srcBloom * 0.05;
  intensity += srcCore * 0.05;
  float midBoost = exp(-pow((nx - 0.53) / 0.11, 2.0)) * 0.14;
  intensity += midBoost * baseEnv * turbulence;
  intensity *= leftPersistence;

  float filPersist = smoothstep(0.16, 0.30, nx);
  intensity += filamentIntensity * 1.6 * filPersist;

  float nearMouse = exp(-((nx - mx) * (nx - mx) * 18.0 + (ny - my) * (ny - my) * 40.0));
  intensity += nearMouse * 0.025;

  // === Per-letter obstacle attenuation (desktop only) ===
  float obstacleAtten = 1.0;
  float channelBoost = 0.0;
  float lTop = fixedCentre - letterHalfH;
  float lBot = fixedCentre + letterHalfH;

  if (isMobile < 0.5) {
  for (int i = 0; i < 6; i++) {
    float lcx = (lL[i] + lR[i]) * 0.5;
    float lhw = (lR[i] - lL[i]) * 0.5;

    float gx = exp(-pow((nx - lcx) / (lhw * 0.85), 2.0));
    float gy = exp(-pow((ny - fixedCentre) / (letterHalfH * 0.80), 2.0));
    float presence = gx * gy;

    obstacleAtten *= mix(1.0, 0.45, presence);

    // Wake shadow behind each letter (left side)
    float wakeDist = max(0.0, lL[i] - nx);
    float wake = exp(-wakeDist / 0.025) * step(nx, lL[i]) * gy * 0.12;
    obstacleAtten *= (1.0 - wake);

    float edgeTop = exp(-pow((ny - lTop) / 0.035, 2.0)) * gx;
    float edgeBot = exp(-pow((ny - lBot) / 0.035, 2.0)) * gx;
    channelBoost += (edgeTop + edgeBot) * 0.10 * streamCarry;
  }
  } // end desktop-only obstacles

  intensity *= obstacleAtten;
  intensity += channelBoost;

  float gamma = mix(0.9, 1.1, isMobile);
  intensity = clamp(pow(max(0.0, intensity), gamma), 0.0, 1.0);

  float hazeAmount = srcHaze * 0.08 + blueTail * 0.08 + baseEnv * streamCarry * 0.04;
  float bgNavy = exp(-(dy * dy) / (0.32 * 0.32)) * (0.03 + (1.0 - nx) * 0.08) * smoothstep(0.16, 0.30, nx);
  float filHue = filamentIntensity * (0.03 + (1.0 - nx) * 0.06);
  float totalI = intensity + bgNavy;

  float whiteCoreMix = clamp(srcCore * 0.9, 0.0, 1.0);
  float icyMix = clamp(srcBloom * 0.35 + srcHaze * 0.20, 0.0, 1.0);
  float paleBlueMix = clamp(srcHaze * 0.40 + blueTail * 0.35 + baseEnv * streamCarry * 0.10, 0.0, 1.0);

  float warmShift = pow(1.0 - clamp((nx - 0.22) / 0.44, 0.0, 1.0), 2.6);
  float wordWarm = smoothstep(0.20, 0.32, nx) * smoothstep(0.78, 0.65, nx) * 0.40;
  float hazeOnly = 1.0 - smoothstep(0.12, 0.40, totalI);
  float warmEffect = max(warmShift, wordWarm) * hazeOnly;
  float icyBand = smoothstep(0.65, 0.48, nx) * smoothstep(0.25, 0.42, nx);

  float r = clamp(totalI * (0.48 + warmEffect * 0.18) + whiteCoreMix * 0.85 + icyMix * 0.50 + paleBlueMix * 0.03 + hazeAmount * 0.02, 0.0, 1.0);
  float g = clamp(totalI * (0.52 - warmEffect * 0.08) + whiteCoreMix * 0.88 + icyMix * 0.58 + paleBlueMix * 0.07 + hazeAmount * 0.03 + filHue * 0.04 + icyBand * 0.02, 0.0, 1.0);
  float b = clamp(totalI * (0.62 - warmEffect * 0.20 + icyBand * 0.12) + whiteCoreMix * 0.92 + icyMix * 0.72 + paleBlueMix * 0.18 + hazeAmount * 0.06 + bgNavy * 0.12 + filHue * 0.10 + icyBand * 0.05, 0.0, 1.0);
  float alpha = clamp(totalI + bgNavy * 0.50, 0.0, 1.0);

  fragColor = vec4(r, g, b, alpha);
}`;

/* ── WebGL helpers ── */

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, source);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    console.error("Shader:", gl.getShaderInfoLog(s));
    gl.deleteShader(s);
    return null;
  }
  return s;
}

function createProgram(gl: WebGL2RenderingContext): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
  if (!vs || !fs) return null;
  const prog = gl.createProgram();
  if (!prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.error("Program:", gl.getProgramInfoLog(prog));
    return null;
  }
  return prog;
}

/* ── Letter rendering (2D canvas) ── */

function drawLetterCoupling(
  ctx: CanvasRenderingContext2D, w: number, h: number, dpr: number,
  lines: string[], mode: "word" | "heading"
) {
  const cx = w * 0.5;
  const cssW = w / dpr;

  let fontSize: number;
  let fontWeight: number;
  let lineGap: number;

  if (mode === "word") {
    fontSize = cssW < 640 ? Math.min(w * 0.28, 320) : Math.min(w * 0.17, 220 * dpr);
    fontWeight = 605;
    lineGap = fontSize * 1.1;
  } else {
    fontSize = cssW < 640 ? Math.min(w * 0.065, 90) : Math.min(w * 0.038, 68);
    fontWeight = 500;
    lineGap = fontSize * 1.2;
  }

  const font = `${fontWeight} ${fontSize}px -apple-system, "Helvetica Neue", Arial, sans-serif`;
  const totalH = lineGap * (lines.length - 1);
  const baseY = h * 0.46 - totalH * 0.5;

  ctx.save();
  ctx.font = font;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;

  const fillLines = () => {
    for (let i = 0; i < lines.length; i++) ctx.fillText(lines[i], cx, baseY + i * lineGap);
  };

  let maxW = 0;
  for (const line of lines) maxW = Math.max(maxW, ctx.measureText(line).width);
  const leftX = cx - maxW * 0.5;
  const rightX = cx + maxW * 0.5;
  const textWidth = rightX - leftX;

  // Per-character gradient fill for directional wisps
  const fillCharsGradient = (baseAlpha: number) => {
    for (let li = 0; li < lines.length; li++) {
      const line = lines[li];
      const y = baseY + li * lineGap;
      const lineW = ctx.measureText(line).width;
      let charX = cx - lineW * 0.5;
      for (const char of line) {
        const cw = ctx.measureText(char).width;
        const charCx = charX + cw * 0.5;
        const t = Math.max(0, Math.min(1, (charCx - leftX) / textWidth));
        const intensity = Math.pow(t, 1.5);
        ctx.globalAlpha = baseAlpha * intensity;
        ctx.textAlign = "center";
        ctx.fillText(char, charCx, y);
        charX += cw;
      }
    }
    ctx.textAlign = "center";
  };

  ctx.globalCompositeOperation = "screen";

  ctx.shadowColor = "rgba(75,105,178,0.22)";
  ctx.shadowBlur = 80 * dpr;
  ctx.fillStyle = "rgba(0,0,0,0)";
  fillLines();

  ctx.shadowColor = "rgba(105,138,208,0.30)";
  ctx.shadowBlur = 36 * dpr;
  fillLines();

  ctx.shadowColor = "rgba(145,170,235,0.42)";
  ctx.shadowBlur = 12 * dpr;
  fillLines();

  ctx.shadowBlur = 0;
  ctx.shadowColor = "transparent";

  ctx.shadowBlur = 0;
  ctx.shadowColor = "transparent";
  ctx.globalCompositeOperation = "source-over";
  const grad = ctx.createLinearGradient(leftX, 0, rightX, 0);
  grad.addColorStop(0.00, "rgba(120, 135, 175,  0.45)");
  grad.addColorStop(0.15, "rgba(160, 175, 210,  0.62)");
  grad.addColorStop(0.35, "rgba(195, 205, 235,  0.78)");
  grad.addColorStop(0.55, "rgba(220, 228, 250,  0.88)");
  grad.addColorStop(0.75, "rgba(240, 245, 255,  0.94)");
  grad.addColorStop(0.90, "rgba(255, 255, 255,  0.98)");
  grad.addColorStop(1.00, "rgba(255, 255, 255,  1.00)");
  ctx.fillStyle = grad;
  fillLines();

  ctx.globalCompositeOperation = "screen";

  ctx.shadowColor = "rgba(130,162,228,0.24)";
  ctx.shadowBlur = 34 * dpr;
  ctx.fillStyle = "rgba(0,0,0,0)";
  fillLines();

  ctx.shadowColor = "rgba(160,188,245,0.34)";
  ctx.shadowBlur = 14 * dpr;
  fillLines();

  ctx.shadowColor = "rgba(190,212,255,0.26)";
  ctx.shadowBlur = 5 * dpr;
  fillLines();

  ctx.shadowBlur = 0;
  ctx.shadowColor = "transparent";

  const hazeGrad = ctx.createLinearGradient(leftX, 0, rightX, 0);
  hazeGrad.addColorStop(0.0, "rgba(60,80,130,0.0)");
  hazeGrad.addColorStop(0.3, "rgba(80,105,165,0.05)");
  hazeGrad.addColorStop(0.6, "rgba(105,135,200,0.10)");
  hazeGrad.addColorStop(1.0, "rgba(130,162,225,0.16)");
  ctx.fillStyle = hazeGrad;
  fillLines();

  // Atmospheric contour residue — per-character directional wisps
  // Clip to text region: hard stop at left edge of first letter
  ctx.save();
  ctx.beginPath();
  ctx.rect(leftX - fontSize * 0.02, 0, w, h);
  ctx.clip();

  ctx.globalCompositeOperation = "screen";
  ctx.fillStyle = "rgba(0,0,0,0)";

  // Immediate contour — tightest
  ctx.shadowColor = "rgba(135,162,225,0.55)";
  ctx.shadowBlur = 5 * dpr;
  ctx.shadowOffsetX = 1.5 * dpr;
  ctx.shadowOffsetY = -0.5 * dpr;
  fillCharsGradient(0.14);

  // Tight contour wisps — flow-biased rightward
  ctx.shadowColor = "rgba(120,150,215,0.50)";
  ctx.shadowBlur = 11 * dpr;
  ctx.shadowOffsetX = 4 * dpr;
  ctx.shadowOffsetY = -2 * dpr;
  fillCharsGradient(0.12);

  // Upward wisp
  ctx.shadowColor = "rgba(110,140,208,0.45)";
  ctx.shadowBlur = 18 * dpr;
  ctx.shadowOffsetX = 0.5 * dpr;
  ctx.shadowOffsetY = -6 * dpr;
  fillCharsGradient(0.10);

  // Counter-offset bleed
  ctx.shadowColor = "rgba(98,128,195,0.42)";
  ctx.shadowBlur = 24 * dpr;
  ctx.shadowOffsetX = -6 * dpr;
  ctx.shadowOffsetY = 4 * dpr;
  fillCharsGradient(0.09);

  // Downward drift
  ctx.shadowColor = "rgba(88,118,190,0.38)";
  ctx.shadowBlur = 20 * dpr;
  ctx.shadowOffsetX = 7 * dpr;
  ctx.shadowOffsetY = 6 * dpr;
  fillCharsGradient(0.08);

  // Leftward wisp
  ctx.shadowColor = "rgba(108,138,205,0.35)";
  ctx.shadowBlur = 15 * dpr;
  ctx.shadowOffsetX = -4 * dpr;
  ctx.shadowOffsetY = -1.5 * dpr;
  fillCharsGradient(0.09);

  // Medium atmospheric haze
  ctx.shadowColor = "rgba(100,132,198,0.32)";
  ctx.shadowBlur = 40 * dpr;
  ctx.shadowOffsetX = -8 * dpr;
  ctx.shadowOffsetY = -3 * dpr;
  fillCharsGradient(0.07);

  // Wide atmospheric wash — 3D depth
  ctx.shadowColor = "rgba(90,120,185,0.28)";
  ctx.shadowBlur = 70 * dpr;
  ctx.shadowOffsetX = 4 * dpr;
  ctx.shadowOffsetY = 2 * dpr;
  fillCharsGradient(0.06);

  // Outer atmospheric trail
  ctx.shadowColor = "rgba(80,112,178,0.24)";
  ctx.shadowBlur = 90 * dpr;
  ctx.shadowOffsetX = 12 * dpr;
  ctx.shadowOffsetY = -4 * dpr;
  fillCharsGradient(0.05);

  ctx.restore();

  // Right-side white bloom — overexposed highlight on rightmost letters
  ctx.save();
  ctx.beginPath();
  ctx.rect(leftX + textWidth * 0.5, 0, w, h);
  ctx.clip();
  ctx.globalCompositeOperation = "screen";
  ctx.fillStyle = "rgba(0,0,0,0)";
  ctx.font = font;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // Pure white core on rightmost letters
  ctx.shadowColor = "rgba(255,255,255,0.95)";
  ctx.shadowBlur = 4 * dpr;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
  ctx.globalAlpha = 0.85;
  fillLines();

  // Tight white bloom
  ctx.shadowColor = "rgba(240,245,255,0.80)";
  ctx.shadowBlur = 14 * dpr;
  ctx.globalAlpha = 0.65;
  fillLines();

  // Medium bloom
  ctx.shadowColor = "rgba(210,225,255,0.55)";
  ctx.shadowBlur = 35 * dpr;
  ctx.globalAlpha = 0.5;
  fillLines();

  // Wide bloom halo
  ctx.shadowColor = "rgba(170,195,245,0.35)";
  ctx.shadowBlur = 75 * dpr;
  ctx.globalAlpha = 0.35;
  fillLines();

  // Massive outer glow
  ctx.shadowColor = "rgba(130,160,220,0.25)";
  ctx.shadowBlur = 120 * dpr;
  ctx.globalAlpha = 0.25;
  fillLines();

  ctx.restore();

  ctx.restore();
}

/* ── Edge vignette (2D canvas — unchanged) ── */

function drawVignette(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const top = ctx.createLinearGradient(0, 0, 0, h * 0.18);
  top.addColorStop(0, "rgba(12,12,12,1)");
  top.addColorStop(1, "transparent");
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, w, h * 0.18);

  const bot = ctx.createLinearGradient(0, h * 0.75, 0, h);
  bot.addColorStop(0, "transparent");
  bot.addColorStop(1, "rgba(12,12,12,1)");
  ctx.fillStyle = bot;
  ctx.fillRect(0, h * 0.7, w, h * 0.3);

  const left = ctx.createLinearGradient(0, 0, w * 0.18, 0);
  left.addColorStop(0, "rgba(12,12,12,1)");
  left.addColorStop(0.6, "rgba(12,12,12,0.5)");
  left.addColorStop(1, "transparent");
  ctx.fillStyle = left;
  ctx.fillRect(0, 0, w * 0.18, h);
}

interface UltronHeroCanvasProps {
  titleLines?: string[];
  titleMode?: "word" | "heading";
}

export default function UltronHeroCanvas({ titleLines = ["ultron"], titleMode = "word" }: UltronHeroCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mouseRef = useRef({ x: 0.75, y: 0.46, targetX: 0.75, targetY: 0.46 });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const glCanvas = document.createElement("canvas");
    const gl = glCanvas.getContext("webgl2", {
      alpha: true,
      premultipliedAlpha: false,
      preserveDrawingBuffer: true,
      antialias: false,
    });
    if (!gl) return;

    const program = createProgram(gl);
    if (!program) return;

    const quad = new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]);
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, quad, gl.STATIC_DRAW);

    const aPos = gl.getAttribLocation(program, "aPosition");
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

    gl.useProgram(program);
    const uTime = gl.getUniformLocation(program, "uTime");
    const uMouse = gl.getUniformLocation(program, "uMouse");
    const uRes = gl.getUniformLocation(program, "uResolution");

    let frameId = 0;
    let lastRenderTime = 0;
    let isVisible = true;
    const dpr = window.devicePixelRatio || 1;
    const renderScale = 4;

    const textCanvas = document.createElement("canvas");
    const textCtx = textCanvas.getContext("2d")!;
    let textDirty = true;
    let isMobile = false;

    function resize() {
      const rect = canvas!.getBoundingClientRect();
      isMobile = rect.width < 640;
      canvas!.width = rect.width * dpr;
      canvas!.height = rect.height * dpr;
      glCanvas.width = Math.max(1, Math.ceil(rect.width * dpr / renderScale));
      glCanvas.height = Math.max(1, Math.ceil(rect.height * dpr / renderScale));
      textCanvas.width = canvas!.width;
      textCanvas.height = canvas!.height;
      textDirty = true;
    }

    function onMouseMove(e: MouseEvent) {
      const rect = canvas!.getBoundingClientRect();
      mouseRef.current.targetX = (e.clientX - rect.left) / rect.width;
      mouseRef.current.targetY = (e.clientY - rect.top) / rect.height;
    }

    resize();
    window.addEventListener("resize", resize);
    canvas.addEventListener("mousemove", onMouseMove);

    function draw(ts: number) {
      frameId = requestAnimationFrame(draw);
      if (!isVisible) return;
      if (ts - lastRenderTime < 32) return;
      lastRenderTime = ts;

      const w = canvas!.width;
      const h = canvas!.height;
      const time = ts * 0.00012;
      const mouse = mouseRef.current;

      mouse.x += (mouse.targetX - mouse.x) * 0.03;
      mouse.y += (mouse.targetY - mouse.y) * 0.03;

      gl!.viewport(0, 0, glCanvas.width, glCanvas.height);
      gl!.uniform1f(uTime, time);
      gl!.uniform2f(uMouse, mouse.x, mouse.y);
      gl!.uniform2f(uRes, glCanvas.width, glCanvas.height);
      gl!.drawArrays(gl!.TRIANGLE_STRIP, 0, 4);

      ctx!.fillStyle = "#0C0C0C";
      ctx!.fillRect(0, 0, w, h);

      ctx!.save();
      ctx!.globalCompositeOperation = "screen";
      ctx!.imageSmoothingEnabled = true;
      ctx!.imageSmoothingQuality = "high";

      ctx!.globalAlpha = 1.0;
      ctx!.drawImage(glCanvas, 0, 0, w, h);

      if (isMobile) {
        ctx!.globalAlpha = 0.30;
        ctx!.drawImage(glCanvas, -w * 0.01, -h * 0.005, w * 1.02, h * 1.01);
        ctx!.globalAlpha = 0.12;
        ctx!.drawImage(glCanvas, -w * 0.03, -h * 0.015, w * 1.06, h * 1.03);
      } else {
        ctx!.globalAlpha = 0.45;
        ctx!.drawImage(glCanvas, -w * 0.01, -h * 0.005, w * 1.02, h * 1.01);
        ctx!.globalAlpha = 0.20;
        ctx!.drawImage(glCanvas, -w * 0.04, -h * 0.02, w * 1.08, h * 1.04);
        ctx!.globalAlpha = 0.08;
        ctx!.drawImage(glCanvas, -w * 0.08, -h * 0.04, w * 1.16, h * 1.08);
      }

      ctx!.restore();

      if (textDirty) {
        textCtx.clearRect(0, 0, w, h);
        drawLetterCoupling(textCtx, w, h, dpr, titleLines, titleMode);
        textDirty = false;
      }
      ctx!.save();
      ctx!.globalCompositeOperation = "screen";
      ctx!.drawImage(textCanvas, 0, 0);
      ctx!.restore();
      drawVignette(ctx!, w, h);
    }

    frameId = requestAnimationFrame(draw);

    const observer = new IntersectionObserver(
      ([entry]) => { isVisible = entry.isIntersecting; },
      { threshold: 0 }
    );
    observer.observe(canvas);

    return () => {
      cancelAnimationFrame(frameId);
      observer.disconnect();
      window.removeEventListener("resize", resize);
      canvas!.removeEventListener("mousemove", onMouseMove);
    };
  }, [titleLines, titleMode]);

  return (
    <div className="relative h-full w-full">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" style={{ background: "#0C0C0C" }} />
    </div>
  );
}
