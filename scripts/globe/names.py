# The names and borders on the globe, from Natural Earth (public domain):
#   python3 -I scripts/globe/names.py <sources> <out>
# names.json: countries, cities and seas as [name, latitude, longitude, rank]
# borders.bin: the lines, as app/explore/globe/Borders.tsx reads them
import json, math, os, struct, sys

SOURCES, OUT = sys.argv[1], sys.argv[2]
read = lambda name: json.load(open(f"{SOURCES}/{name}"))["features"]

# Written out, where Natural Earth shortens them.
WRITTEN = {
    "Dem. Rep. Congo": "DR Congo", "Dominican Rep.": "Dominican Republic", "Central African Rep.": "Central African Republic",
    "Eq. Guinea": "Equatorial Guinea", "Solomon Is.": "Solomon Islands", "Bosnia and Herz.": "Bosnia and Herzegovina",
    "S. Sudan": "South Sudan", "W. Sahara": "Western Sahara", "United States of America": "United States",
    "Falkland Is.": "Falkland Islands", "Marshall Is.": "Marshall Islands", "Cook Is.": "Cook Islands",
    "St. Vin. and Gren.": "St. Vincent", "Antigua and Barb.": "Antigua", "St. Kitts and Nevis": "St. Kitts",
    "Fr. Polynesia": "French Polynesia", "Faeroe Is.": "Faroe Islands", "Cabo Verde": "Cape Verde",
    "Czechia": "Czechia", "Turkey": "Türkiye",
}
SEAS = [
    ["pacific ocean", 5, -150, 0], ["pacific ocean", 12, 160, 0], ["pacific ocean", -35, -120, 0],
    ["atlantic ocean", 32, -42, 0], ["atlantic ocean", -22, -15, 0], ["indian ocean", -18, 80, 0],
    ["arctic ocean", 84, 0, 0], ["southern ocean", -62, 60, 0], ["southern ocean", -62, -120, 0],
    ["mediterranean sea", 34.8, 19, 1], ["caribbean sea", 14.8, -74.5, 1], ["gulf of mexico", 25, -90, 1],
    ["black sea", 43.3, 34.3, 1], ["red sea", 19.5, 38.8, 1], ["baltic sea", 56.5, 18.8, 1],
    ["north sea", 56, 3, 1], ["norwegian sea", 68, 2, 1], ["arabian sea", 15, 64, 1],
    ["bay of bengal", 14, 88, 1], ["south china sea", 13.5, 114.5, 1], ["philippine sea", 20, 132, 1],
    ["sea of japan", 39.8, 134.5, 1], ["sea of okhotsk", 54, 149, 1], ["bering sea", 58, -177, 1],
    ["gulf of alaska", 56.5, -145, 1], ["hudson bay", 59.5, -85.5, 1], ["labrador sea", 58, -53, 1],
    ["baffin bay", 73.5, -67, 1], ["tasman sea", -38, 161, 1], ["coral sea", -17, 153, 1],
    ["weddell sea", -72, -42, 1], ["ross sea", -75, -175, 1], ["caspian sea", 41.5, 50.5, 1],
    ["persian gulf", 27, 51.3, 1],
]

countries = []
for f in read("ne3/c.geojson"):
    p = f["properties"]
    code = p["ISO_A2_EH"] if p.get("ISO_A2_EH", "-99") != "-99" else p["ISO_A2"]
    if code == "-99" and p["NAME"] != "Kosovo": continue
    name = WRITTEN.get(p["NAME"], p["NAME"])
    if "." in name.replace("St.", "") or p["LABELRANK"] > 6: continue
    countries.append([name, round(p["LABEL_Y"], 1), round(p["LABEL_X"], 1), p["LABELRANK"]])
countries.sort(key=lambda c: c[3])

cities = []
for f in read("cities/c50.geojson"):
    p = f["properties"]
    if p["scalerank"] > 4: continue
    name = p["name"].replace(",  D.C.", "").replace("Bogota", "Bogotá")
    cities.append([name, round(p["latitude"], 2), round(p["longitude"], 2), p["scalerank"], p["pop_max"]])
cities.sort(key=lambda c: (c[3], -c[4]))

with open(f"{OUT}/names.json", "w") as f:
    json.dump({"countries": countries, "cities": [c[:4] for c in cities], "seas": SEAS}, f, separators=(",", ":"), ensure_ascii=False)


def simplify(points, tolerance):
    """Leaves out the points that hardly change a line (Douglas-Peucker)."""
    if len(points) < 3: return points
    (x0, y0), (x1, y1) = points[0], points[-1]
    dx, dy = x1 - x0, y1 - y0
    length = math.hypot(dx, dy)
    worst, at = 0, 0
    for i in range(1, len(points) - 1):
        x, y = points[i][0] - x0, points[i][1] - y0
        d = abs(dy * x - dx * y) / length if length else math.hypot(x, y)
        if d > worst: worst, at = d, i
    if worst < tolerance: return [points[0], points[-1]]
    return simplify(points[:at + 1], tolerance)[:-1] + simplify(points[at:], tolerance)


# Borders everybody agrees on, and the others (drawn as dashes).
agreed, others = [], []
for f in read("borders/b50.geojson"):
    kind = f["properties"].get("FEATURECLA") or f["properties"].get("featurecla")
    g = f["geometry"]
    for line in [g["coordinates"]] if g["type"] == "LineString" else g["coordinates"]:
        (agreed if kind.startswith("International") else others).append(simplify([p[:2] for p in line], 0.025))


def pack(lines):
    """Longitude and latitude in 1/180 degrees; -32768 ends a line."""
    out = []
    for line in lines:
        for lon, lat in line: out += [max(-32400, min(32400, round(lon * 180))), round(lat * 180)]
        out += [-32768, -32768]
    return out


a, b = pack(agreed), pack(others)
count = len(a) // 2
with open(f"{OUT}/borders.bin", "wb") as f:
    f.write(struct.pack(f"<{2 + len(a) + len(b)}h", count & 0x7FFF, count >> 15, *a, *b))
for name in ("names.json", "borders.bin"): print(name, os.path.getsize(f"{OUT}/{name}"), "bytes")
