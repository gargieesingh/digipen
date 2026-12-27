/** Single-surface history. The editor owns changes, this tracks only their order.
 * Windows and X11 continue to use Rust for cross-monitor transactions.
 */
export class LocalHistory {
  private readonly past: string[] = [];
  private readonly future: string[] = [];

  record(id: string) {
    this.future.length = 0;
    this.past.push(id);
    if (this.past.length > 25) this.past.shift();
  }

  undo(editor: { undo(id: string): boolean }) {
    const id = this.past.at(-1);
    if (id && editor.undo(id)) {
      this.past.pop();
      this.future.push(id);
    }
  }

  redo(editor: { redo(id: string): boolean }) {
    const id = this.future.at(-1);
    if (id && editor.redo(id)) {
      this.future.pop();
      this.past.push(id);
    }
  }
}
