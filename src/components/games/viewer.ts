import type { ShelfGame } from "@/lib/games";
import { loadBack, loadedBack, subscribeBack } from "./backDetails";
import { CaseScene, squareUp, type Dock, type Stage } from "./caseScene";
import { fontsLoaded, loadFonts, loadHand } from "./fonts";
import { loadedImage, loadImage } from "./images";

export interface ViewerHooks {
  onShown?: () => void;
  onClosing?: () => void;
  onClosed?: () => void;
  onStep?: (direction: 1 | -1) => void;
}

const RAD_PER_PX = 0.012;
const SPIN_PER_SECOND = 2.4;
const SPIN_KEYS = { a: -1, d: 1 } as const;
const FLING_MS = 240;
const HOLD_MS = 60;
const PULL_MS = 150;
const RETURN_MS = 220;
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

type SpinKey = keyof typeof SPIN_KEYS;

function isSpinKey(key: string): key is SpinKey {
  return key === "a" || key === "d";
}

export function preloadCase(cover: string, sprites: string[]) {
  void loadImage(cover).catch(() => null);
  for (const sprite of sprites) void loadImage(sprite).catch(() => null);
  void loadFonts();
}

interface DevNoteHost {
  update(id: string | null): void;
  unmount(): void;
}

async function createDevNoteHost(parent: HTMLElement): Promise<DevNoteHost> {
  const [{ createElement, Suspense }, { createRoot }, { default: NoteEditor }] =
    await Promise.all([
      import("react"),
      import("react-dom/client"),
      import("./NoteEditor"),
    ]);
  const mount = document.createElement("div");
  parent.appendChild(mount);
  const root = createRoot(mount);
  return {
    update(id: string | null) {
      root.render(
        id
          ? createElement(
              Suspense,
              { fallback: null },
              createElement(NoteEditor, { id })
            )
          : null
      );
    },
    unmount() {
      root.unmount();
      mount.remove();
    },
  };
}

class ViewerController {
  private box: HTMLDivElement;
  private liveNote: HTMLParagraphElement;
  private scene: CaseScene;
  private resizeObserver: ResizeObserver;
  private motionQuery: MediaQueryList;
  private unsubBack: () => void;
  private devNotes: Promise<DevNoteHost> | null = null;

  private active = false;
  private ready = false;
  private closing = false;
  private open = false;
  private stage: Stage = "dock";
  private session = 0;
  private currentGame: ShelfGame | null = null;
  private currentImg: HTMLImageElement | null = null;
  private currentNote: string | undefined;
  private hooks: ViewerHooks = {};

  private timers: number[] = [];
  private drag: { start: number; x: number; t: number; v: number } | null =
    null;
  private moved = false;
  private held = new Set<SpinKey>();
  private spinRaf = 0;
  private lastHoverCheck = 0;

  constructor(private container: HTMLElement) {
    this.box = document.createElement("div");
    this.box.setAttribute("role", "button");
    this.box.tabIndex = -1;
    this.box.setAttribute("aria-pressed", "false");
    this.box.className =
      "absolute inset-0 cursor-grab touch-none select-none outline-none active:cursor-grabbing";

    this.liveNote = document.createElement("p");
    this.liveNote.className = "sr-only";
    this.liveNote.setAttribute("aria-live", "polite");

    this.scene = new CaseScene(this.box);
    this.box.appendChild(this.liveNote);
    container.appendChild(this.box);

    this.motionQuery = window.matchMedia(REDUCED_MOTION_QUERY);
    this.scene.setReducedMotion(this.motionQuery.matches);
    this.motionQuery.addEventListener("change", this.onMotionChange);

    this.resizeObserver = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 0 && rect.height > 0) {
        this.scene.resize(rect.width, rect.height);
      }
    });
    this.resizeObserver.observe(this.box);

    this.unsubBack = subscribeBack(() => {
      if (!this.active || !this.currentGame) return;
      const note = loadedBack(this.currentGame.id)?.note;
      if (note !== this.currentNote) {
        this.applyNote(this.currentGame.id, note);
      }
    });

    this.box.addEventListener("pointerdown", this.onPointerDown);
    this.box.addEventListener("pointermove", this.onPointerMove);
    this.box.addEventListener("pointerup", this.onPointerUp);
    this.box.addEventListener("pointerleave", this.onPointerLeave);
    this.box.addEventListener("keydown", this.onKeyDown);
    this.box.addEventListener("keyup", this.onKeyUp);
    this.box.addEventListener("blur", this.stopSpin);
  }

  private get busy() {
    return this.stage !== "present" || this.closing;
  }

  private onMotionChange = () => {
    this.scene.setReducedMotion(this.motionQuery.matches);
  };

  private clearTimers() {
    for (const t of this.timers) clearTimeout(t);
    this.timers.length = 0;
  }

  private schedule(steps: [number, Stage][]) {
    this.clearTimers();
    let at = 0;
    for (const [ms, next] of steps) {
      at += ms;
      this.timers.push(
        window.setTimeout(() => {
          this.stage = next;
          this.scene.setStage(next);
        }, at)
      );
    }
  }

  private updateAria() {
    if (!this.currentGame) {
      this.box.removeAttribute("aria-label");
      this.liveNote.textContent = "";
      return;
    }
    this.box.setAttribute("aria-pressed", String(this.open));
    this.box.setAttribute(
      "aria-label",
      `${this.currentGame.title} case${this.currentNote ? ", with a note inside" : ""}. drag or use a and d to spin, left and right arrows for the previous or next game, enter to open, escape to put it back`
    );
    this.liveNote.textContent =
      this.currentNote && this.open ? `note inside: ${this.currentNote}` : "";
  }

  private updateDevNotes(id: string | null) {
    if (!import.meta.env.DEV) return;
    if (!id && !this.devNotes) return;
    this.devNotes ??= createDevNoteHost(this.container);
    void this.devNotes.then((host) => host.update(id));
  }

  private applyNote(id: string, note: string | undefined) {
    this.currentNote = note;
    this.updateAria();
    if (!note) {
      this.scene.setNote(id, undefined);
      return;
    }
    const token = this.session;
    void loadHand().then(() => {
      if (this.session !== token || !this.active) return;
      this.scene.setNote(id, note);
    });
  }

  show(game: ShelfGame, dock: Dock, hooks: ViewerHooks = {}) {
    this.clearTimers();
    this.stopSpin();
    const token = ++this.session;

    this.active = true;
    this.ready = false;
    this.closing = false;
    this.open = false;
    this.stage = "dock";
    this.currentGame = game;
    this.currentImg = null;
    this.currentNote = loadedBack(game.id)?.note;
    this.hooks = hooks;
    this.updateAria();
    this.updateDevNotes(game.id);

    // Ensure renderer matches current dialog dimensions before Frame 1
    this.scene.resize(
      this.box.clientWidth || window.innerWidth,
      this.box.clientHeight || window.innerHeight
    );

    const coverPromise = loadedImage(game.cover) ?? loadImage(game.cover);
    const spritePromise = loadedImage(game.sprite) ?? loadImage(game.sprite);
    const logosPromise = game.hasLogo
      ? (loadedImage(game.logos) ?? loadImage(game.logos))
      : null;
    const fontsPromise = fontsLoaded() ? null : loadFonts();

    // Start loading back details concurrently
    const backPromise = loadBack(game.id);

    void Promise.all([
      coverPromise,
      spritePromise,
      logosPromise,
      fontsPromise,
    ]).then(([img, sprite, logos]) => {
      if (this.session !== token || !this.active) return;
      this.currentImg = img;
      const sprites = logos ? [sprite, logos] : [sprite];

      this.scene.showCase(game, img, sprites, dock, () => {
        if (this.session === token && this.closing) this.finish();
      });

      this.ready = true;
      this.hooks.onShown?.();
      this.box.focus();
      this.schedule([
        [HOLD_MS, "pull"],
        [PULL_MS, "present"],
      ]);

      // Apply back details once loaded (never builds backTexture twice)
      void backPromise.then((details) => {
        if (this.session !== token || !this.active || !this.currentImg) return;
        this.scene.setBack(this.currentImg, game, details);
        if (details.note) {
          this.applyNote(game.id, details.note);
        }
      });
    });
  }

  requestClose() {
    if (!this.active || this.closing) return;
    this.closing = true;
    this.clearTimers();
    this.stopSpin();
    this.hooks.onClosing?.();
    this.updateDevNotes(null);

    if (!this.ready) {
      this.finish();
      return;
    }

    this.scene.setSpin(squareUp(this.scene.getSpin()));
    this.open = false;
    this.scene.setOpen(false);
    this.stage = "pull";
    this.scene.setStage("pull");
    this.updateAria();
    this.schedule([[RETURN_MS, "dock"]]);
  }

  private finish() {
    if (!this.active) return;
    this.clearTimers();
    this.stopSpin();
    this.active = false;
    this.closing = false;
    this.ready = false;
    this.currentGame = null;
    this.currentImg = null;
    this.currentNote = undefined;
    this.scene.hideCase();
    this.updateAria();
    this.updateDevNotes(null);
    this.hooks.onClosed?.();
  }

  private turn(radians: number) {
    if (this.busy) return;
    this.scene.setSpin(this.scene.getSpin() + radians);
  }

  private toggle() {
    if (this.busy || this.moved) return;
    this.scene.setSpin(squareUp(this.scene.getSpin()));
    this.open = !this.open;
    this.scene.setOpen(this.open);
    this.updateAria();
  }

  private stopSpin = () => {
    this.held.clear();
    if (this.spinRaf) {
      cancelAnimationFrame(this.spinRaf);
      this.spinRaf = 0;
    }
  };

  private startSpin(key: SpinKey) {
    if (this.held.has(key)) return;
    this.held.add(key);
    if (this.held.size > 1) return;
    let last = performance.now();
    const tick = (now: number) => {
      if (!this.held.size) {
        this.spinRaf = 0;
        return;
      }
      let direction = 0;
      for (const k of this.held) direction += SPIN_KEYS[k];
      this.turn(
        (direction * SPIN_PER_SECOND * Math.min(now - last, 50)) / 1000
      );
      last = now;
      this.spinRaf = requestAnimationFrame(tick);
    };
    this.spinRaf = requestAnimationFrame(tick);
  }

  private endSpin(key: SpinKey) {
    this.held.delete(key);
    if (!this.held.size && this.spinRaf) {
      cancelAnimationFrame(this.spinRaf);
      this.spinRaf = 0;
    }
  }

  private onPointerDown = (e: PointerEvent) => {
    this.moved = false;
    this.drag = { start: e.clientX, x: e.clientX, t: e.timeStamp, v: 0 };
  };

  private onPointerMove = (e: PointerEvent) => {
    const d = this.drag;
    if (d) {
      const dx = e.clientX - d.x;
      d.v = dx / Math.max(e.timeStamp - d.t, 1);
      d.x = e.clientX;
      d.t = e.timeStamp;
      if (Math.abs(e.clientX - d.start) > 4) this.moved = true;
      if (this.moved) this.turn(dx * RAD_PER_PX);
      return;
    }
    if (e.pointerType === "mouse" && !this.busy) {
      const now = e.timeStamp;
      if (now - this.lastHoverCheck < 32) return;
      this.lastHoverCheck = now;
      this.scene.setLifted(this.scene.hitTest(e.clientX, e.clientY));
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    const d = this.drag;
    this.drag = null;
    if (d && this.moved) {
      if (e.timeStamp - d.t < 80) {
        this.turn(d.v * FLING_MS * RAD_PER_PX);
      }
      return;
    }
    if (!this.moved && !this.busy) {
      if (this.scene.hitTest(e.clientX, e.clientY)) {
        this.toggle();
      } else {
        this.requestClose();
      }
    }
  };

  private onPointerLeave = () => {
    this.drag = null;
    this.scene.setLifted(false);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (key === "Enter" || key === " ") {
      this.toggle();
    } else if (key === "Escape" && this.open) {
      this.open = false;
      this.scene.setOpen(false);
      this.updateAria();
      e.stopPropagation();
    } else if (isSpinKey(key)) {
      this.startSpin(key);
    } else if (key === "ArrowLeft" || key === "ArrowRight") {
      if (!e.repeat && !this.busy) {
        this.hooks.onStep?.(key === "ArrowLeft" ? -1 : 1);
      }
    } else {
      return;
    }
    e.preventDefault();
  };

  private onKeyUp = (e: KeyboardEvent) => {
    const key = e.key.toLowerCase();
    if (isSpinKey(key)) this.endSpin(key);
  };

  destroy() {
    this.clearTimers();
    this.stopSpin();
    this.resizeObserver.disconnect();
    this.motionQuery.removeEventListener("change", this.onMotionChange);
    this.unsubBack();
    this.scene.hideCase();
    void this.devNotes?.then((host) => host.unmount());
    this.box.remove();
  }
}

let controller: ViewerController | null = null;
let mountedRoot: HTMLElement | null = null;

export function ensureViewer(root: HTMLElement) {
  if (controller && mountedRoot === root) return controller;
  controller?.destroy();
  mountedRoot = root;
  controller = new ViewerController(root);
  return controller;
}

export function openGame(
  root: HTMLElement,
  game: ShelfGame,
  dock: Dock,
  hooks?: ViewerHooks
) {
  ensureViewer(root).show(game, dock, hooks);
}

export function closeViewer() {
  controller?.requestClose();
}
