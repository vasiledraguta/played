import type { ShelfGame } from "@/lib/games";
import type { Dock } from "./GameCase";

export interface ViewerHooks {
  onShown?: () => void;
  onClosing?: () => void;
  onClosed?: () => void;
  onStep?: (direction: 1 | -1) => void;
}

export interface ViewerState {
  game: ShelfGame;
  dock: Dock;
  session: number;
  active: boolean;
  closing: boolean;
}

let state: ViewerState | null = null;
let warm = false;
let hooks: ViewerHooks = {};
const listeners = new Set<() => void>();

function set(next: ViewerState) {
  state = next;
  listeners.forEach((notify) => notify());
}

export function showGame(game: ShelfGame, dock: Dock, next: ViewerHooks = {}) {
  hooks = next;
  set({
    game,
    dock,
    session: (state?.session ?? 0) + 1,
    active: true,
    closing: false,
  });
}

export function requestClose() {
  if (!state?.active || state.closing) return;
  hooks.onClosing?.();
  set({ ...state, closing: true });
}

export function step(direction: 1 | -1) {
  if (!state?.active || state.closing) return;
  hooks.onStep?.(direction);
}

export function shown() {
  hooks.onShown?.();
}

export function finish() {
  if (!state?.active) return;
  set({ ...state, active: false, closing: false });
  hooks.onClosed?.();
}

export function warmViewer() {
  if (warm) return;
  warm = true;
  listeners.forEach((notify) => notify());
}

export function isWarm() {
  return warm;
}

export function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => listeners.delete(notify);
}

export function getState() {
  return state;
}
