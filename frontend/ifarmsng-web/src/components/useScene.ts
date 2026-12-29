import { type RefObject, useEffect, useState } from "react";
import type { SceneCallbacks } from "./sceneRunner";

type Start = (stage: HTMLElement, callbacks: SceneCallbacks) => () => void;

/** Data saver, a very slow connection or little memory: do without 3D. */
function prefersNo3D() {
  const { connection, deviceMemory } = navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string };
    deviceMemory?: number;
  };
  return (
    connection?.saveData === true ||
    connection?.effectiveType === "2g" ||
    connection?.effectiveType === "slow-2g" ||
    (deviceMemory !== undefined && deviceMemory <= 1)
  );
}

/**
 * Loads a 3D scene and runs it in the referenced element. Returns whether it is
 * showing. `load` must be a constant function, not one created on each render.
 */
export function useScene(ref: RefObject<HTMLElement | null>, load: () => Promise<Start>) {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const stage = ref.current;
    if (!stage || prefersNo3D()) return;

    let stop: (() => void) | undefined;
    let cancelled = false;
    load()
      .then((start) => {
        if (cancelled) return;
        stop = start(stage, { onReady: () => setReady(true), onGiveUp: () => setReady(false) });
      })
      .catch((error) => console.warn("3D scene not available:", error));

    return () => {
      cancelled = true;
      stop?.();
      setReady(false);
    };
  }, [ref, load]);

  return ready;
}
