export type RGB = [number, number, number];

export function hsv([r, g, b]: RGB) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const h = !d
    ? 0
    : max === r
      ? ((g - b) / d + 6) % 6
      : max === g
        ? (b - r) / d + 2
        : (r - g) / d + 4;
  return { h, s: max ? d / max : 0, v: max / 255 };
}

export function vivid(rgb: RGB): RGB {
  const { h } = hsv(rgb);
  const max = Math.max(rgb[0], rgb[1], rgb[2]) / 255;
  const min = Math.min(rgb[0], rgb[1], rgb[2]) / 255;
  const d = max - min;
  let l = (max + min) / 2;
  let s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  if (s > 0.12) s = Math.min(0.85, Math.max(0.5, s * 1.3));
  l = Math.min(0.5, Math.max(0.3, l));

  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs((h % 2) - 1));
  const m = l - c / 2;
  const [r1, g1, b1] =
    h < 1
      ? [c, x, 0]
      : h < 2
        ? [x, c, 0]
        : h < 3
          ? [0, c, x]
          : h < 4
            ? [0, x, c]
            : h < 5
              ? [x, 0, c]
              : [c, 0, x];

  return [
    Math.round((r1 + m) * 255),
    Math.round((g1 + m) * 255),
    Math.round((b1 + m) * 255),
  ];
}
