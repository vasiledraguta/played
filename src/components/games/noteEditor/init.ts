import { NOTE_COLS, NOTE_ROWS, NOTES_ROUTE, wrapNote } from "@/lib/notes";
import {
  loadBack,
  setNote,
  subscribeBack,
} from "@/components/games/backDetails";
import { loadHand } from "@/components/games/fonts";
import { VIEWER_GAME_EVENT } from "@/components/games/events";
import { applyNoteEdit } from "./edit";

type Status =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "full" }
  | { kind: "error"; message: string };

function initNoteEditor() {
  const root = document.querySelector<HTMLElement>("[data-note-editor]");
  const dialog = root?.closest("dialog");
  if (!root || !dialog) return;

  const openButton = root.querySelector<HTMLButtonElement>("[data-note-open]")!;
  const form = root.querySelector<HTMLFormElement>("[data-note-form]")!;
  const field = root.querySelector<HTMLTextAreaElement>("[data-note-field]")!;
  const saveButton = root.querySelector<HTMLButtonElement>("[data-note-save]")!;
  const removeButton =
    root.querySelector<HTMLButtonElement>("[data-note-remove]")!;
  const cancelButton =
    root.querySelector<HTMLButtonElement>("[data-note-cancel]")!;
  const statusLine = root.querySelector<HTMLElement>("[data-note-status]")!;

  let id: string | null = null;
  let note = "";
  let source: string | null = null;
  let layout = wrapNote("");
  let status: Status = { kind: "idle" };

  const renderStatus = () => {
    const rows = source ? layout.lines.length : 0;
    const caret = field.selectionStart;
    const caretRow = layout.text.slice(0, caret).split("\n").length - 1;
    const rowLength = layout.lines[caretRow]?.length ?? 0;
    statusLine.textContent =
      status.kind === "error"
        ? status.message
        : status.kind === "saving"
          ? "saving…"
          : status.kind === "full"
            ? "the page is full"
            : `${rowLength} / ${NOTE_COLS} characters · ${rows} / ${NOTE_ROWS} rows`;
  };

  const render = () => {
    const editing = source !== null;
    openButton.hidden = editing;
    openButton.textContent = note ? "edit note" : "add note";
    form.hidden = !editing;
    removeButton.hidden = !note;
    const saving = status.kind === "saving";
    saveButton.disabled = saving;
    removeButton.disabled = saving;
    if (editing) renderStatus();
  };

  const setDraft = (next: string, caret: number) => {
    source = next;
    layout = wrapNote(next);
    render();
    field.value = layout.text;
    if (document.activeElement !== field) field.focus();
    field.setSelectionRange(caret, caret);
    renderStatus();
  };

  const close = () => {
    source = null;
    status = { kind: "idle" };
    render();
  };

  const show = (next: string | null) => {
    if (next === id) return;
    id = next;
    note = "";
    close();
    if (!next) {
      root.hidden = true;
      return;
    }
    void Promise.all([loadHand(), loadBack(next)]).then(([, details]) => {
      if (id !== next) return;
      note = details.note ?? "";
      render();
      root.hidden = false;
    });
  };

  const save = async (next: string | null) => {
    if (!id) return;
    const target = id;
    status = { kind: "saving" };
    render();
    try {
      const res = await fetch(NOTES_ROUTE, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id: target, note: next }),
      });
      const body = (await res.json()) as {
        note?: string | null;
        error?: string;
      };
      if (!res.ok) throw new Error(body.error ?? `failed with ${res.status}`);
      setNote(target, body.note ?? undefined);
      if (id === target) close();
    } catch (error) {
      if (id !== target) return;
      status = { kind: "error", message: (error as Error).message };
      render();
    }
  };

  field.addEventListener("input", (event) => {
    if (source === null) return;
    const result = applyNoteEdit(
      source,
      layout,
      field.value,
      field.selectionStart,
      (event as InputEvent).inputType
    );
    if (result.kind === "full") {
      field.value = layout.text;
      field.setSelectionRange(result.prefix, result.prefix);
      status = { kind: "full" };
      render();
      return;
    }
    status = { kind: "idle" };
    setDraft(result.source, result.caret);
  });

  field.addEventListener("select", renderStatus);
  field.addEventListener("keyup", renderStatus);
  field.addEventListener("pointerup", renderStatus);

  form.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (
      event.key === "Enter" &&
      (event.metaKey || event.ctrlKey) &&
      source !== null
    ) {
      event.preventDefault();
      void save(source);
    }
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (source !== null) void save(source);
  });

  openButton.addEventListener("click", () => {
    setDraft(note, wrapNote(note).text.length);
  });
  removeButton.addEventListener("click", () => void save(null));
  cancelButton.addEventListener("click", close);

  subscribeBack((changedId, nextNote) => {
    if (changedId !== id) return;
    const next = nextNote ?? "";
    if (next === note) return;
    note = next;
    render();
  });
  dialog.addEventListener(VIEWER_GAME_EVENT, (event) => {
    show((event as CustomEvent<string | null>).detail);
  });
}

initNoteEditor();
