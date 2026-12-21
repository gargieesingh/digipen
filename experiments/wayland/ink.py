"""Drawing state for the standalone Wayland experiment. No global input hooks."""
from time import monotonic


class Ink:
    def __init__(self):
        self.strokes = []
        self.deadline = None
        self.current = None

    def toggle(self):
        if self.deadline is None:
            self.deadline = monotonic() + 30
        else:
            self.release()

    def release(self):
        self.current = self.deadline = None

    def expire(self):
        if self.deadline is not None and monotonic() >= self.deadline:
            self.release()
            return True
        return False

    def point(self, x, y, start=False):
        if self.deadline is None:
            return
        if start:
            self.current = []
            self.strokes.append(self.current)
        if self.current is not None:
            self.current.append((x, y))
