export const NOTES_ROUTE = "/__notes";
export const NOTE_ROWS = 12;
export const NOTE_COLS = 30;
export const MAX_NOTE = NOTE_ROWS * (NOTE_COLS + 1);

export interface NoteLayout {
  text: string;
  lines: string[];
  sourceAt: number[];
  displayAt: number[];
}

export function wrapNote(source: string): NoteLayout {
  const len = source.length;
  if (len === 0) {
    return { text: "", lines: [""], sourceAt: [0], displayAt: [0] };
  }

  // Fast path: index by UTF-16 code units, stepping 2 for surrogate pairs
  const codes: number[] = [];
  const displayAt: number[] = [];
  const sourceAt: number[] = [0];
  let srcCount = 0;
  let lineStart = 0;
  let lastSpace = -1;
  let outLen = 0;

  for (let i = 0; i < len; i++) {
    let code = source.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < len) {
      const next = source.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        code = ((code - 0xd800) << 10) + (next - 0xdc00) + 0x10000;
        i++;
      }
    }

    if (code !== 10 && outLen - lineStart >= NOTE_COLS) {
      if (code === 32) {
        displayAt.push(outLen);
        codes.push(10);
        outLen++;
        srcCount++;
        sourceAt.push(srcCount);
        lineStart = outLen;
        lastSpace = -1;
        continue;
      }
      if (lastSpace >= lineStart) {
        codes[lastSpace] = 10;
        lineStart = lastSpace + 1;
      } else {
        codes.push(10);
        outLen++;
        sourceAt.push(srcCount);
        lineStart = outLen;
      }
      lastSpace = -1;
    }

    displayAt.push(outLen);
    codes.push(code);
    outLen++;
    srcCount++;
    sourceAt.push(srcCount);
    if (code === 10) {
      lineStart = outLen;
      lastSpace = -1;
    } else if (code === 32) {
      lastSpace = outLen - 1;
    }
  }
  displayAt.push(outLen);

  const text = String.fromCodePoint(...codes);
  return { text, lines: text.split("\n"), sourceAt, displayAt };
}

export function noteRows(source: string) {
  return source ? wrapNote(source).lines.length : 0;
}
