#!/usr/bin/env python3
"""Split the licensed CNS11643 TW-Kai into renamed, OFL-covered WOFF2 subsets.
Download https://data.cns11643.gov.tw/opendata/Fonts_Kai.zip and extract TW-Kai.ttf
under .font-staging/cns-kai-original/ before running. Requires fontTools[woff].
Glyph outlines are not altered. All BMP mappings in the original are preserved.
"""
from pathlib import Path
from hashlib import sha256
from io import BytesIO
from fontTools.ttLib import TTFont
from fontTools import subset

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / ".font-staging/cns-kai-original/TW-Kai.ttf"
TARGET = ROOT / "client/public/fonts"
CSS = ROOT / "client/src/features/portal/prayerKai.css"
CHUNK = 256


def ranges(codes):
    output = []
    first = last = codes[0]
    for code in codes[1:]:
        if code == last + 1:
            last = code
        else:
            output.append(f"U+{first:X}-{last:X}" if first != last else f"U+{first:X}")
            first = last = code
    output.append(f"U+{first:X}-{last:X}" if first != last else f"U+{first:X}")
    return ",".join(output)


def main():
    TARGET.mkdir(parents=True, exist_ok=True)
    original = TTFont(SOURCE, lazy=True, recalcTimestamp=False)
    codes = sorted(original.getBestCmap())
    original.close()
    definitions = ["/* CNS11643 TW-Kai-derived glyph subsets. OFL-1.1; see /fonts/prayer-kai.LICENSE.txt. */"]
    total_bytes = 0
    chunk_count = (len(codes) + CHUNK - 1) // CHUNK
    for index, start in enumerate(range(0, len(codes), CHUNK)):
        group = codes[start:start + CHUNK]
        font = TTFont(SOURCE, recalcTimestamp=False)
        options = subset.Options()
        options.layout_features = ["*"]
        options.name_IDs = ["*"]
        options.name_languages = ["*"]
        worker = subset.Subsetter(options=options)
        worker.populate(unicodes=group)
        worker.subset(font)
        for record in font["name"].names:
            names = {1: "Prayer Card Kai", 2: "Regular", 3: f"PrayerCardKai-{index:03d}", 4: "Prayer Card Kai", 6: f"PrayerCardKai-{index:03d}", 16: "Prayer Card Kai", 17: "Regular"}
            if record.nameID in names:
                record.string = names[record.nameID].encode(record.getEncoding())
        font.flavor = "woff2"
        output = BytesIO()
        font.save(output)
        raw = output.getvalue()
        font.close()
        checksum = sha256(raw).hexdigest()[:12]
        filename = f"prayer-kai-{index:03d}-{checksum}.woff2"
        (TARGET / filename).write_bytes(raw)
        total_bytes += len(raw)
        definitions.append(f'@font-face {{ font-family: "Prayer Card Kai"; src: url("/fonts/{filename}") format("woff2"); font-style: normal; font-weight: 400; font-display: block; unicode-range: {ranges(group)}; }}')
        if index % 12 == 0 or index + 1 == chunk_count:
            print(f"Kai subsets {index + 1}/{chunk_count}; current={len(raw)} bytes", flush=True)
    CSS.write_text("\n".join(definitions) + "\n", encoding="utf-8")
    print(f"Completed {chunk_count} subsets, {len(codes)} Unicode mappings, {total_bytes} bytes total; CSS={CSS}", flush=True)


if __name__ == "__main__":
    main()
