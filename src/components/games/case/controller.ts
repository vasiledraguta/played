import type { ShelfGame } from "@/lib/games";
import { loadBack, subscribeBack } from "../backDetails";
import { VIEWER_GAME_EVENT } from "../events";
import { loadFonts, loadHand } from "../fonts";
import { loadImage } from "../images";
import { createViewerInput } from "./input";
import type { Dock, Stage } from "./poses";
import { createCaseScene } from "./scene";
import { squareUp } from "./spring";

export interface ViewerHooks {
  onShown?: () => void;
  onClosing?: () => void;
  onClosed?: () => void;
  onStep?: (direction: 1 | -1) => void;
}

const HOLD_MS = 60;
const PULL_MS = 150;
const RETURN_MS = 220;
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function createBox() {
  const box = document.createElement("div");
  box.setAttribute("role", "button");
  box.tabIndex = -1;
  box.setAttribute("aria-pressed", "false");
  box.className =
    "absolute inset-0 cursor-grab touch-none select-none outline-none active:cursor-grabbing";
  return box;
}

function createLiveNote() {
  const liveNote = document.createElement("p");
  liveNote.className = "sr-only";
  liveNote.setAttribute("aria-live", "polite");
  return liveNote;
}

export function createViewer(container: HTMLElement) {
  const box = createBox();
  const liveNote = createLiveNote();
  const scene = createCaseScene(box);
  void scene.warmUp();
  box.appendChild(liveNote);
  container.appendChild(box);

  let active = false;
  let ready = false;
  let closing = false;
  let open = false;
  let stage: Stage = "dock";
  let session = 0;
  let currentGame: ShelfGame | null = null;
  let currentImg: HTMLImageElement | null = null;
  let currentNote: string | undefined;
  let hooks: ViewerHooks = {};
  const timers: number[] = [];

  const isBusy = () => stage !== "present" || closing;

  const clearTimers = () => {
    for (const timer of timers) clearTimeout(timer);
    timers.length = 0;
  };

  const goTo = (next: Stage) => {
    stage = next;
    scene.setStage(next);
  };

  const schedule = (steps: [number, Stage][]) => {
    clearTimers();
    let at = 0;
    for (const [ms, next] of steps) {
      at += ms;
      timers.push(window.setTimeout(() => goTo(next), at));
    }
  };

  const updateAria = () => {
    if (!currentGame) {
      box.removeAttribute("aria-label");
      liveNote.textContent = "";
      return;
    }
    box.setAttribute("aria-pressed", String(open));
    box.setAttribute(
      "aria-label",
      `${currentGame.title} case${currentNote ? ", with a note inside" : ""}. drag or use a and d to spin, left and right arrows for the previous or next game, enter to open, escape to put it back`
    );
    liveNote.textContent =
      currentNote && open ? `note inside: ${currentNote}` : "";
  };

  const announce = (id: string | null) => {
    if (!import.meta.env.DEV) return;
    container.dispatchEvent(
      new CustomEvent<string | null>(VIEWER_GAME_EVENT, {
        detail: id,
        bubbles: true,
      })
    );
  };

  const applyNote = (id: string, note: string | undefined) => {
    currentNote = note;
    updateAria();
    if (!note) {
      scene.setNote(id, undefined);
      return;
    }
    const token = session;
    void loadHand().then(() => {
      if (session === token && active) scene.setNote(id, note);
    });
  };

  const setOpen = (next: boolean) => {
    open = next;
    scene.setOpen(next);
    updateAria();
  };

  const turn = (radians: number) => {
    if (!isBusy()) scene.setSpin(scene.getSpin() + radians);
  };

  const toggle = () => {
    if (isBusy()) return;
    scene.setSpin(squareUp(scene.getSpin()));
    setOpen(!open);
  };

  const finish = () => {
    if (!active) return;
    clearTimers();
    input.stopSpin();
    active = false;
    closing = false;
    ready = false;
    currentGame = null;
    currentImg = null;
    currentNote = undefined;
    scene.hideCase();
    updateAria();
    announce(null);
    hooks.onClosed?.();
  };

  const requestClose = () => {
    if (!active || closing) return;
    closing = true;
    clearTimers();
    input.stopSpin();
    hooks.onClosing?.();
    announce(null);

    if (!ready) {
      finish();
      return;
    }

    scene.setSpin(squareUp(scene.getSpin()));
    setOpen(false);
    goTo("pull");
    schedule([[RETURN_MS, "dock"]]);
  };

  const input = createViewerInput(box, {
    isBusy,
    isOpen: () => open,
    hitTest: scene.hitTest,
    onTurn: turn,
    onToggle: toggle,
    onCloseLid: () => setOpen(false),
    onCloseViewer: requestClose,
    onHoverChange: scene.setLifted,
    onStep: (direction) => hooks.onStep?.(direction),
  });

  const motionQuery = window.matchMedia(REDUCED_MOTION_QUERY);
  const onMotionChange = () => scene.setReducedMotion(motionQuery.matches);
  onMotionChange();
  motionQuery.addEventListener("change", onMotionChange);

  new ResizeObserver((entries) => {
    const rect = entries[0]?.contentRect;
    if (rect && rect.width > 0 && rect.height > 0) {
      scene.resize(rect.width, rect.height);
    }
  }).observe(box);

  if (import.meta.env.DEV) {
    subscribeBack((id, note) => {
      if (!active || currentGame?.id !== id) return;
      if (note !== currentNote) applyNote(id, note);
    });
  }

  const show = (game: ShelfGame, dock: Dock, nextHooks: ViewerHooks = {}) => {
    clearTimers();
    input.stopSpin();
    const token = ++session;

    active = true;
    ready = false;
    closing = false;
    open = false;
    stage = "dock";
    currentGame = game;
    currentImg = null;
    currentNote = undefined;
    hooks = nextHooks;
    updateAria();
    announce(game.id);

    scene.resize(
      box.clientWidth || window.innerWidth,
      box.clientHeight || window.innerHeight
    );

    const backPromise = loadBack(game.id);

    void Promise.all([
      loadImage(game.cover),
      loadImage(game.sprite),
      game.hasLogo ? loadImage(game.logos) : null,
      loadFonts(),
    ]).then(
      ([img, sprite, logos]) => {
        if (session !== token || !active) return;
        currentImg = img;

        scene.showCase(
          game,
          img,
          logos ? [sprite, logos] : [sprite],
          dock,
          () => {
            if (session === token && closing) finish();
          }
        );

        ready = true;
        hooks.onShown?.();
        box.focus();
        schedule([
          [HOLD_MS, "pull"],
          [PULL_MS, "present"],
        ]);

        void backPromise.then(async (details) => {
          if (session !== token || !active || !currentImg) return;
          if (details.note) applyNote(game.id, details.note);
          const shots = (
            await Promise.all(
              (details.shots ?? []).map((src) =>
                loadImage(src).catch(() => null)
              )
            )
          ).filter((shot): shot is HTMLImageElement => shot !== null);
          if (session !== token || !active || !currentImg) return;
          scene.setBack(currentImg, game, details, shots);
        });
      },
      () => {
        if (session === token && active) finish();
      }
    );
  };

  return { show, requestClose };
}

export type Viewer = ReturnType<typeof createViewer>;
