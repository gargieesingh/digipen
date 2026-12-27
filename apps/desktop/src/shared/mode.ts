import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useEffect, useState } from "react";

/** Must match `mode_runtime::MODE_CHANGED_EVENT` and `Mode::as_str` in the Rust core. */
export const MODE_CHANGED_EVENT = "mode-changed";
export type Mode = "draw" | "pass-through" | "closed";

/** Current DigiPen mode, kept in sync with the Rust mode controller. */
export function useMode(): Mode {
  const [mode, setMode] = useState<Mode>("pass-through");
  useEffect(() => {
    let active = true;
    let changed = false;
    const unlisten = listen<Mode>(MODE_CHANGED_EVENT, (event) => {
      changed = true;
      if (active) setMode(event.payload);
    });
    // A window opened in draw mode (e.g. from the tray) missed the event, so ask once.
    void unlisten
      .then(() => invoke<Mode>("get_mode"))
      .then((current) => {
        if (active && !changed && current) setMode(current);
      });
    return () => {
      active = false;
      void unlisten.then((stop) => stop());
    };
  }, []);
  return mode;
}
