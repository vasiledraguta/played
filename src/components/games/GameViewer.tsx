import { lazy, Suspense, useSyncExternalStore } from "react";
import { getState, isWarm, subscribe } from "./viewerStore";

const GameBox = lazy(() => import("./GameBox"));
const NoteEditor = import.meta.env.DEV
  ? lazy(() => import("./NoteEditor"))
  : null;

export default function GameViewer() {
  const state = useSyncExternalStore(subscribe, getState, () => null);
  const warm = useSyncExternalStore(subscribe, isWarm, () => false);
  if (!state && !warm) return null;
  return (
    <>
      <Suspense fallback={null}>
        <GameBox
          game={state?.active ? state.game : null}
          session={state?.session ?? 0}
          dock={state?.dock}
          closing={state?.closing ?? false}
        />
      </Suspense>
      {NoteEditor && state?.active && !state.closing && (
        <Suspense fallback={null}>
          <NoteEditor id={state.game.id} />
        </Suspense>
      )}
    </>
  );
}
