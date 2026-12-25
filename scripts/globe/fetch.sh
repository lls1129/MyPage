#!/bin/bash
# Fetches everything the globe is made from (about 130 MB) into a folder:
#   bash scripts/globe/fetch.sh <sources folder>
set -u
D="$1"
UA="personal-website/1.0"
get() { # folder/file address
  mkdir -p "$D/$(dirname "$1")"
  curl -sS -L -m 600 --retry 2 -A "$UA" -o "$D/$1" -w "%{http_code} %{size_download} $1\n" "$2"
}

# NASA GIBS: Blue Marble (land + sea floor) in eight pieces, and Black Marble.
WMS="https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.1.1&SRS=EPSG:4326&STYLES=&FORMAT=image/jpeg"
for row in 0 1; do for col in 0 1 2 3; do
  west=$((-180 + col * 90)); south=$((-row * 90))
  get "tiles8k/t$col$row.jpg" "$WMS&LAYERS=BlueMarble_ShadedRelief_Bathymetry&WIDTH=2048&HEIGHT=2048&BBOX=$west,$south,$((west + 90)),$((south + 90))"
done; done
get gibs-night/night4k.jpg "$WMS&LAYERS=VIIRS_Black_Marble&TIME=2016-01-01&WIDTH=4096&HEIGHT=2048&BBOX=-180,-90,180,90"

# NASA Blue Marble clouds. NASA's own copy isn't always there; the Internet Archive has it.
get cloud8k/c.tif "https://web.archive.org/web/2022id_/https://eoimages.gsfc.nasa.gov/images/imagerecords/57000/57747/cloud_combined_8192.tif"

# NASA's Scientific Visualization Studio: the Moon (4720) and the Milky Way (4851).
SVS="https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000"
get moon1/m.tif "$SVS/a004700/a004720/lroc_color_poles_4k.tif"
get moonheight/ldem16.tif "$SVS/a004700/a004720/ldem_16_uint.tif"
get mw2/a.exr "$SVS/a004800/a004851/milkyway_2020_4k.exr"

# Yale Bright Star Catalogue, 5th edition, and d3-celestial's constellation lines.
get bsc/bsc5b.dat.gz "http://tdc-www.harvard.edu/catalogs/bsc5.dat.gz"
get lines/lines.json "https://raw.githubusercontent.com/ofrohn/d3-celestial/master/data/constellations.lines.json"

# Natural Earth: countries, cities, borders.
NE="https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson"
get ne3/c.geojson "$NE/ne_50m_admin_0_countries.geojson"
get cities/c50.geojson "$NE/ne_50m_populated_places_simple.geojson"
get borders/b50.geojson "$NE/ne_50m_admin_0_boundary_lines_land.geojson"
