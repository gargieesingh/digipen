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
  const previousEdge = useRef(vertical);
  const expanded = useRef<{ width: number; height: number } | null>(null);
  const last = useRef("");

  useLayoutEffect(() => {
    const node = bar.current;
    if (!node) return;
    const menu = popup.current;
    if (previousEdge.current !== vertical) {
      center.current = null;
      previousEdge.current = vertical;
    }
    if (mode !== "draw") drag.current = null;
    function finishDrag() {
      if (!drag.current) return;
      drag.current = null;
      layout();
    }
    function layout() {
      if (!node || !node.offsetWidth || !window.innerWidth || !window.innerHeight) return;
      const view = { width: window.innerWidth, height: window.innerHeight };
      const measured = size(node);
      if (!minimized) expanded.current = measured;
      const box = placeBar(
        view,
        expanded.current ?? measured,
        vertical,
        center.current,
        minimized ? measured : undefined,
      );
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
      const dragging = drag.current !== null;
      node.parentElement?.toggleAttribute("data-dragging", dragging);
      const payload = { viewportWidth: view.width, rects, dragging };
      const key = JSON.stringify(payload);
      if (last.current !== key) {
        last.current = key;
        void invoke("resize_toolbar", payload);
      }
    }
    refresh.current = layout;
    window.addEventListener("blur", finishDrag);
    const observer = new ResizeObserver(layout);
    observer.observe(node);
    if (menu) observer.observe(menu);
    window.addEventListener("resize", layout);
    layout();
    return () => {
      window.removeEventListener("blur", finishDrag);
      observer.disconnect();
      window.removeEventListener("resize", layout);
    };
  }, [vertical, minimized, panel, mode, hasSelection]);

  function release(e: PointerEvent<HTMLButtonElement>) {
    if (drag.current?.id !== e.pointerId) return;
    drag.current = null;
    refresh.current();
  }
  const grip = {
    onPointerDown(e: PointerEvent<HTMLButtonElement>) {
      if (e.button !== 0 || !bar.current || drag.current) return;
      const b = bar.current.getBoundingClientRect();
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = {
        id: e.pointerId,
        dx: b.left + b.width / 2 - e.clientX,
        dy: b.top + b.height / 2 - e.clientY,
      };
      refresh.current();
    },
    onPointerMove(e: PointerEvent<HTMLButtonElement>) {
      const current = drag.current;
      if (!current || current.id !== e.pointerId) return;
      center.current = { x: e.clientX + current.dx, y: e.clientY + current.dy };
      // While captured the webview can paint freely. Do not chase the
      // pointer with asynchronous native clipping updates.
      const node = bar.current;
      if (node && expanded.current) {
        position(
          node,
          placeBar(
            { width: window.innerWidth, height: window.innerHeight },
            expanded.current,
            vertical,
            center.current,
          ),
        );
      }
    },
    onPointerUp: release,
    onPointerCancel: release,
    onLostPointerCapture: release,
  };
  return { bar, popup, grip };
}
