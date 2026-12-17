const RAD_PER_PX = 0.012;
const SPIN_PER_SECOND = 2.4;
const SPIN_KEYS = { a: -1, d: 1 } as const;
const FLING_MS = 240;
const HOVER_THROTTLE_MS = 32;

type SpinKey = keyof typeof SPIN_KEYS;

function isSpinKey(key: string): key is SpinKey {
  return key === "a" || key === "d";
}

interface ViewerInputCallbacks {
  isBusy: () => boolean;
  isOpen: () => boolean;
  hitTest: (clientX: number, clientY: number) => boolean;
  onTurn: (radians: number) => void;
  onToggle: () => void;
  onCloseLid: () => void;
  onCloseViewer: () => void;
  onHoverChange: (lifted: boolean) => void;
  onStep: (direction: 1 | -1) => void;
}

export function createViewerInput(
  target: HTMLElement,
  callbacks: ViewerInputCallbacks
) {
  let drag: { start: number; x: number; t: number; v: number } | null = null;
  let moved = false;
  const held = new Set<SpinKey>();
  let spinRaf = 0;
  let lastHoverCheck = 0;

  const cancelSpinFrame = () => {
    if (!spinRaf) return;
    cancelAnimationFrame(spinRaf);
    spinRaf = 0;
  };

  const stopSpin = () => {
    held.clear();
    cancelSpinFrame();
  };

  const startSpin = (key: SpinKey) => {
    if (held.has(key)) return;
    held.add(key);
    if (held.size > 1) return;
    let last = performance.now();
    const tick = (now: number) => {
      if (!held.size) {
        spinRaf = 0;
        return;
      }
      let direction = 0;
      for (const heldKey of held) direction += SPIN_KEYS[heldKey];
      callbacks.onTurn(
        (direction * SPIN_PER_SECOND * Math.min(now - last, 50)) / 1000
      );
      last = now;
      spinRaf = requestAnimationFrame(tick);
    };
    spinRaf = requestAnimationFrame(tick);
  };

  const endSpin = (key: SpinKey) => {
    held.delete(key);
    if (!held.size) cancelSpinFrame();
  };

  const onPointerDown = (e: PointerEvent) => {
    moved = false;
    drag = { start: e.clientX, x: e.clientX, t: e.timeStamp, v: 0 };
  };

  const onPointerMove = (e: PointerEvent) => {
    if (drag) {
      const dx = e.clientX - drag.x;
      drag.v = dx / Math.max(e.timeStamp - drag.t, 1);
      drag.x = e.clientX;
      drag.t = e.timeStamp;
      if (Math.abs(e.clientX - drag.start) > 4) moved = true;
      if (moved) callbacks.onTurn(dx * RAD_PER_PX);
      return;
    }
    if (e.pointerType !== "mouse" || callbacks.isBusy()) return;
    if (e.timeStamp - lastHoverCheck < HOVER_THROTTLE_MS) return;
    lastHoverCheck = e.timeStamp;
    callbacks.onHoverChange(callbacks.hitTest(e.clientX, e.clientY));
  };

  const onPointerUp = (e: PointerEvent) => {
    const released = drag;
    const wasMoved = moved;
    drag = null;
    moved = false;
    if (released && wasMoved) {
      if (e.timeStamp - released.t < 80) {
        callbacks.onTurn(released.v * FLING_MS * RAD_PER_PX);
      }
      return;
    }
    if (wasMoved || callbacks.isBusy()) return;
    if (callbacks.hitTest(e.clientX, e.clientY)) callbacks.onToggle();
    else callbacks.onCloseViewer();
  };

  const onPointerLeave = () => {
    drag = null;
    moved = false;
    callbacks.onHoverChange(false);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (key === "Enter" || key === " ") {
      if (!moved) callbacks.onToggle();
    } else if (key === "Escape" && callbacks.isOpen()) {
      callbacks.onCloseLid();
      e.stopPropagation();
    } else if (isSpinKey(key)) {
      startSpin(key);
    } else if (key === "ArrowLeft" || key === "ArrowRight") {
      if (!e.repeat && !callbacks.isBusy()) {
        callbacks.onStep(key === "ArrowLeft" ? -1 : 1);
      }
    } else {
      return;
    }
    e.preventDefault();
  };

  const onKeyUp = (e: KeyboardEvent) => {
    const key = e.key.toLowerCase();
    if (isSpinKey(key)) endSpin(key);
  };

  target.addEventListener("pointerdown", onPointerDown);
  target.addEventListener("pointermove", onPointerMove);
  target.addEventListener("pointerup", onPointerUp);
  target.addEventListener("pointerleave", onPointerLeave);
  target.addEventListener("keydown", onKeyDown);
  target.addEventListener("keyup", onKeyUp);
  target.addEventListener("blur", stopSpin);

  return { stopSpin };
}
