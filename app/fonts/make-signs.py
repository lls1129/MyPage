"""Draws signs.woff2: the little signs in the site's texts (✦ ✿ → ✎ ↻ …).

Every device has its own shapes for these (on an iPhone the star is a dot), or
none at all. So the site brings its own, drawn like the line icons in
app/components/Icon.tsx: in a square of 24, with round ends.

To add or change one: edit SIGNS, then

    python3 -m venv /tmp/signs
    /tmp/signs/bin/pip install fonttools brotli skia-pathops
    /tmp/signs/bin/python app/fonts/make-signs.py

It prints the `unicode-range` that belongs in app/layout.tsx. A test finds
signs that are used on the site but missing here.
"""

import math
from pathlib import Path as File

from fontTools.fontBuilder import FontBuilder
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.svgLib.path import parse_path
from pathops import LineCap, LineJoin, Path, PathOp, op

LINE = 1.9  # how thick the lines are, of 24
SCALE = 46  # font units (of 1000) per step of the square
MIDDLE = 345  # how high above the writing line the middle of the square sits
BESIDE = 1.1  # room on both sides
FINE = 100  # everything is worked out this much larger, or curves get lumpy


def shape(d):
    path = Path()
    parse_path(d, TransformPen(path.getPen(glyphSet=None), (FINE, 0, 0, FINE, 0, 0)))
    return path


def edge(path, width=LINE):
    """The line around a shape."""
    path = Path(path)
    path.stroke(width * FINE, LineCap.ROUND_CAP, LineJoin.ROUND_JOIN, 4)
    path.convertConicsToQuads()
    path.simplify()
    return path


def line(d, width=LINE):
    return edge(shape(d), width)


def both(*paths, how=PathOp.UNION):
    first, *others = paths
    for other in others:
        first = op(first, other, how)
    return first


def without(path, hole):
    return both(path, hole, how=PathOp.DIFFERENCE)


def solid(d, rounding=1.2):
    """Filled, with soft corners."""
    return both(shape(d), line(d, rounding))


def circle(x, y, r):
    return f"M{x - r} {y}a{r} {r} 0 1 0 {2 * r} 0 {r} {r} 0 1 0 {-2 * r} 0Z"


def around(n, r, start=-90.0, middle=(12, 12)):
    """n points on a circle."""
    for i in range(n):
        a = math.radians(start + 360 * i / n)
        yield middle[0] + r * math.cos(a), middle[1] + r * math.sin(a)


def rays(n, near, far, start=-90.0):
    return "".join(f"M{x} {y}L{u} {v}" for (x, y), (u, v) in zip(around(n, near, start), around(n, far, start)))


def star(outer, inner, middle=(12, 12.7)):
    points = [p for pair in zip(around(5, outer, -90, middle), around(5, inner, -54, middle)) for p in pair]
    return "M" + "L".join(f"{x} {y}" for x, y in points) + "Z"


def spark(r, waist=0.2):
    """The star of the drawings: four long points."""
    w = r * waist
    tips = [(12, 12 - r), (12 + r, 12), (12, 12 + r), (12 - r, 12)]
    turns = [(12 + w, 12 - w), (12 + w, 12 + w), (12 - w, 12 + w), (12 - w, 12 - w)]
    return f"M{tips[0][0]} {tips[0][1]}" + "".join(
        f"Q{turns[i][0]} {turns[i][1]} {tips[(i + 1) % 4][0]} {tips[(i + 1) % 4][1]}" for i in range(4)
    ) + "Z"


def flower(n, far, r):
    """Round petals around a middle."""
    return both(shape(circle(12, 12, far)), *(shape(circle(x, y, r)) for x, y in around(n, far)))


HEART = "M12 19.6C5.9 15 3.4 12 3.4 8.8 3.4 6.300 5.300 4.500 7.600 4.500c1.900 0 3.500 1.100 4.400 2.900.9-1.800 2.500-2.900 4.400-2.900 2.300 0 4.200 1.800 4.200 4.300 0 3.200-2.500 6.200-8.600 10.800Z"
MOON = "M19.600 14.300A8 8 0 0 1 9.700 4.400a8 8 0 1 0 9.900 9.900Z"
CLOUD = "M7.300 18.500a4.300 4.300 0 0 1-.7-8.540A5.700 5.700 0 0 1 17.500 9.700 4.450 4.450 0 0 1 17 18.500Z"
UNDO = "M20.200 17A8.100 8.100 0 0 0 4.900 12.700M4.300 7.200v5.800h5.800"
AGAIN = "M4.600 13A7.500 7.500 0 1 0 7 6.600L4.600 9M4.600 4.400V9H9.200"


def mirrored(d):
    path = shape(d)
    flipped = Path()
    path.draw(TransformPen(flipped.getPen(glyphSet=None), (-1, 0, 0, 1, 24 * FINE, 0)))
    return edge(flipped)


SIGNS = {
    # where to go
    "←": line("M20 12H4M10 6 4 12l6 6"),
    "→": line("M4 12h16M14 6l6 6-6 6"),
    "↑": line("M12 20V4M6 10l6-6 6 6"),
    "↓": line("M12 4v16M6 14l6 6 6-6"),
    "↔": line("M3.500 12h17M8 7.500 3.500 12 8 16.500M16 7.500l4.500 4.500-4.500 4.500"),
    "↗": line("M6 18 18 6M8.500 6H18v9.500"),
    "↵": line("M19 5v5.500a3.500 3.500 0 0 1-3.500 3.500H5M9.500 9.500 5 14l4.500 4.500"),
    "↶": line(UNDO),
    "↷": mirrored(UNDO),
    "↺": line(AGAIN),
    "↻": mirrored(AGAIN),
    "⇄": line("M4 7.800h15.500M15.700 4l3.800 3.800-3.800 3.800M20 16.200H4.500M8.300 12.400l-3.800 3.800L8.300 20"),
    "⤓": line("M12 3.500v11.500M7 10.300l5 5 5-5M5 20h14"),
    "⤢": line("M5.500 18.500l13-13M12.300 5.500h6.200v6.200M5.500 12.300v6.200h6.200"),
    "▶": solid("M8.200 5.800v12.400L18.200 12Z", 2.2),
    "▸": solid("M10 8.600v6.800L15 12Z", 1.8),
    "▾": solid("M8.600 10h6.800L12 15Z", 1.8),
    "❚": line("M12 6.700v10.600", 3.6),
    # what to do
    "✎": line("M4.500 19.500l1-4.200L16 4.800a1.900 1.900 0 0 1 2.700 0l.5.500a1.900 1.900 0 0 1 0 2.700L8.700 18.500ZM14 7l3 3"),
    "✓": line("M4.800 12.800l4.700 4.700L19.200 7", 2.1),
    "✕": line("M6.300 6.300l11.400 11.400M17.700 6.300 6.300 17.700"),
    "✂": both(line("M8.700 8.200 19.500 17.500M8.700 15.800 19.500 6.500"), line(circle(6.6, 6.4, 2.6)), line(circle(6.6, 17.6, 2.6))),
    "✥": line("M12 3.500v17M3.500 12h17M9.200 6.300 12 3.500l2.800 2.800M9.200 17.700l2.800 2.800 2.800-2.800M6.300 9.200 3.500 12l2.800 2.800M17.700 9.200l2.800 2.800-2.800 2.800"),
    "⌕": line(circle(10.4, 10.4, 6.2) + "M15 15l5.200 5.200"),
    "⌘": line("M9 9V6.500A2.500 2.500 0 1 0 6.500 9H17.500A2.500 2.500 0 1 0 15 6.500V17.500A2.500 2.500 0 1 0 17.500 15H6.500A2.500 2.500 0 1 0 9 17.500Z", 1.7),
    "⧉": line("M11 9h7.500a2 2 0 0 1 2 2v7.500a2 2 0 0 1-2 2H11a2 2 0 0 1-2-2V11a2 2 0 0 1 2-2ZM15 9V5.500a2 2 0 0 0-2-2H5.500a2 2 0 0 0-2 2V13a2 2 0 0 0 2 2H9"),
    "☰": line("M4.500 6.500h15M4.500 12h15M4.500 17.500h15"),
    "⚙": both(line(circle(12, 12, 4.7), 3.1), line(rays(8, 6.4, 8.2, -90), 2.9)),
    # shapes
    "○": line(circle(12, 12, 6.8)),
    "●": shape(circle(12, 12, 7.6)),
    "◐": both(line(circle(12, 12, 6.8)), shape("M12 5.200a6.800 6.800 0 0 0 0 13.600Z")),
    "◉": both(line(circle(12, 12, 7.4)), shape(circle(12, 12, 3.7))),
    "◎": both(line(circle(12, 12, 7.6)), line(circle(12, 12, 3.3))),
    "◍": line(circle(12, 12, 7.6) + "M4.400 12h15.200M12 4.400c-4 4-4 11.200 0 15.200M12 4.400c4 4 4 11.200 0 15.200", 1.7),
    "◆": solid("M12 5 19 12 12 19 5 12Z", 1.8),
    "▢": line("M8 5h8a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3Z"),
    "☐": line("M7.700 5.500h8.600a2.200 2.200 0 0 1 2.200 2.200v8.600a2.200 2.200 0 0 1-2.200 2.200H7.700a2.200 2.200 0 0 1-2.200-2.200V7.700a2.200 2.200 0 0 1 2.200-2.200Z"),
    "★": solid(star(8.4, 3.9), 1.7),
    "☆": line(star(8.6, 4.0), 1.8),
    "♡": line(HEART),
    "♥": solid(HEART, LINE),
    "❤": solid(HEART, LINE),
    # sky and garden
    "✦": solid(spark(7.6), 1.3),
    "✧": line(spark(8.0, 0.26), 1.6),
    "✺": line(rays(12, 4.1, 8.2), 1.6),
    "☀": both(shape(circle(12, 12, 4.3)), line(rays(8, 7.6, 9.4))),
    "☁": solid(CLOUD, 0.8),
    "☾": solid(MOON, 1.2),
    "☯": both(
        line(circle(12, 12, 7.8), 1.6),
        without(shape("M12 4.200a3.900 3.900 0 0 1 0 7.800 3.900 3.900 0 0 0 0 7.800A7.800 7.800 0 0 1 12 4.200Z"), shape(circle(12, 8.1, 1.25))),
        shape(circle(12, 15.9, 1.25)),
    ),
    "✿": without(flower(5, 4.9, 3.3), shape(circle(12, 12, 1.9))),
    "❀": both(edge(flower(5, 4.7, 3.05), 1.7), shape(circle(12, 12, 1.8))),
    "❁": both(edge(flower(8, 6, 2.35), 1.6), shape(circle(12, 12, 2.4))),
    "❄": line("M12 3.500v17M4.600 7.800l14.800 8.400M4.600 16.200l14.800-8.400M9.700 5.200 12 7.300l2.300-2.100M9.700 18.800l2.300-2.100 2.300 2.100", 1.7),
    "✈": solid("M20.300 12c0 .8-.8 1.300-1.900 1.300h-4.700l-4.300 6.500H7.900l2.200-6.500H6.300l-1.700 2.100H3.500l.9-3.400-.9-3.400h1.100l1.700 2.100h3.800L7.900 4.200h1.500l4.300 6.500h4.700c1.100 0 1.900.5 1.900 1.300Z", 0.9),
}


def glyph(path):
    """From the square (top left, y down) to the font (on the line, y up)."""
    path.convertConicsToQuads()
    path.simplify()
    left, _, right, _ = path.bounds
    pen = TTGlyphPen(None)
    size = SCALE / FINE
    path.draw(TransformPen(Cu2QuPen(pen, max_err=0.8, reverse_direction=False), (size, 0, 0, -size, BESIDE * SCALE - left * size, 12 * SCALE + MIDDLE)))
    return pen.glyph(), round((right - left) * size + 2 * BESIDE * SCALE)


def main():
    names = {sign: f"u{ord(sign):04X}" for sign in SIGNS}
    glyphs, widths = {".notdef": TTGlyphPen(None).glyph()}, {".notdef": 500}
    for sign, path in SIGNS.items():
        glyphs[names[sign]], widths[names[sign]] = glyph(path)

    font = FontBuilder(1000, isTTF=True)
    font.setupGlyphOrder(list(glyphs))
    font.setupCharacterMap({ord(sign): name for sign, name in names.items()})
    font.setupGlyf(glyphs)
    table = font.font["glyf"]
    font.setupHorizontalMetrics({name: (width, getattr(table[name], "xMin", 0) or 0) for name, width in widths.items()})
    # As tall as Quicksand, so that a sign never makes a line taller.
    font.setupHorizontalHeader(ascent=1000, descent=-250)
    font.setupOS2(sTypoAscender=1000, sTypoDescender=-250, sTypoLineGap=0, usWinAscent=1000, usWinDescent=250, sxHeight=503, sCapHeight=700)
    font.setupNameTable({"familyName": "My World Signs", "styleName": "Regular"})
    font.setupPost()
    font.updateHead(created=3849984000, modified=3849984000)  # the same file every time
    font.font.recalcTimestamp = False
    font.font.flavor = "woff2"
    file = File(__file__).with_name("signs.woff2")
    font.save(file)

    codes = sorted(map(ord, SIGNS))
    runs = []
    for c in codes:
        if runs and runs[-1][1] == c - 1:
            runs[-1][1] = c
        else:
            runs.append([c, c])
    print(f"{file.name}: {len(SIGNS)} signs, {file.stat().st_size} bytes")
    print(", ".join(f"U+{a:04X}" + (f"-{b:04X}" if b > a else "") for a, b in runs))


if __name__ == "__main__":
    main()
