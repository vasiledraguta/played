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
  const displayAt: number[] = [];
  const sourceAt: number[] = [0];
  let sourceIndex = 0;
  let lineStart = 0;
  let lastSpace = -1;

  for (const char of source) {
    if (char !== "\n" && out.length - lineStart >= NOTE_COLS) {
      if (char === " ") {
        displayAt.push(out.length);
        out.push("\n");
        sourceIndex++;
        sourceAt.push(sourceIndex);
        lineStart = out.length;
        lastSpace = -1;
        continue;
      }
      if (lastSpace >= lineStart) {
        out[lastSpace] = "\n";
        lineStart = lastSpace + 1;
      } else {
        out.push("\n");
        sourceAt.push(sourceIndex);
        lineStart = out.length;
      }
      lastSpace = -1;
    }

    displayAt.push(out.length);
    out.push(char);
    sourceIndex++;
    sourceAt.push(sourceIndex);
    if (char === "\n") {
      lineStart = out.length;
      lastSpace = -1;
    } else if (char === " ") {
      lastSpace = out.length - 1;
    }
  }
  displayAt.push(out.length);

  const text = out.join("");
  return { text, lines: text.split("\n"), sourceAt, displayAt };
}

export function noteRows(source: string) {
  return source ? wrapNote(source).lines.length : 0;
}
