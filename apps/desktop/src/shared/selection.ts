import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useEffect, useState } from "react";

/** Must match the events in the Rust core's `selection` module. */
export const SELECTION_CHANGED_EVENT = "selection-changed";

export const deleteSelection = () => void invoke("delete_selection");

/** Whether anything is selected on any monitor. */
export function useSelectionActive(): boolean {
  const [active, setActive] = useState(false);
  useEffect(() => {
    const unlisten = listen<boolean>(SELECTION_CHANGED_EVENT, (e) => setActive(e.payload));
    return () => void unlisten.then((stop) => stop());
  }, []);
  return active;
}
