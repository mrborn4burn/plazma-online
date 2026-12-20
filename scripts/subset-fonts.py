"""Rebuild the checked-in WOFF2 assets from the versions in package-lock.json."""

from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont


root = Path(__file__).resolve().parents[1]
output = root / "src" / "fonts"
output.mkdir(exist_ok=True)

for family in ("inter", "manrope"):
    source = root / "node_modules" / "@fontsource-variable" / family / "files"
    # Product names, SKUs and search use Inter. Manrope is for Russian headings and totals.
    latin = range(0x20, 0x7F if family == "inter" else 0x41)
    punctuation = [0xA0, 0xAB, 0xB0, 0xB7, 0xBB, 0xD7, *range(0x2010, 0x2030), 0x2212]
    for name, part, chars in [
        ("ru", "cyrillic", [0x401, *range(0x410, 0x450), 0x451, 0x2116]),
        ("latin", "latin", [*latin, *punctuation]),
        ("rub", "latin-ext", [0x20BD]),
    ]:
        font = TTFont(source / f"{family}-{part}-wght-normal.woff2", recalcTimestamp=False)
        options = subset.Options()
        options.layout_features = ["ccmp", "kern", "locl", "liga", "calt", "tnum", "mark", "mkmk"]
        subsetter = subset.Subsetter(options=options)
        subsetter.populate(unicodes=chars)
        subsetter.subset(font)
        if family == "inter":
            instantiateVariableFont(font, {"wght": (400, 900)}, inplace=True)
        font.save(output / f"{family}-{name}.woff2")
