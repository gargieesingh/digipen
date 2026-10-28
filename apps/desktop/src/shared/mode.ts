import { listen } from "@tauri-apps/api/event";
import { useEffect, useState } from "react";

/** Must match `mode_runtime::MODE_CHANGED_EVENT` and `Mode::as_str` in the Rust core. */
export const MODE_CHANGED_EVENT = "mode-changed";
export type Mode = "draw" | "pass-through";

/** Current DigiPen mode, kept in sync with the Rust mode controller. */
export function useMode(): Mode {
  const [mode, setMode] = useState<Mode>("pass-through");
  useEffect(() => {
    const unlisten = listen<Mode>(MODE_CHANGED_EVENT, (event) => setMode(event.payload));
    return () => {
      void unlisten.then((stop) => stop());
    };
  }, []);
  return mode;
}
