import { hsv, type RGB } from "./hsv";

const CLOTH = {
  oxblood: "rgb(115 72 70)",
  rust: "rgb(140 96 76)",
  ochre: "rgb(187 161 114)",
  olive: "rgb(111 114 80)",
  forest: "rgb(79 103 87)",
  teal: "rgb(76 105 109)",
  navy: "rgb(70 87 108)",
  indigo: "rgb(77 77 101)",
  plum: "rgb(100 73 90)",
  charcoal: "rgb(58 56 53)",
  bone: "rgb(218 212 199)",
} as const;

const HUE_BANDS: [number, keyof typeof CLOTH][] = [
  [15, "oxblood"],
  [40, "rust"],
  [65, "ochre"],
  [90, "olive"],
  [165, "forest"],
  [205, "teal"],
  [235, "navy"],
  [275, "indigo"],
  [340, "plum"],
  [360, "oxblood"],
];

export function clothTone(rgb: RGB, luma: number) {
  const { h, s } = hsv(rgb);
  const name =
    s < 0.18
      ? luma > 0.55
        ? "bone"
        : "charcoal"
      : (HUE_BANDS.find(([end]) => h * 60 < end)?.[1] ?? "oxblood");
  return CLOTH[name];
}
