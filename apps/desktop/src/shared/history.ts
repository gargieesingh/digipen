import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useEffect, useState } from "react";

/** Must match the events in the Rust core's `history` module. */
export const HISTORY_APPLY_EVENT = "history-apply";
export const HISTORY_STATE_EVENT = "history-state";

export interface HistoryState {
  canUndo: boolean;
  canRedo: boolean;
}

export interface HistoryApply {
  operation: number;
  changeId: string;
  direction: "undo" | "redo";
}

export const undo = () => void invoke("undo");
export const redo = () => void invoke("redo");

/** Records a change made on this overlay in the global history. */
export function pushHistory(changeId: string, group?: string): void {
  void invoke("history_push", { changeId, group: group ?? null });
}

/** Whether undo/redo are currently possible, kept in sync with the core. */
export function useHistoryState(): HistoryState {
  const [state, setState] = useState<HistoryState>({ canUndo: false, canRedo: false });
  useEffect(() => {
    let active = true;
    const unlisten = listen<HistoryState>(HISTORY_STATE_EVENT, (e) => {
      if (active) setState(e.payload);
    });
    void invoke<HistoryState>("get_history_state").then((s) => {
      if (active && s) setState(s);
    });
    return () => {
      active = false;
      void unlisten.then((stop) => stop());
    };
  }, []);
  return state;
}
