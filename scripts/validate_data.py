#!/usr/bin/env python3
"""Validate data/events.json before publishing to GitHub Pages.

Checks: schema, required fields for verified records, normalized
location+date+time duplicates, Israeli phone-number patterns (URLs stripped
first so post IDs don't false-positive), coordinate sanity, and counts.
Exits nonzero on any failure. Stdlib only; runs in well under a minute.
"""
import json
import re
import sys
from collections import Counter
from pathlib import Path

PATH = Path(__file__).resolve().parent.parent / "data" / "events.json"

# Israeli phone: +972-5X-XXX-XXXX / 05X-XXXXXXX / 0X-XXXXXXX, not embedded in
# a longer alphanumeric token (e.g. a Facebook post id inside a URL).
PHONE = re.compile(
    r"(?<![0-9A-Za-z])(?:\+972[-\s]?|0)(?:5\d|[2-489])[-\s]?\d{3}[-\s]?\d{4}(?![0-9A-Za-z])"
)
URL = re.compile(r"https?://\S+")
TIME = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")
DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
GENERIC = {"צומת", "מרכז", "מחלף", "ליד", "רחבת", "גשר", "פינת"}


def normalize(location: str) -> str:
    words = re.sub(r"[^\w\s]", " ", location).split()
    return " ".join(w for w in words if w not in GENERIC)


def main() -> int:
    doc = json.loads(PATH.read_text(encoding="utf-8"))
    events = doc.get("events")
    errors = []
    if not isinstance(events, list) or not events:
        print("FAIL: events must be a non-empty list")
        return 1
    if not doc.get("generated_at"):
        errors.append("missing generated_at")

    seen = {}
    for i, e in enumerate(events):
        where = f"event[{i}] {e.get('date')} {e.get('location')!r}"
        for field in ("date", "location", "city", "organizer", "status",
                      "confidence", "verification", "sourceUrl"):
            if not e.get(field):
                errors.append(f"{where}: missing {field}")
        if e.get("date") and not DATE.match(e["date"]):
            errors.append(f"{where}: bad date")
        if e.get("time") is not None and not TIME.match(str(e["time"])):
            errors.append(f"{where}: bad time {e.get('time')!r}")
        if e.get("verification") not in ("verified", "unverified"):
            errors.append(f"{where}: bad verification {e.get('verification')!r}")
        # A verified record needs a start time, or at least a time label
        # (e.g. a documented evening event published at 21:25).
        if e.get("verification") == "verified" and not (e.get("time") or e.get("timeLabel")):
            errors.append(f"{where}: verified record without a time")
        if not str(e.get("sourceUrl", "")).startswith("http"):
            errors.append(f"{where}: sourceUrl is not a URL")
        lat, lng = e.get("lat"), e.get("lng")
        if (lat is None) != (lng is None):
            errors.append(f"{where}: lat/lng must both be set or both null")
        if lat is not None and not (29.0 <= lat <= 34.0 and 34.0 <= lng <= 36.5):
            errors.append(f"{where}: coordinates outside Israel bounding box")
        # No phone numbers anywhere in public text fields.
        for field in ("location", "city", "organizer", "note", "timeLabel"):
            text = URL.sub("", str(e.get(field) or ""))
            if PHONE.search(text):
                errors.append(f"{where}: phone-like pattern in {field}")
        dup_key = (normalize(str(e.get("location", ""))), e.get("date"), e.get("time"))
        if dup_key in seen:
            errors.append(f"{where}: duplicate of event[{seen[dup_key]}] "
                          f"(normalized location+date+time)")
        seen[dup_key] = i

    by_date = dict(sorted(Counter(e["date"] for e in events).items()))
    unverified = sum(1 for e in events if e.get("verification") == "unverified")
    no_coords = sum(1 for e in events if e.get("lat") is None)
    print(f"total={len(events)} byDate={by_date} unverified={unverified} "
          f"withoutCoordinates={no_coords}")
    counts = doc.get("counts") or {}
    if counts.get("total") != len(events) or counts.get("byDate") != by_date:
        errors.append(f"counts block {counts} does not match data")

    if errors:
        print("FAIL:")
        for err in errors:
            print(" -", err)
        return 1
    print("OK: data/events.json is valid for publication")
    return 0


if __name__ == "__main__":
    sys.exit(main())
