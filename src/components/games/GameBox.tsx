import {
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { ContactShadows, Environment, Lightformer } from "@react-three/drei";
import { NeutralToneMapping } from "three";
import type { ShelfGame } from "@/lib/games";
import { useBackDetails } from "./backDetails";
import { GameCase, squareUp, useFit, type Dock } from "./GameCase";
import { loadFonts } from "./fonts";
import { loadImage } from "./images";
import { finish, getState, requestClose, shown, step } from "./viewerStore";

export function preloadCase(cover: string, sprites: string[]) {
  void loadImage(cover).catch(() => null);
  for (const sprite of sprites) void loadImage(sprite).catch(() => null);
  void loadFonts();
}

export interface GameBoxProps {
  game: ShelfGame | null;
  session: number;
  dock?: Dock;
  closing: boolean;
}

const RAD_PER_PX = 0.012;
const SPIN_PER_SECOND = 2.4;
const SPIN_KEYS = { a: -1, d: 1 } as const;
const FLING_MS = 240;
const HOLD_MS = 60;
const PULL_MS = 150;
const RETURN_MS = 220;

type Stage = "dock" | "pull" | "present";
type SpinKey = keyof typeof SPIN_KEYS;

function isSpinKey(key: string): key is SpinKey {
  return key === "a" || key === "d";
}
const reducedMotionQuery = "(prefers-reduced-motion: reduce)";

function useReducedMotion() {
  return useSyncExternalStore(
    (notify) => {
      const query = matchMedia(reducedMotionQuery);
      query.addEventListener("change", notify);
      return () => query.removeEventListener("change", notify);
    },
    () => matchMedia(reducedMotionQuery).matches,
    () => false
  );
}

function Studio() {
  const invalidate = useThree((s) => s.invalidate);
  const { floor } = useFit();
  useEffect(() => invalidate(), [floor, invalidate]);

  return (
    <>
      <Environment resolution={256} frames={1}>
        <color attach="background" args={["#1c1c1c"]} />
        <Lightformer
          form="rect"
          intensity={3}
          scale={[8, 2.5, 1]}
          position={[0, 5, 1]}
          target={[0, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={3.5}
          scale={[2.5, 7, 1]}
          position={[-5, 0.5, 3]}
          target={[0, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={2.5}
          scale={[2, 7, 1]}
          position={[5, 0.5, 2]}
          target={[0, 0, 0]}
        />
        <Lightformer
          form="rect"
          intensity={0.8}
          scale={[7, 2, 1]}
          position={[0, 4.5, 4.5]}
          target={[0, 0, 0]}
        />
      </Environment>
      <directionalLight
        castShadow
        position={[2, 4, 5]}
        intensity={1.8}
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-camera-left={-1.6}
        shadow-camera-right={1.6}
        shadow-camera-top={1.6}
        shadow-camera-bottom={-1.6}
      />
      <ContactShadows
        position={[0, floor - 0.02, 0]}
        opacity={0.45}
        scale={5}
        blur={2.6}
        far={1.6}
        resolution={512}
      />
    </>
  );
}

export default function GameBox({
  game,
  session,
  dock,
  closing,
}: GameBoxProps) {
  const [open, setOpen] = useState(false);
  const [stage, setStage] = useState<Stage>("dock");
  const reducedMotion = useReducedMotion();
  const spin = useRef(0);
  const ready = useRef(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const invalidate = useRef(() => {});
  const drag = useRef<{ start: number; x: number; t: number; v: number }>(null);
  const moved = useRef(false);
  const box = useRef<HTMLDivElement>(null);
  const held = useRef(new Set<SpinKey>());
  const frame = useRef(0);
  const busyRef = useRef(false);
  const caseKey = game ? `${game.cover}:${session}` : "";
  const note = useBackDetails(game?.id)?.note;

  const stopSpin = () => {
    held.current.clear();
    cancelAnimationFrame(frame.current);
  };

  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  const schedule = (steps: [number, Stage][]) => {
    clearTimers();
    let at = 0;
    for (const [ms, next] of steps) {
      at += ms;
      timers.current.push(setTimeout(() => setStage(next), at));
    }
  };

  useLayoutEffect(() => {
    clearTimers();
    ready.current = false;
    spin.current = 0;
    setOpen(false);
    setStage("dock");
    stopSpin();
    return () => {
      clearTimers();
      stopSpin();
    };
  }, [caseKey]);

  useEffect(() => {
    if (game) box.current?.focus();
  }, [caseKey, game]);

  useEffect(() => {
    if (!closing) return;
    clearTimers();
    if (!ready.current) return finish();
    spin.current = squareUp(spin.current);
    setOpen(false);
    setStage("pull");
    schedule([[RETURN_MS, "dock"]]);
    invalidate.current();
  }, [closing]);

  const onReady = useCallback(() => {
    ready.current = true;
    shown();
    schedule([
      [HOLD_MS, "pull"],
      [PULL_MS, "present"],
    ]);
  }, []);

  const onDocked = useCallback(() => {
    if (getState()?.closing) finish();
  }, []);

  const busy = stage !== "present" || closing;
  busyRef.current = busy;

  const turn = (radians: number) => {
    if (busyRef.current) return;
    spin.current += radians;
    invalidate.current();
  };

  const startSpin = (key: SpinKey) => {
    if (held.current.has(key)) return;
    held.current.add(key);
    if (held.current.size > 1) return;
    let last = performance.now();
    const tick = (now: number) => {
      if (!held.current.size) return;
      let direction = 0;
      for (const k of held.current) direction += SPIN_KEYS[k];
      turn((direction * SPIN_PER_SECOND * Math.min(now - last, 50)) / 1000);
      last = now;
      frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  };

  const endSpin = (key: SpinKey) => {
    held.current.delete(key);
    if (!held.current.size) cancelAnimationFrame(frame.current);
  };

  const toggle = () => {
    if (busy || moved.current) return;
    spin.current = squareUp(spin.current);
    setOpen((o) => !o);
  };

  return (
    <div
      ref={box}
      role="button"
      tabIndex={-1}
      aria-pressed={open}
      aria-label={
        game
          ? `${game.title} case${note ? ", with a note inside" : ""}. drag or use a and d to spin, left and right arrows for the previous or next game, enter to open, escape to put it back`
          : undefined
      }
      className="absolute inset-0 cursor-grab touch-none select-none outline-none active:cursor-grabbing"
      onPointerDown={(e) => {
        moved.current = false;
        drag.current = { start: e.clientX, x: e.clientX, t: e.timeStamp, v: 0 };
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        const dx = e.clientX - d.x;
        d.v = dx / Math.max(e.timeStamp - d.t, 1);
        d.x = e.clientX;
        d.t = e.timeStamp;
        if (Math.abs(e.clientX - d.start) > 4) moved.current = true;
        if (moved.current) turn(dx * RAD_PER_PX);
      }}
      onPointerUp={(e) => {
        const d = drag.current;
        drag.current = null;
        if (d && moved.current && e.timeStamp - d.t < 80) {
          turn(d.v * FLING_MS * RAD_PER_PX);
        }
      }}
      onPointerLeave={() => (drag.current = null)}
      onKeyDown={(e) => {
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
        if (key === "Enter" || key === " ") toggle();
        else if (key === "Escape" && open) setOpen(false);
        else if (isSpinKey(key)) startSpin(key);
        else if (key === "ArrowLeft" || key === "ArrowRight") {
          if (!e.repeat && !busy) step(key === "ArrowLeft" ? -1 : 1);
        } else return;
        e.preventDefault();
      }}
      onKeyUp={(e) => {
        const key = e.key.toLowerCase();
        if (isSpinKey(key)) endSpin(key);
      }}
      onBlur={stopSpin}
    >
      <Canvas
        aria-hidden
        frameloop="demand"
        dpr={[1, 2]}
        shadows="percentage"
        camera={{ position: [0, 0.75, 5.6], fov: 28 }}
        gl={{ antialias: true }}
        onCreated={(state) => {
          state.gl.toneMapping = NeutralToneMapping;
          invalidate.current = state.invalidate;
        }}
        onPointerMissed={() => {
          if (!moved.current && !busy) requestClose();
        }}
      >
        <Studio />
        {game && (
          <Suspense fallback={null}>
            <GameCase
              key={caseKey}
              game={game}
              open={open}
              dock={dock}
              stage={stage}
              spin={spin}
              reducedMotion={reducedMotion}
              onReady={onReady}
              onDocked={onDocked}
              onToggle={toggle}
            />
          </Suspense>
        )}
      </Canvas>
      {note && (
        <p className="sr-only" aria-live="polite">
          {open ? `note inside: ${note}` : ""}
        </p>
      )}
    </div>
  );
}
