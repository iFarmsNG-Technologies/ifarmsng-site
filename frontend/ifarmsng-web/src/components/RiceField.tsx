"use client";

import { useRef } from "react";
import { season } from "@/data/content";
import type { SceneCallbacks } from "./sceneRunner";
import { useScene } from "./useScene";

const STEPS = season.length + 1; // the opening, then each part of the season

/** Scrolling through the parent section moves the season on. */
async function load() {
  const { startRiceField } = await import("./riceFieldScene");
  return (stage: HTMLElement, callbacks: SceneCallbacks) => {
    const section = stage.parentElement!;
    const getSeason = () => {
      const { top, height } = section.getBoundingClientRect();
      return Math.min(STEPS - 1, Math.max(0, -top / (height / STEPS)));
    };
    return startRiceField(stage, { getSeason, ...callbacks });
  };
}

/** The 3D field, on top of a still picture that shows wherever 3D is not available. */
export default function RiceField() {
  const ref = useRef<HTMLDivElement>(null);
  const ready = useScene(ref, load);
  return <div className={ready ? "field-stage ready" : "field-stage"} ref={ref} aria-hidden="true"></div>;
}
