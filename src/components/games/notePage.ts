import { HAND } from "./fonts";

export { NOTE_COLS, NOTE_ROWS } from "@/lib/notes";

export const NOTE_PAGE = { width: 1, height: 1.3 };

export const NOTE_PX = {
  width: 1024,
  height: Math.round(1024 * (NOTE_PAGE.height / NOTE_PAGE.width)),
};
export const NOTE_RULE = 90;
export const NOTE_TOP = 176;
export const NOTE_MARGIN = 128;
export const NOTE_FONT_SIZE = 70;
export const NOTE_BASELINE = 12;
export const NOTE_TEXT_LEFT = NOTE_MARGIN + 26;
export const NOTE_TEXT_WIDTH = NOTE_PX.width - NOTE_TEXT_LEFT - 56;

export function noteFont(size = NOTE_FONT_SIZE) {
  return `500 ${size}px ${HAND}`;
}
