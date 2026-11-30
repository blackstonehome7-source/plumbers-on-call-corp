"use client";

import { useEffect, useRef } from "react";

const mobileMotion = "(max-width: 579px) and (hover: none) and (pointer: coarse) and (prefers-reduced-motion: no-preference) and (forced-colors: none)";
const mobileViewport = "(max-width: 579px) and (hover: none) and (pointer: coarse)";
const revealName = "poc-card-arrival";
const limit = (value: number) => Math.max(-1, Math.min(1, value));

function trackViewport(stage: HTMLElement, surface: HTMLElement, motion: MediaQueryList) {
  const mobile = window.matchMedia(mobileViewport);
  const viewport = window.visualViewport;
  const casting = surface.querySelector<HTMLElement>(".poc-card__casting") ?? surface;
  const listeners = new AbortController();
  const options = { passive: true, signal: listeners.signal };
  let measureFrame = 0;
  let revealTimer = 0;

  function activeReveal() {
    return surface.getAnimations().find(animation => "animationName" in animation && animation.animationName === revealName);
  }

  function measure() {
    measureFrame = 0;
    const root = document.documentElement;
    const { activeElement } = document;
    const editingText = activeElement instanceof HTMLElement && (
      activeElement.isContentEditable ||
      activeElement.matches("textarea:not([readonly]):not([disabled]), input:not([readonly]):not([disabled]):not([type=button]):not([type=checkbox]):not([type=radio])")
    );
    if (!mobile.matches || document.hidden || !surface.hasAttribute("data-reveal-settled") ||
      editingText || Math.abs((viewport?.scale ?? 1) - 1) > .01 ||
      Math.abs(viewport?.offsetTop ?? 0) > 1 || Math.abs(viewport?.offsetLeft ?? 0) > 1 ||
      Math.abs(window.scrollY) > 1 || Math.abs(window.scrollX) > 1) {
      stage.removeAttribute("data-viewport-fit");
      return;
    }

    const height = viewport?.height ?? root.clientHeight;
    const width = viewport?.width ?? root.clientWidth;
    const bounds = stage.getBoundingClientRect();
    const card = casting.getBoundingClientRect();
    // Reserve the tight contact shadow and the small excursion of the responsive
    // edge. The diffuse studio shadow is atmospheric and may fade off-screen.
    const edgeRoom = motion.matches ? 7 : 4;
    const fits = bounds.bottom <= height + 1 && bounds.right <= width + 1 &&
      stage.scrollHeight <= height + 1 && stage.scrollWidth <= width + 1 &&
      card.bottom + edgeRoom <= height + 1 && card.right + edgeRoom <= width + 1 &&
      card.top >= 0 && card.left >= 0;
    stage.toggleAttribute("data-viewport-fit", fits);
  }

  function schedule() {
    if (!measureFrame) measureFrame = window.requestAnimationFrame(measure);
  }

  function settle() {
    if (listeners.signal.aborted) return;
    window.clearTimeout(revealTimer);
    surface.setAttribute("data-reveal-settled", "");
    schedule();
  }

  function checkReveal() {
    window.clearTimeout(revealTimer);
    if (listeners.signal.aborted || surface.hasAttribute("data-reveal-settled")) return;
    const animation = activeReveal();
    const position = animation?.currentTime;
    const end = animation?.effect?.getComputedTiming().endTime;
    if (!animation || animation.playState === "finished" ||
      (typeof position === "number" && typeof end === "number" && position >= end)) {
      settle();
    } else if (animation.playState !== "paused" && typeof end === "number") {
      // The finish event can be delayed until an extra paint in WebKit.
      const remaining = end - (typeof position === "number" ? position : 0);
      revealTimer = window.setTimeout(checkReveal, Math.max(80, remaining + 36));
    }
  }

  function checkAfterPress() {
    if (surface.hasAttribute("data-reveal-settled")) return;
    window.clearTimeout(revealTimer);
    revealTimer = window.setTimeout(checkReveal, 0);
  }

  function onAnimation(event: AnimationEvent) {
    if (event.target === surface && event.animationName === revealName) settle();
  }

  function onVisibility() {
    if (document.hidden) {
      stage.removeAttribute("data-viewport-fit");
      settle();
    } else {
      schedule();
    }
  }

  function onMotionChange() {
    // Rotating back to portrait or re-enabling motion should not replay a reveal.
    settle();
  }

  function onPageShow(event: PageTransitionEvent) {
    if (event.persisted) settle();
    schedule();
  }

  surface.addEventListener("animationend", onAnimation, options);
  surface.addEventListener("animationcancel", onAnimation, options);
  document.addEventListener("visibilitychange", onVisibility, options);
  stage.addEventListener("focusin", schedule, options);
  stage.addEventListener("focusout", schedule, options);
  window.addEventListener("resize", schedule, options);
  window.addEventListener("scroll", schedule, options);
  window.addEventListener("pointerup", checkAfterPress, options);
  window.addEventListener("pointercancel", checkAfterPress, options);
  window.addEventListener("orientationchange", settle, options);
  window.addEventListener("pagehide", settle, options);
  window.addEventListener("pageshow", onPageShow, options);
  viewport?.addEventListener("resize", schedule, options);
  viewport?.addEventListener("scroll", schedule, options);
  mobile.addEventListener("change", schedule);
  motion.addEventListener("change", onMotionChange);

  const observer = new ResizeObserver(schedule);
  observer.observe(stage);
  observer.observe(surface);
  const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
  const reveal = activeReveal();
  if (!motion.matches || document.hidden || navigation?.type === "back_forward" || !reveal) {
    settle();
  } else {
    void reveal.finished.then(settle, checkReveal);
    checkReveal();
  }
  schedule();

  return () => {
    listeners.abort();
    mobile.removeEventListener("change", schedule);
    motion.removeEventListener("change", onMotionChange);
    observer.disconnect();
    window.cancelAnimationFrame(measureFrame);
    window.clearTimeout(revealTimer);
    stage.removeAttribute("data-viewport-fit");
  };
}

export function CardDepth() {
  const finish = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const layer = finish.current;
    const surface = layer?.parentElement;
    const stage = surface?.closest<HTMLElement>(".poc-card");
    if (!layer || !surface || !stage) return;

    const media = window.matchMedia(mobileMotion);
    const stopViewport = trackViewport(stage, surface, media);
    let stop = () => {};

    function sync() {
      stop();
      if (!media.matches || document.hidden || !layer || !surface) return;

      const listeners = new AbortController();
      const options = { passive: true, signal: listeners.signal };
      if (!surface.hasAttribute("data-scene-ready")) surface.dataset.sceneReady = "";
      let frame = 0;
      let touch: number | null = null;
      let pressed: HTMLElement | null = null;
      let baseline: { beta: number; gamma: number } | null = null;
      let sensorX = 0;
      let sensorY = 0;
      let targetX = 0;
      let targetY = 0;
      let lastX = 0;
      let lastY = 0;

      function aim(x: number, y: number) {
        const nextX = limit(x);
        const nextY = limit(y);
        if (nextX === targetX && nextY === targetY) return;
        targetX = nextX;
        targetY = nextY;
        if (frame) return;
        frame = window.requestAnimationFrame(() => {
          frame = 0;
          if (lastX === targetX && lastY === targetY) return;
          const minorChange = Math.abs(lastX - targetX) < .035 && Math.abs(lastY - targetY) < .035;
          if (minorChange && (targetX !== 0 || targetY !== 0)) return;
          lastX = targetX;
          lastY = targetY;
          layer?.style.setProperty("--depth-x", targetX.toFixed(3));
          layer?.style.setProperty("--depth-y", targetY.toFixed(3));
          layer?.style.setProperty("--depth-light", (Math.hypot(targetX, targetY) * .62).toFixed(3));
          surface?.style.setProperty("--finish-light", `${Math.round(36 + targetX * 32)}%`);
        });
      }

      function orient({ beta, gamma }: DeviceOrientationEvent) {
        if (beta === null || gamma === null || !Number.isFinite(beta) || !Number.isFinite(gamma)) return;
        baseline ??= { beta, gamma };
        const deltaX = gamma - baseline.gamma;
        const deltaY = beta - baseline.beta;
        // A large change is typically a new resting position or a rotation.
        if (Math.abs(deltaX) > 44 || Math.abs(deltaY) > 44) {
          baseline = { beta, gamma };
          sensorX = sensorY = 0;
        } else {
          sensorX = sensorX * .68 + limit(deltaX / 17) * .32;
          sensorY = sensorY * .68 + limit(deltaY / 17) * .32;
        }
        if (touch === null) aim(sensorX, sensorY);
      }

      function touchPosition(event: PointerEvent) {
        const box = surface?.getBoundingClientRect();
        if (box?.width && box.height) {
          aim(2 * (event.clientX - box.left) / box.width - 1, 2 * (event.clientY - box.top) / box.height - 1);
        }
      }

      surface.addEventListener("pointerdown", event => {
        if (event.pointerType !== "touch" || !event.isPrimary) return;
        touch = event.pointerId;
        pressed = event.target instanceof Element ? event.target.closest<HTMLElement>(".poc-card__control:not(:disabled)") : null;
        if (pressed) pressed.dataset.pressed = "";
        touchPosition(event);
      }, options);

      surface.addEventListener("pointermove", event => {
        if (event.pointerId === touch) touchPosition(event);
      }, options);

      function release(event: PointerEvent) {
        if (event.pointerId !== touch) return;
        touch = null;
        pressed?.removeAttribute("data-pressed");
        pressed = null;
        aim(sensorX, sensorY);
      }

      window.addEventListener("pointerup", release, options);
      window.addEventListener("pointercancel", release, options);
      // Use samples only when the browser already exposes them. Touch works
      // independently, including where a permission prompt would be required.
      if (window.isSecureContext && "DeviceOrientationEvent" in window) {
        window.addEventListener("deviceorientation", orient, options);
      }

      stop = () => {
        listeners.abort();
        window.cancelAnimationFrame(frame);
        pressed?.removeAttribute("data-pressed");
        for (const name of ["--depth-x", "--depth-y", "--depth-light"]) layer.style.removeProperty(name);
        surface.style.removeProperty("--finish-light");
      };
    }

    sync();
    media.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      stop();
      stopViewport();
      media.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);

  return (
    <div ref={finish} className="poc-card__finish" aria-hidden="true">
      <div className="poc-card__assembly">
        <div className="poc-card__casting" />
        <div className="poc-card__bezel" />
        <div className="poc-card__stone">
          <div className="poc-card__sheen" />
        </div>
      </div>
    </div>
  );
}
