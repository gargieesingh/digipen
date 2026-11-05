import { withDefaults, type ToolState } from "@digipen/ink-engine";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useCallback, useEffect, useState } from "react";
import { track } from "./telemetry";

/** Must match `tool_state::TOOL_STATE_EVENT` in the Rust core. */
export const TOOL_STATE_EVENT = "tool-state";

export type ToolStatePatch = Partial<Omit<ToolState, "widths">> & {
  widths?: Partial<ToolState["widths"]>;
};

/** Sends a partial update; the core merges it and broadcasts the full state to every window. */
export function updateToolState(patch: ToolStatePatch): void {
  if (patch.tool) track(`tool:${patch.tool}`);
  if (patch.shape) track(`shape:${patch.shape}`);
  void invoke("update_tool_state", { patch });
}

/**
 * The shared tool state, kept in sync with the core. The first window to start fills in any
 * keys the core does not have yet with the defaults.
 */
export function useToolState(): [ToolState, (patch: ToolStatePatch) => void] {
  const [state, setState] = useState<ToolState>(() => withDefaults(null));

  useEffect(() => {
    let active = true;
    const unlisten = listen<Partial<ToolState>>(TOOL_STATE_EVENT, (event) => {
      if (active) setState(withDefaults(event.payload));
    });
    void invoke<Partial<ToolState>>("get_tool_state").then((stored) => {
      if (!active) return;
      const complete = withDefaults(stored);
      setState(complete);
      // Fill in keys the core does not know yet so every window sees the same state.
      const missing = Object.fromEntries(
        Object.entries(complete).filter(([key]) => !(key in (stored ?? {}))),
      );
      if (Object.keys(missing).length > 0 || !stored?.widths) {
        updateToolState({ ...missing, widths: { ...complete.widths, ...stored?.widths } });
      }
    });
    return () => {
      active = false;
      void unlisten.then((stop) => stop());
    };
  }, []);

  const update = useCallback((patch: ToolStatePatch) => updateToolState(patch), []);
  return [state, update];
}
