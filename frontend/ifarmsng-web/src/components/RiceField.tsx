"use client";

import { useEffect, useRef, useState } from "react";

/** Data saver, a very slow connection or little memory: keep the still picture. */
function prefersPicture() {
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
 * The 3D field, on top of a still picture that shows while it loads and wherever
 * 3D is not available. Scrolling through the parent section moves the season on.
 */
export default function RiceField({ steps }: { steps: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const stage = ref.current;
    const section = stage?.parentElement;
    if (!stage || !section || prefersPicture()) return;

    let stop: (() => void) | undefined;
    let cancelled = false;
    const getSeason = () => {
      const { top, height } = section.getBoundingClientRect();
      return Math.min(steps - 1, Math.max(0, -top / (height / steps)));
    };
    import("./riceFieldScene")
      .then(({ startRiceField }) => {
        if (cancelled) return;
        stop = startRiceField(stage, {
          getSeason,
          onReady: () => setReady(true),
          onGiveUp: () => setReady(false),
        });
      })
      .catch((error) => console.warn("3D scene not available:", error));

    return () => {
      cancelled = true;
      stop?.();
      setReady(false);
    };
  }, [steps]);

  return <div className={ready ? "field-stage ready" : "field-stage"} ref={ref} aria-hidden="true"></div>;
}
