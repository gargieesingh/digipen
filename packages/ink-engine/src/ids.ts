let counter = 0;

/** A unique element id. */
export function newId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  counter += 1;
  return `el-${Date.now().toString(36)}-${counter}`;
}
