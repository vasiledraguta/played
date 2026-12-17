import {
  CanvasTexture,
  DataTexture,
  LinearFilter,
  RepeatWrapping,
  RGBAFormat,
  UnsignedByteType,
} from "three";
import { MONO } from "../../fonts";
import { DISC_HUB_RADIUS } from "../constants";
import { canvasToTexture, createRandom, createSurface } from "./canvas";

let cachedFilmNormal: DataTexture | null = null;
let cachedShadowTexture: CanvasTexture | null = null;
let cachedRadial: DataTexture | null = null;
let cachedHubPrint: CanvasTexture | null = null;

export function filmNormal() {
  if (cachedFilmNormal) return cachedFilmNormal;

  const size = 128;
  const referenceSize = 256;
  const rand = createRandom("film");
  const waveCount = 10;
  const cosX = new Float32Array(waveCount * size);
  const sinX = new Float32Array(waveCount * size);
  const cosY = new Float32Array(waveCount * size);
  const sinY = new Float32Array(waveCount * size);
  const kDx = new Float32Array(waveCount);
  const kDy = new Float32Array(waveCount);
  const twoPi = Math.PI * 2;

  for (let w = 0; w < waveCount; w++) {
    const fx = 1 + Math.floor(rand() * 2);
    const fy = 1 + Math.floor(rand() * 3);
    const phase = rand() * twoPi;
    const amp = 0.4 + rand();
    kDx[w] = 2 * amp * Math.sin((twoPi * fx) / referenceSize);
    kDy[w] = 2 * amp * Math.sin((twoPi * fy) / referenceSize);
    const base = w * size;
    for (let i = 0; i < size; i++) {
      const ax = (twoPi * fx * i) / size;
      const ay = (twoPi * fy * i) / size + phase;
      cosX[base + i] = Math.cos(ax);
      sinX[base + i] = Math.sin(ax);
      cosY[base + i] = Math.cos(ay);
      sinY[base + i] = Math.sin(ay);
    }
  }

  const data = new Uint8Array(size * size * 4);
  let idx = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let dx = 0;
      let dy = 0;
      for (let w = 0; w < waveCount; w++) {
        const base = w * size;
        const cosSum =
          cosX[base + x] * cosY[base + y] - sinX[base + x] * sinY[base + y];
        dx += kDx[w] * cosSum;
        dy += kDy[w] * cosSum;
      }
      const invLen = 127 / Math.sqrt(dx * dx + dy * dy + 1);
      data[idx++] = -dx * invLen + 128;
      data[idx++] = dy * invLen + 128;
      data[idx++] = invLen + 128;
      data[idx++] = 255;
    }
  }

  cachedFilmNormal = new DataTexture(
    data,
    size,
    size,
    RGBAFormat,
    UnsignedByteType
  );
  cachedFilmNormal.wrapS = RepeatWrapping;
  cachedFilmNormal.wrapT = RepeatWrapping;
  cachedFilmNormal.magFilter = LinearFilter;
  cachedFilmNormal.minFilter = LinearFilter;
  cachedFilmNormal.generateMipmaps = false;
  cachedFilmNormal.needsUpdate = true;
  return cachedFilmNormal;
}

export function contactShadowTexture() {
  if (cachedShadowTexture) return cachedShadowTexture;

  const size = 128;
  const center = size / 2;
  const [canvas, ctx] = createSurface(size, size);
  const gradient = ctx.createRadialGradient(
    center,
    center,
    0,
    center,
    center,
    center
  );
  gradient.addColorStop(0, "rgba(0, 0, 0, 0.62)");
  gradient.addColorStop(0.28, "rgba(0, 0, 0, 0.36)");
  gradient.addColorStop(0.6, "rgba(0, 0, 0, 0.11)");
  gradient.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);

  cachedShadowTexture = new CanvasTexture(canvas);
  cachedShadowTexture.generateMipmaps = false;
  cachedShadowTexture.minFilter = LinearFilter;
  cachedShadowTexture.magFilter = LinearFilter;
  return cachedShadowTexture;
}

export function radialDirections() {
  if (cachedRadial) return cachedRadial;

  const size = 256;
  const center = size / 2;
  const data = new Uint8Array(size * size * 4);
  let idx = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x + 0.5 - center;
      const dy = y + 0.5 - center;
      const len = Math.hypot(dx, dy) || 1;
      data[idx++] = (dx / len) * 127.5 + 127.5;
      data[idx++] = (dy / len) * 127.5 + 127.5;
      data[idx++] = 255;
      data[idx++] = 255;
    }
  }

  cachedRadial = new DataTexture(
    data,
    size,
    size,
    RGBAFormat,
    UnsignedByteType
  );
  cachedRadial.magFilter = LinearFilter;
  cachedRadial.minFilter = LinearFilter;
  cachedRadial.generateMipmaps = false;
  cachedRadial.needsUpdate = true;
  return cachedRadial;
}

export function hubPrintTexture() {
  if (cachedHubPrint) return cachedHubPrint;

  const size = 512;
  const center = size / 2;
  const scale = (r: number) => (r * center) / DISC_HUB_RADIUS;
  const [canvas, ctx] = createSurface(size, size);

  ctx.strokeStyle = "rgba(255, 255, 255, 0.2)";
  ctx.lineWidth = 1;
  for (let r = 0.098; r < 0.128; r += 0.0018) {
    ctx.beginPath();
    ctx.arc(center, center, scale(r), 0, Math.PI * 2);
    ctx.stroke();
  }

  const text = "PLYD MOULD 07  ◦  A2  ◦  ".repeat(3);
  const radius = scale(0.142);
  ctx.font = `400 ${scale(0.0062)}px ${MONO}`;
  ctx.letterSpacing = `${scale(0.0012)}px`;
  ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const chars = [...text];
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const total = widths.reduce((sum, w) => sum + w, 0);
  const step = (Math.PI * 2) / total;
  let angle = -Math.PI / 2;
  for (let i = 0; i < chars.length; i++) {
    const half = (widths[i] * step) / 2;
    angle += half;
    ctx.save();
    ctx.translate(
      center + radius * Math.cos(angle),
      center + radius * Math.sin(angle)
    );
    ctx.rotate(angle + Math.PI / 2);
    ctx.fillText(chars[i], 0, 0);
    ctx.restore();
    angle += half;
  }

  cachedHubPrint = canvasToTexture(canvas);
  return cachedHubPrint;
}
