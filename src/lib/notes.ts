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
  const out: string[] = [];
  const fromSource: boolean[] = [];
  const displayAt: number[] = [];
  let lineStart = 0;
  let lastSpace = -1;

  for (const char of source) {
    if (char !== "\n" && out.length - lineStart >= NOTE_COLS) {
      if (char === " ") {
        displayAt.push(out.length);
        out.push("\n");
        fromSource.push(true);
        lineStart = out.length;
        lastSpace = -1;
        continue;
      }
      if (lastSpace >= lineStart) {
        out[lastSpace] = "\n";
        lineStart = lastSpace + 1;
      } else {
        out.push("\n");
        fromSource.push(false);
        lineStart = out.length;
      }
      lastSpace = -1;
    }
    displayAt.push(out.length);
    out.push(char);
    fromSource.push(true);
    if (char === "\n") {
      lineStart = out.length;
      lastSpace = -1;
    } else if (char === " ") {
      lastSpace = out.length - 1;
    }
  }
  displayAt.push(out.length);

  const sourceAt = [0];
  for (const counted of fromSource) {
    sourceAt.push(sourceAt[sourceAt.length - 1] + (counted ? 1 : 0));
  }
  const text = out.join("");
  return { text, lines: text.split("\n"), sourceAt, displayAt };
}

export function noteRows(source: string) {
  return source ? wrapNote(source).lines.length : 0;
}
