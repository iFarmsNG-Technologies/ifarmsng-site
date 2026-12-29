"use client";

import { type ReactNode, useRef } from "react";
import { useScene } from "./useScene";

const load = () => import("./grainDriftScene").then((module) => module.startGrainDrift);

/** Rice grains and leaves in 3D behind the page passed as children, from below the hero to the footer. */
export default function GrainDrift({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const ready = useScene(ref, load);
  return (
    <div className="drift">
      <div className={ready ? "drift-stage ready" : "drift-stage"} ref={ref} aria-hidden="true"></div>
      {children}
    </div>
  );
}
