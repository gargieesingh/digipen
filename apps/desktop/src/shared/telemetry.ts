import { invoke } from "@tauri-apps/api/core";

/**
 * Counts one use of a feature, e.g. "tool:pen". The core ignores it while telemetry is off.
 * Only these names are ever sent — never drawings, text or keystrokes.
 */
export function track(name: string): void {
  void invoke("track_usage", { name }).catch(() => {});
}

/** Reports unhandled errors in this window (the core drops them while telemetry is off). */
export function installErrorReporting(): void {
  const report = (message: string) => void invoke("report_error", { message }).catch(() => {});
  window.addEventListener("error", (e) => {
    report(`${e.message} at ${e.filename}:${e.lineno}:${e.colno}`);
  });
  window.addEventListener("unhandledrejection", (e) => {
    const reason: unknown = e.reason;
    report(
      `Unhandled rejection: ${reason instanceof Error ? (reason.stack ?? reason.message) : String(reason)}`,
    );
  });
}
