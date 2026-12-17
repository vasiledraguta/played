import { wrapNote } from "@/lib/notes";
import {
  NOTE_BASELINE,
  NOTE_FONT,
  NOTE_MARGIN,
  NOTE_PX,
  NOTE_ROWS,
  NOTE_RULE,
  NOTE_TEXT_LEFT,
  NOTE_TEXT_WIDTH,
  NOTE_TOP,
} from "../../notePage";
import { canvasToTexture, createRandom, createSurface } from "./canvas";

const GRAIN_BUCKETS = [
  "rgba(120, 100, 70, 0.025)",
  "rgba(120, 100, 70, 0.035)",
  "rgba(120, 100, 70, 0.045)",
  "rgba(120, 100, 70, 0.055)",
] as const;

const RENDER_SCALE = 0.75;

export function noteTexture(text: string, seed: string) {
  const { width, height } = NOTE_PX;
  const [canvas, ctx] = createSurface(
    Math.round(width * RENDER_SCALE),
    Math.round(height * RENDER_SCALE)
  );
  ctx.scale(RENDER_SCALE, RENDER_SCALE);
  const rand = createRandom(`note:${seed}`);

  ctx.beginPath();
  ctx.moveTo(0, height);
  ctx.lineTo(0, 22);
  for (let x = 0; x <= width; x += 14 + rand() * 18) {
    ctx.lineTo(x, 12 + rand() * 22);
  }
  ctx.lineTo(width, 24);
  ctx.lineTo(width, height);
  ctx.closePath();
  ctx.fillStyle = "#fbf8ef";
  ctx.fill();
  ctx.save();
  ctx.clip();

  for (let b = 0; b < GRAIN_BUCKETS.length; b++) {
    ctx.fillStyle = GRAIN_BUCKETS[b];
    for (let i = 0; i < 650; i++) {
      ctx.fillRect(
        rand() * width,
        rand() * height,
        1 + rand() * 2,
        1 + rand() * 2
      );
    }
  }

  const fade = ctx.createRadialGradient(
    width / 2,
    height / 2,
    width * 0.35,
    width / 2,
    height / 2,
    width * 0.95
  );
  fade.addColorStop(0, "rgba(140, 115, 70, 0)");
  fade.addColorStop(1, "rgba(140, 115, 70, 0.14)");
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = "rgba(96, 140, 196, 0.42)";
  for (let y = NOTE_TOP; y < height - 30; y += NOTE_RULE) {
    ctx.fillRect(0, y, width, 2);
  }
  ctx.fillStyle = "rgba(214, 84, 84, 0.5)";
  ctx.fillRect(NOTE_MARGIN, 40, 3, height);
  ctx.restore();

  ctx.font = NOTE_FONT;
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "rgba(24, 22, 20, 0.88)";
  const { lines } = wrapNote(text);
  if (lines.length > NOTE_ROWS) {
    lines.length = NOTE_ROWS;
    lines[NOTE_ROWS - 1] = `${lines[NOTE_ROWS - 1].trimEnd()}…`;
  }
  lines.forEach((line, i) => {
    ctx.save();
    ctx.translate(
      NOTE_TEXT_LEFT + rand() * 6,
      NOTE_TOP + (i + 1) * NOTE_RULE - NOTE_BASELINE + (rand() - 0.5) * 5
    );
    ctx.rotate((rand() - 0.5) * 0.012);
    ctx.fillText(line, 0, 0, NOTE_TEXT_WIDTH);
    ctx.restore();
  });

  return canvasToTexture(canvas);
}

export function tapeTexture(seed: string) {
  const width = 320;
  const height = 96;
  const [canvas, ctx] = createSurface(
    Math.round(width * RENDER_SCALE),
    Math.round(height * RENDER_SCALE)
  );
  ctx.scale(RENDER_SCALE, RENDER_SCALE);
  const rand = createRandom(`tape:${seed}`);

  const tornEdge = (x: number, direction: number) => {
    const points: [number, number][] = [];
    for (let y = 0; y <= height; y += 6 + rand() * 6) {
      points.push([x + direction * rand() * 10, Math.min(y, height)]);
    }
    return points;
  };

  ctx.beginPath();
  for (const [x, y] of tornEdge(4, 1)) ctx.lineTo(x, y);
  for (const [x, y] of tornEdge(width - 4, -1).reverse()) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fillStyle = "rgba(238, 230, 196, 0.62)";
  ctx.fill();
  ctx.save();
  ctx.clip();
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = `rgba(255, 255, 255, ${0.04 + rand() * 0.08})`;
    ctx.fillRect(0, rand() * height, width, 1 + rand() * 3);
  }
  ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
  ctx.fillRect(0, 0, width, 3);
  ctx.fillStyle = "rgba(90, 80, 50, 0.12)";
  ctx.fillRect(0, height - 3, width, 3);
  ctx.restore();

  return canvasToTexture(canvas);
}
