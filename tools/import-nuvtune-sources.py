"""Prepare an authorized NuvTune playback export for the webOS service.

Usage: python tools/import-nuvtune-sources.py EXPORT.json OUTPUT.json

EXPORT.json is a list of objects with id, kind (pelicula or serie), title,
and year. Movies also have url and mime. Series have an episodes list with
season, episode, title (optional), url and mime. Supported media are HTTPS
MP4 and HLS. Install the output privately at /tmp/xuper-nuvtune-sources.json.
"""
import json
import re
import sys
from collections import defaultdict
from pathlib import Path
from urllib.parse import urlsplit


def stream(entry):
    address = entry["url"]
    target = urlsplit(address)
    if target.scheme != "https" or not target.hostname or target.username or target.password:
        raise ValueError("Cada fuente necesita una URL HTTPS sin credenciales incorporadas")
    mime = entry["mime"]
    if mime not in {"video/mp4", "application/x-mpegurl"}:
        raise ValueError("Formato de vídeo no admitido: use MP4 o HLS")
    return {"url": address, "mime": mime}


def positive_int(value):
    if type(value) is not int or value <= 0 or value > 99999:
        raise ValueError("Número de temporada o episodio inválido")
    return value


def convert(entries):
    details, sources = {}, {}
    for entry in entries:
        key = str(entry["id"])
        kind = entry["kind"]
        if not re.fullmatch(r"[0-9]+", key) or kind not in {"pelicula", "serie"}:
            raise ValueError("ID o tipo de título inválido")
        series = kind == "serie"
        root = f"nt-{'s' if series else 'm'}-{key}"
        if root in details:
            raise ValueError(f"ID duplicado: {root}")
        item = {"id": root, "title": entry["title"], "year": entry.get("year", ""),
                "type": "teleplay" if series else "movie", "portal": True}
        if not series:
            sources[root] = stream(entry)
            details[root] = {"item": item}
            continue
        grouped = defaultdict(list)
        for episode in entry["episodes"]:
            season = positive_int(episode["season"])
            number = positive_int(episode["episode"])
            episode_id = f"{root}-s{season}-e{number}"
            if episode_id in sources:
                raise ValueError(f"Episodio duplicado: {episode_id}")
            sources[episode_id] = stream(episode)
            grouped[season].append({"id": episode_id, "number": number,
                                    "title": episode.get("title") or f"Episodio {number}"})
        if not grouped:
            raise ValueError(f"Serie sin episodios: {root}")
        seasons = [{"id": f"{root}-s{number}", "number": number} for number in sorted(grouped)]
        for season in seasons:
            episodes = sorted(grouped[season["number"]], key=lambda episode: episode["number"])
            details[season["id"]] = {"item": dict(item, id=season["id"]),
                                      "seasons": seasons, "episodes": episodes}
        details[root] = details[seasons[0]["id"]]
    return {"details": details, "sources": sources}


if __name__ == "__main__":
    source, destination = map(Path, sys.argv[1:])
    data = convert(json.loads(source.read_text(encoding="utf-8-sig")))
    with destination.open("x", encoding="utf-8") as file:
        json.dump(data, file, ensure_ascii=False, separators=(",", ":"))
        file.write("\n")
    print(f"{len(data['sources'])} fuentes preparadas")
