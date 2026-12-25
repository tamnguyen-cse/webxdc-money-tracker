import { useEffect, useRef, type RefObject } from "react";

import { isTyping, overPage } from "@/ui/overlay";
import {
  PHONE,
  SHEET_SWIPE,
  closesSheet,
  lockDirection,
  pushSample,
  reducedMotion,
  sampleVelocity,
  type Lock,
  type Sample,
} from "@/ui/swipe";


type Drag = {
  el: Element;
  x: number;
  y: number;
  dy: number;
  maxDy: number;
  lock: Lock;
  onBar: boolean;
  samples: Sample[];
};

/**
 * Phone only: on a record's read-only page, dragging down from its bar, or from the top of
 * its body, moves the page with the finger; letting go a third of the way down (or with a
 * flick) closes it. Ignored while the body is scrolled partway, so a flick back up still
 * scrolls, and while an alert or menu is over the page. Reduced Motion closes without moving.
 */
export function useSheetSwipe(
  root: RefObject<HTMLElement | null>,
  body: RefObject<HTMLElement | null>,
  enabled: boolean,
  onClose: () => void,
): void {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    const page = root.current;
    if (!enabled || !page) return;
    let drag: Drag | null = null;
    let busy = false;
    const set = (y: number, ms: number) => {
      page.style.animation = "none";
      page.style.transition = ms ? `transform ${ms}ms cubic-bezier(0.2, 0.8, 0.2, 1)` : "none";
      page.style.transform = y ? `translateY(${y}px)` : "";
    };

    const finish = (shut: boolean) => {
      if (reducedMotion()) {
        if (shut) close.current();
        return;
      }
      busy = true;
      set(shut ? page.clientHeight : 0, SHEET_SWIPE.ms);
      setTimeout(() => {
        busy = false;
        if (shut) close.current();
        else set(0, 0);
      }, SHEET_SWIPE.ms);
    };

    const onMove = (e: TouchEvent) => {
      const d = drag;
      if (!d || d.lock === "other" || d.lock === "sideways") return;
      if (e.touches.length !== 1 || overPage()) return end(true);
      const t = e.touches[0];
      const dy = t.clientY - d.y;
      pushSample(d.samples, t.clientY, Date.now());
      if (!d.lock) {
        d.lock = lockDirection(t.clientX - d.x, dy, SHEET_SWIPE.lock);
        if (d.lock === "down" && !d.onBar && (body.current?.scrollTop ?? 0) > 1) d.lock = "other";
        if (d.lock !== "down") return;
      }
      e.preventDefault();
      d.dy = Math.max(0, dy);
      d.maxDy = Math.max(d.maxDy, d.dy);
      if (!reducedMotion()) set(d.dy, 0);
    };

    const unbind = (d: Drag) => {
      d.el.removeEventListener("touchmove", onMove as EventListener);
      d.el.removeEventListener("touchend", onDone);
      d.el.removeEventListener("touchcancel", onCancel);
    };

    function end(cancelled: boolean) {
      const d = drag;
      drag = null;
      if (!d) return;
      unbind(d);
      if (d.lock !== "down") return;
      const v = sampleVelocity(d.samples, Date.now());
      finish(!cancelled && closesSheet(d.dy, d.maxDy, v, page?.clientHeight || innerHeight));
    }
    const onDone = () => end(false);
    const onCancel = () => end(true);

    const onStart = (e: TouchEvent) => {
      if (drag) end(true);
      if (busy || e.touches.length !== 1 || !matchMedia(PHONE).matches) return;
      const el = e.target instanceof Element ? e.target : null;
      if (!el || isTyping(el) || el.closest("input") || overPage()) return;
      const onBar = !!el.closest("header");
      if (!onBar && (body.current?.scrollTop ?? 0) > 1) return;
      const t = e.touches[0];
      drag = { el, x: t.clientX, y: t.clientY, dy: 0, maxDy: 0, lock: "", onBar, samples: [] };
      pushSample(drag.samples, t.clientY, Date.now());
      el.addEventListener("touchmove", onMove as EventListener, { passive: false });
      el.addEventListener("touchend", onDone, { passive: true });
      el.addEventListener("touchcancel", onCancel, { passive: true });
    };
    page.addEventListener("touchstart", onStart, { passive: true });
    return () => {
      page.removeEventListener("touchstart", onStart);
      if (drag) unbind(drag);
    };
  }, [root, body, enabled]);
}
