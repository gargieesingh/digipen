"""Turns one folder of PNG frames into <name>.webp and a <name>-still.webp poster."""

import os
import sys
from pathlib import Path

from PIL import Image

folder, name = Path(sys.argv[1]), sys.argv[2]
frames, durations = [], []
paths = sorted((folder / name).glob("*.png"))
for path in paths:
    frame = Image.open(path).convert("RGB")
    # Hold an unchanged picture instead of storing it again.
    if frames and frame.tobytes() == frames[-1].tobytes():
        durations[-1] += 1
    else:
        frames.append(frame)
        durations.append(1)
film = folder / f"{name}.webp"
frames[0].save(
    film,
    save_all=True,
    append_images=frames[1:],
    duration=[round(n * 1000 / 15) for n in durations],
    loop=0,
    quality=72,
    method=4,
    kmin=60,
    kmax=120,
)
# The laser has faded by the end, so its poster comes from the middle of the film.
poster = Image.open(paths[len(paths) * 13 // 20 if name == "share" else -1]).convert("RGB")
poster.save(folder / f"{name}-still.webp", quality=84, method=6)
print(name, len(frames), "frames", os.path.getsize(film) // 1024, "KB", sum(durations) / 15, "s")
