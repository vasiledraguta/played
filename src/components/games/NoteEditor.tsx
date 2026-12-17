import {
  use,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import { MAX_NOTE, NOTES_ROUTE, wrapNote } from "@/lib/notes";
import { loadBack, loadedBack, setNote, subscribeBack } from "./backDetails";
import { HAND, loadHand } from "./fonts";
import {
  NOTE_COLS,
  NOTE_FONT_SIZE,
  NOTE_MARGIN,
  NOTE_PX,
  NOTE_ROWS,
  NOTE_RULE,
  NOTE_TEXT_LEFT,
  NOTE_TEXT_WIDTH,
} from "./notePage";

type Status =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "full" }
  | { kind: "error"; message: string };

type Draft = { source: string; caret: number };

const SCALE = 0.34;
const px = (value: number) => `${value * SCALE}px`;
const RULE_COLOR = "rgba(96, 140, 196, 0.42)";

const pageStyle: CSSProperties = {
  width: px(NOTE_PX.width),
  background: "#fbf8ef",
  paddingTop: px(NOTE_RULE / 2),
  paddingBottom: px(NOTE_RULE / 2),
};

const marginStyle: CSSProperties = {
  left: px(NOTE_MARGIN),
  width: 1.5,
  background: "rgba(214, 84, 84, 0.5)",
};

const fieldStyle: CSSProperties = {
  display: "block",
  width: "100%",
  height: px(NOTE_ROWS * NOTE_RULE),
  paddingLeft: px(NOTE_TEXT_LEFT),
  paddingRight: px(NOTE_PX.width - NOTE_TEXT_LEFT - NOTE_TEXT_WIDTH),
  fontFamily: HAND,
  fontSize: px(NOTE_FONT_SIZE),
  fontWeight: 500,
  lineHeight: px(NOTE_RULE),
  letterSpacing: 0,
  fontFeatureSettings: "normal",
  whiteSpace: "pre",
  color: "rgba(24, 22, 20, 0.88)",
  background: `linear-gradient(${RULE_COLOR}, ${RULE_COLOR}) top / 100% 1px no-repeat, repeating-linear-gradient(to bottom, transparent 0, transparent calc(${px(NOTE_RULE)} - 1px), ${RULE_COLOR} calc(${px(NOTE_RULE)} - 1px), ${RULE_COLOR} ${px(NOTE_RULE)})`,
  overflow: "hidden",
  resize: "none",
  outline: "none",
  border: 0,
};

function commonPrefix(a: string, b: string) {
  const limit = Math.min(a.length, b.length);
  let i = 0;
  while (i < limit && a[i] === b[i]) i++;
  return i;
}

function commonSuffix(a: string, b: string, prefix: number) {
  const limit = Math.min(a.length, b.length) - prefix;
  let i = 0;
  while (i < limit && a[a.length - 1 - i] === b[b.length - 1 - i]) i++;
  return i;
}

export default function NoteEditor({ id }: { id: string }) {
  use(loadHand());
  const [note, setCurrentNote] = useState(() => loadedBack(id)?.note ?? "");
  useEffect(() => {
    let live = true;
    const sync = () => {
      if (live) setCurrentNote(loadedBack(id)?.note ?? "");
    };
    sync();
    const unsub = subscribeBack(sync);
    void loadBack(id).then((next) => {
      if (live) setCurrentNote(next.note ?? "");
    });
    return () => {
      live = false;
      unsub();
    };
  }, [id]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [cursor, setCursor] = useState(0);
  const field = useRef<HTMLTextAreaElement>(null);
  const layout = useMemo(() => wrapNote(draft?.source ?? ""), [draft?.source]);

  useEffect(() => {
    setDraft(null);
    setStatus({ kind: "idle" });
  }, [id]);

  useLayoutEffect(() => {
    if (!draft || !field.current) return;
    if (document.activeElement !== field.current) field.current.focus();
    field.current.setSelectionRange(draft.caret, draft.caret);
    setCursor(draft.caret);
  }, [draft]);

  const open = () => {
    const source = note;
    setDraft({ source, caret: wrapNote(source).text.length });
  };

  const close = () => {
    setDraft(null);
    setStatus({ kind: "idle" });
  };

  const edit = (e: ChangeEvent<HTMLTextAreaElement>) => {
    if (!draft) return;
    const node = e.target;
    const next = node.value.replace(/\r\n?/g, "\n");
    const old = layout.text;
    const caret = node.selectionStart;
    const suffix = Math.min(
      commonSuffix(old, next, 0),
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
      const forward =
        (e.nativeEvent as InputEvent).inputType === "deleteContentForward";
      if (forward) end = Math.min(draft.source.length, end + 1);
      else start = Math.max(0, start - 1);
    }
    const source =
      draft.source.slice(0, start) + inserted + draft.source.slice(end);
    const rows = source ? wrapNote(source).lines.length : 0;
    const before = draft.source ? layout.lines.length : 0;
    if (source.length > MAX_NOTE || (rows > NOTE_ROWS && rows > before)) {
      node.value = old;
      node.setSelectionRange(prefix, prefix);
      setStatus({ kind: "full" });
      return;
    }
    setStatus({ kind: "idle" });
    setDraft({
      source,
      caret: wrapNote(source).displayAt[start + inserted.length],
    });
  };

  const save = async (next: string | null) => {
    setStatus({ kind: "saving" });
    try {
      const res = await fetch(NOTES_ROUTE, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ id, note: next }),
      });
      const body = (await res.json()) as {
        note?: string | null;
        error?: string;
      };
      if (!res.ok) throw new Error(body.error ?? `failed with ${res.status}`);
      setNote(id, body.note ?? undefined);
      close();
    } catch (error) {
      setStatus({ kind: "error", message: (error as Error).message });
    }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
    } else if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && draft) {
      e.preventDefault();
      void save(draft.source);
    }
  };

  const saving = status.kind === "saving";
  const rows = draft?.source ? layout.lines.length : 0;
  const caretRow = layout.text.slice(0, cursor).split("\n").length - 1;
  const rowLength = layout.lines[caretRow]?.length ?? 0;

  return (
    <div className="absolute inset-x-0 bottom-6 z-10 flex justify-center px-4">
      {draft === null ? (
        <button
          type="button"
          className="link-item tap text-muted"
          onClick={open}
        >
          {note ? "edit note" : "add note"}
        </button>
      ) : (
        <form
          className="flex flex-col gap-2 rounded-md border border-muted/25 bg-background p-3 shadow-lg"
          onSubmit={(e) => {
            e.preventDefault();
            void save(draft.source);
          }}
          onKeyDown={onKeyDown}
        >
          <div className="relative rounded-sm shadow-sm" style={pageStyle}>
            <div className="absolute inset-y-0" style={marginStyle} />
            <textarea
              ref={field}
              value={layout.text}
              onChange={edit}
              onSelect={(e) => setCursor(e.currentTarget.selectionStart)}
              rows={NOTE_ROWS}
              wrap="off"
              spellCheck={false}
              aria-label={`note, ${NOTE_ROWS} rows of ${NOTE_COLS} characters`}
              aria-describedby="note-rows"
              placeholder="a few lines about this game"
              className="relative placeholder:text-black/30"
              style={fieldStyle}
            />
          </div>
          <div className="flex items-center gap-4 text-muted">
            <button type="submit" className="link-item tap" disabled={saving}>
              save
            </button>
            {note && (
              <button
                type="button"
                className="link-item tap"
                disabled={saving}
                onClick={() => void save(null)}
              >
                remove
              </button>
            )}
            <button type="button" className="link-item tap" onClick={close}>
              cancel
            </button>
            <span
              id="note-rows"
              className="ml-auto text-xs tabular-nums"
              role="status"
            >
              {status.kind === "error"
                ? status.message
                : saving
                  ? "saving…"
                  : status.kind === "full"
                    ? "the page is full"
                    : `${rowLength} / ${NOTE_COLS} characters · ${rows} / ${NOTE_ROWS} rows`}
            </span>
          </div>
        </form>
      )}
    </div>
  );
}
