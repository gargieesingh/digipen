import { invoke } from "@tauri-apps/api/core";
import { useLayoutEffect, useRef, type PointerEvent } from "react";
import { placeBar, placePopup, type Point } from "./toolbarLayout";

function size(node: HTMLElement) {
  return { width: node.offsetWidth, height: node.offsetHeight };
}

function position(node: HTMLElement, box: ReturnType<typeof placeBar>) {
  node.style.setProperty("transform", `translate(${box.left}px,${box.top}px) scale(${box.scale})`);
  return {
    left: Math.floor(box.left) - 4,
    top: Math.floor(box.top) - 4,
    right: Math.ceil(box.left + box.width) + 4,
    bottom: Math.ceil(box.top + box.height) + 4,
  };
}

export function useToolbarLayout(
  vertical: boolean,
  minimized: boolean,
  panel: string | null,
  mode: string,
  hasSelection: boolean,
) {
  const bar = useRef<HTMLDivElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const center = useRef<Point | null>(null);
  const drag = useRef<{ id: number; dx: number; dy: number } | null>(null);
  const refresh = useRef(() => {});
  const previous = useRef({ vertical, minimized });
  const last = useRef("");

  useLayoutEffect(() => {
    const node = bar.current;
    if (!node) return;
    const menu = popup.current;
    if (previous.current.vertical !== vertical) center.current = null;
    if (previous.current.vertical !== vertical || previous.current.minimized !== minimized) {
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        node.firstElementChild?.animate(
          [
            { opacity: 0.3, transform: vertical ? "scaleY(0.72)" : "scaleX(0.72)" },
            { opacity: 1, transform: "scale(1)" },
          ],
          { duration: 190, easing: "cubic-bezier(.2,.8,.2,1)" },
        );
      }
      previous.current = { vertical, minimized };
    }

    function layout() {
      if (!node || !node.offsetWidth || !window.innerWidth || !window.innerHeight) return;
      const view = { width: window.innerWidth, height: window.innerHeight };
      const box = placeBar(view, size(node), vertical, center.current);
      const rects = [position(node, box)];
      const trigger = node.querySelector('[aria-expanded="true"]');
      if (menu && trigger && menu.offsetWidth) {
        const b = trigger.getBoundingClientRect();
        rects.push(
          position(
            menu,
            placePopup(view, size(menu), vertical, box, {
              x: b.left + b.width / 2,
              y: b.top + b.height / 2,
            }),
          ),
        );
      }
      const payload = { viewportWidth: view.width, rects };
      const key = JSON.stringify(payload);
      if (last.current !== key) {
        last.current = key;
        void invoke("resize_toolbar", payload);
      }
    }
    let frame = 0;
    refresh.current = () => {
      if (!frame)
        frame = requestAnimationFrame(() => {
          frame = 0;
          layout();
        });
    };
    const observer = new ResizeObserver(layout);
    observer.observe(node);
    if (menu) observer.observe(menu);
    window.addEventListener("resize", layout);
    layout();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", layout);
    };
  }, [vertical, minimized, panel, mode, hasSelection]);

  const grip = {
    onPointerDown(e: PointerEvent<HTMLButtonElement>) {
      if (e.button !== 0 || !bar.current) return;
      const b = bar.current.getBoundingClientRect();
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = {
        id: e.pointerId,
        dx: b.left + b.width / 2 - e.clientX,
        dy: b.top + b.height / 2 - e.clientY,
      };
    },
    onPointerMove(e: PointerEvent<HTMLButtonElement>) {
      const current = drag.current;
      if (!current || current.id !== e.pointerId) return;
      center.current = { x: e.clientX + current.dx, y: e.clientY + current.dy };
      refresh.current();
    },
    onLostPointerCapture() {
      drag.current = null;
    },
  };
  return { bar, popup, grip };
}
