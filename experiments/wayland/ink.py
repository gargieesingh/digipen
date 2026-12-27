"""Drawing state for the standalone Wayland experiment. No global input hooks."""
from collections import deque
from time import monotonic


class Stroke(list):
    def __init__(self, color, width):
        super().__init__()
        self.color = color
        self.width = width


class Ink:
    colors = ((0.95, 0.23, 0.14), (0.15, 0.52, 1), (1, 0.83, 0.1), (1, 1, 1), (0, 0, 0))
    widths = (2, 4, 7, 10, 14)

    def __init__(self):
        self.strokes = []
        self.history = deque(maxlen=25)
        self.color = 0
        self.width = 1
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

    def clear(self):
        if self.strokes:
            self.history.append(self.strokes)
            self.strokes = []
        self.current = None

    def undo(self):
        self.current = None
        if self.history:
            cleared = self.history.pop()
            if cleared is None:
                self.strokes.pop()
            else:
                self.strokes = cleared

    def point(self, x, y, start=False):
        if self.deadline is None:
            return
        if start:
            self.current = Stroke(self.colors[self.color], self.widths[self.width])
            self.history.append(None)  # One added stroke, no snapshot needed.
            self.strokes.append(self.current)
        if self.current is not None:
            self.current.append((x, y))
