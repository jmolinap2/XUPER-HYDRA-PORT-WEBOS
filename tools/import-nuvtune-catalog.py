"""Convert a NuvTune inventory export into metadata for webOS search."""
import csv
import json
import re
import sys
from pathlib import Path


def import_catalog(source, destination):
    rows = {}
    with source.open(encoding="utf-8-sig", newline="") as file:
        for entry in csv.DictReader(file):
            kind = entry["tipo"].strip()
            identifier = entry["id"].strip()
            title = entry["titulo"].strip()
            if kind not in {"pelicula", "serie"} or not identifier.isdecimal() or not title:
                continue
            date = entry["fecha"].strip()
            year = int(date[:4]) if re.match(r"^[1-2][0-9]{3}(?:-|$)", date) else 0
            poster_path = entry["imagen_tmdb"].strip()
            if not re.fullmatch(r"/[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp)", poster_path):
                poster_path = ""
            rows.setdefault((kind, identifier), [identifier, kind == "serie", title, year,
                                                  entry["otros_nombres"].strip(), poster_path])
    destination.write_text(json.dumps(list(rows.values()), ensure_ascii=False,
                                      separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{len(rows)} fichas importadas")


if __name__ == "__main__":
    import_catalog(Path(sys.argv[1]), Path(sys.argv[2]))
