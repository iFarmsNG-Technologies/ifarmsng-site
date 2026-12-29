import * as THREE from "three";

export type SceneCallbacks = {
  /** Called after the first frame is drawn. */
  onReady: () => void;
  /** Called if the device cannot show the scene smoothly; the scene has stopped. */
  onGiveUp: () => void;
};

type Options = SceneCallbacks & {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** The scene runs while any of these is on screen. Defaults to the stage. */
  watch?: Element[];
  /** Let the page show through where nothing is drawn. */
  transparent?: boolean;
  onResize: (width: number, height: number) => void;
  /**
   * Called before each drawn frame. With `still` (the visitor prefers reduced
   * motion), frames are drawn only after scrolling, and nothing should animate.
   */
  onFrame: (seconds: number, still: boolean) => void;
  /** Pointer position from -1 to 1, with y pointing up. */
  onPointer?: (x: number, y: number) => void;
};

const MIN_PIXEL_RATIO = 0.8;

export const isSmallScreen = () => Math.min(window.innerWidth, window.innerHeight) < 600;

/**
 * Draws a scene into `stage` while it is on screen. Lowers the resolution on a
 * device that cannot keep up, then gives up. Returns a function that cleans up.
 */
export function runScene(
  stage: HTMLElement,
  { scene, camera, watch = [stage], transparent = false, onResize, onFrame, onPointer, onReady, onGiveUp }: Options,
) {
  // The colours are mixed by hand in the shaders, so Three.js must not convert them.
  THREE.ColorManagement.enabled = false;
  const small = isSmallScreen();
  const renderer = new THREE.WebGLRenderer({
    alpha: transparent,
    antialias: !small,
    powerPreference: "high-performance",
  });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  let pixelRatio = Math.min(window.devicePixelRatio || 1, small ? 1.5 : 1.75);
  stage.append(renderer.domElement);

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let needsDraw = true;
  let visible = false;
  let ready = false;
  let stopped = false;
  let slowFrames = 0;
  let lastTime = 0;
  let frameId = 0;

  function resize() {
    const { clientWidth: width, clientHeight: height } = stage;
    if (!width || !height) return;
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    onResize(width, height);
    camera.updateProjectionMatrix();
    needsDraw = true;
  }
  const onScroll = () => {
    needsDraw = true;
  };
  const onPointerMove = (event: PointerEvent) => {
    if (reducedMotion.matches || !visible) return;
    onPointer?.((event.clientX / window.innerWidth) * 2 - 1, 1 - (event.clientY / window.innerHeight) * 2);
  };

  function frame(now: number) {
    frameId = requestAnimationFrame(frame);
    const elapsed = now - lastTime;
    lastTime = now;
    if (document.hidden) return;

    const still = reducedMotion.matches;
    if (still && !needsDraw) return;
    if (!still) {
      slowFrames = elapsed > 30 && elapsed < 400 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
      if (slowFrames > 40) {
        slowFrames = 0;
        if (pixelRatio > MIN_PIXEL_RATIO) {
          pixelRatio = Math.max(MIN_PIXEL_RATIO, pixelRatio * 0.8);
          resize();
        } else if (elapsed > 66) {
          return giveUp();
        }
      }
    }
    needsDraw = false;
    onFrame(Math.min(0.05, elapsed / 1000), still);
    renderer.render(scene, camera);
    if (!ready) {
      ready = true;
      onReady();
    }
  }

  const resizeObserver = new ResizeObserver(resize);
  // Off screen, the loop stops completely.
  const onScreen = new Set<Element>();
  const visibilityObserver = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) onScreen.add(target);
      else onScreen.delete(target);
    }
    const nowVisible = onScreen.size > 0;
    if (nowVisible === visible) return;
    visible = nowVisible;
    needsDraw = true;
    slowFrames = 0;
    cancelAnimationFrame(frameId);
    if (visible) frameId = requestAnimationFrame(frame);
  });

  function stop() {
    if (stopped) return;
    stopped = true;
    cancelAnimationFrame(frameId);
    resizeObserver.disconnect();
    visibilityObserver.disconnect();
    window.removeEventListener("scroll", onScroll);
    window.removeEventListener("pointermove", onPointerMove);
    renderer.domElement.removeEventListener("webglcontextlost", giveUp);
    scene.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        object.material.dispose();
      }
    });
    renderer.dispose();
    renderer.domElement.remove();
  }
  function giveUp() {
    stop();
    onGiveUp();
  }

  resize();
  resizeObserver.observe(stage);
  for (const element of watch) visibilityObserver.observe(element);
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("pointermove", onPointerMove, { passive: true });
  renderer.domElement.addEventListener("webglcontextlost", giveUp);
  return stop;
}
