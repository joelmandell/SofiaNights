"""Stack a vehicle's eight bearings into one sheet and measure its ground line.

    python3 tools/cars/atlas.py <frame-dir> <out.png> <cell>

Four cells across, two down: the sheet is a power of two so WebGL 1 can mipmap
it, which a car five pixels long at the far zoom needs. Prints a JSON line with
the cell size, the sheet size and the fraction of a cell that sits below the
wheels — the number the game places the sprite by.
"""
import json
import sys
from PIL import Image

COLS, ROWS = 4, 2


def build(src, out, cell):
    sheet = Image.new('RGBA', (cell * COLS, cell * ROWS), (0, 0, 0, 0))
    lowest = 0
    for d in range(COLS * ROWS):
        frame = Image.open('%s/d%02d.png' % (src, d))
        assert frame.size == (cell, cell), (frame.size, cell)
        sheet.paste(frame, ((d % COLS) * cell, (d // COLS) * cell))
        alpha = frame.split()[3].point(lambda p: 255 if p > 24 else 0)
        bbox = alpha.getbbox()
        if bbox:
            lowest = max(lowest, bbox[3])
    sheet.save(out, optimize=True)
    # how far up the cell the wheels stand, measured from the bottom edge —
    # the same sense as the crowd sheet's foot
    return {'cell': cell, 'sheet': list(sheet.size), 'foot': round((cell - lowest) / cell, 4)}


if __name__ == '__main__':
    print('ATLAS', json.dumps(build(sys.argv[1], sys.argv[2], int(sys.argv[3]))))
