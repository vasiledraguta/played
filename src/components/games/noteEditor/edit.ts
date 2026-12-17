import { MAX_NOTE, NOTE_ROWS, type NoteLayout, wrapNote } from "@/lib/notes";

function commonPrefix(a: string, b: string) {
  const limit = Math.min(a.length, b.length);
  let i = 0;
  while (i < limit && a[i] === b[i]) i++;
  return i;
}

function commonSuffix(a: string, b: string) {
  const limit = Math.min(a.length, b.length);
  let i = 0;
  while (i < limit && a[a.length - 1 - i] === b[b.length - 1 - i]) i++;
  return i;
}

type NoteEditResult =
  | { kind: "full"; prefix: number }
  | { kind: "ok"; source: string; caret: number };

export function applyNoteEdit(
  source: string,
  layout: NoteLayout,
  nextValue: string,
  caret: number,
  inputType: string
): NoteEditResult {
  const next = nextValue.replace(/\r\n?/g, "\n");
  const old = layout.text;
  const suffix = Math.min(
    commonSuffix(old, next),
    next.length - caret,
    old.length
  );
  const prefix = Math.min(
    commonPrefix(old, next),
    caret,
    old.length - suffix,
    next.length - suffix
  );
  const inserted = next.slice(prefix, next.length - suffix);
  let start = layout.sourceAt[prefix];
  let end = layout.sourceAt[old.length - suffix];
  if (start === end && !inserted && next.length < old.length) {
    if (inputType === "deleteContentForward") {
      end = Math.min(source.length, end + 1);
    } else {
      start = Math.max(0, start - 1);
    }
  }
  const edited = source.slice(0, start) + inserted + source.slice(end);
  const nextLayout = wrapNote(edited);
  const rows = edited ? nextLayout.lines.length : 0;
  const before = source ? layout.lines.length : 0;
  if (edited.length > MAX_NOTE || (rows > NOTE_ROWS && rows > before)) {
    return { kind: "full", prefix };
  }
  return {
    kind: "ok",
    source: edited,
    caret: nextLayout.displayAt[start + inserted.length],
  };
}
