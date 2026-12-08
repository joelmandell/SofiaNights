"""Stack a variant's rendered frames into one sprite sheet.

    python3 tools/peds/atlas.py <frame-dir> <out.png>

Eight columns of walk frames, eight rows of viewing directions. The sheet is
a power of two (1024x2048) because WebGL 1 only mipmaps power-of-two textures,
and the crowd is drawn small enough to need mipmaps.
"""
import sys
from PIL import Image

CW, CH = 128, 192          # one rendered frame
CELL_W, CELL_H = 128, 256  # the cell it sits in, with room to spare
COLS, ROWS = 8, 8


def build(src, out):
    sheet = Image.new('RGBA', (CW * COLS, CELL_H * ROWS), (0, 0, 0, 0))
    for d in range(ROWS):
        for f in range(COLS):
            frame = Image.open('%s/d%02d_f%02d.png' % (src, d, f))
            sheet.paste(frame, (f * CW, d * CELL_H))
    sheet.save(out, optimize=True)
    return sheet.size


if __name__ == '__main__':
    print('ATLAS', build(sys.argv[1], sys.argv[2]), sys.argv[2])
