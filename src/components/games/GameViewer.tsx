import { lazy, Suspense, useSyncExternalStore } from "react";
import { getState, isWarm, subscribe } from "./viewerStore";

const GameBox = lazy(() => import("./GameBox"));

export default function GameViewer() {
  const state = useSyncExternalStore(subscribe, getState, () => null);
  const warm = useSyncExternalStore(subscribe, isWarm, () => false);
  if (!state && !warm) return null;
  return (
    <Suspense fallback={null}>
      <GameBox
        game={state?.active ? state.game : null}
        session={state?.session ?? 0}
        dock={state?.dock}
        closing={state?.closing ?? false}
      />
    </Suspense>
  );
}
