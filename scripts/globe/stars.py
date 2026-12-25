# The stars, the constellations and their names:
#   python3 -I scripts/globe/stars.py <sources> <out>
# stars.bin: every star up to magnitude 5.5, brightest first, 6 bytes each
# sky.json:  names of bright stars (by their place in stars.bin) and the
#            constellations as [id, name, meaning, middle, lines]
import gzip, json, math, os, struct, sys

SOURCES, OUT = sys.argv[1], sys.argv[2]


def table(text):
    return [entry.split(" ", 1) for entry in text.replace("\n", "").split("|")]


# Number in the Bright Star Catalogue, its designation there (to check), its name.
STARS = table("""
2491 Alp CMa sirius|2326 Alp Car canopus|5340 Alp Boo arcturus|5459 Alp1Cen rigil kentaurus|7001 Alp Lyr vega|1708 Alp Aur capella|1713 Bet Ori rigel|
2943 Alp CMi procyon|472 Alp Eri achernar|2061 Alp Ori betelgeuse|5267 Bet Cen hadar|7557 Alp Aql altair|4730 Alp1Cru acrux|1457 Alp Tau aldebaran|
6134 Alp Sco antares|5056 Alp Vir spica|2990 Bet Gem pollux|8728 Alp PsA fomalhaut|7924 Alp Cyg deneb|4853 Bet Cru mimosa|3982 Alp Leo regulus|
2618 Eps CMa adhara|2891 Alp Gem castor|6527 Lam Sco shaula|4763 Gam Cru gacrux|1790 Gam Ori bellatrix|1791 Bet Tau elnath|3685 Bet Car miaplacidus|
1903 Eps Ori alnilam|8425 Alp Gru alnair|1948 Zet Ori alnitak|4905 Eps UMa alioth|4301 Alp UMa dubhe|1017 Alp Per mirfak|2693 Del CMa wezen|
6879 Eps Sgr kaus australis|3307 Eps Car avior|5191 Eta UMa alkaid|6553 The Sco sargas|2088 Bet Aur menkalinan|6217 Alp TrA atria|2421 Gam Gem alhena|
7790 Alp Pav peacock|2294 Bet CMa mirzam|3748 Alp Hya alphard|424 Alp UMi polaris|617 Alp Ari hamal|188 Bet Cet diphda|5054 Zet UMa mizar|
7121 Sig Sgr nunki|5288 The Cen menkent|337 Bet And mirach|15 Alp And alpheratz|6556 Alp Oph rasalhague|5563 Bet UMi kochab|2004 Kap Ori saiph|
4534 Bet Leo denebola|936 Bet Per algol|3634 Lam Vel suhail|5793 Alp CrB alphecca|1852 Del Ori mintaka|7796 Gam Cyg sadr|6705 Gam Dra eltanin|
168 Alp Cas schedar|3165 Zet Pup naos|603 Gam1And almach|21 Bet Cas caph|5506 Eps Boo izar|5953 Del Sco dschubba|4295 Bet UMa merak|99 Alp Phe ankaa|
8308 Eps Peg enif|8775 Bet Peg scheat|6378 Eta Oph sabik|4554 Gam UMa phecda|2827 Eta CMa aludra|8781 Alp Peg markab|7417 Bet1Cyg albireo|
1165 Eta Tau alcyone|5291 Alp Dra thuban|4660 Del UMa megrez|4932 Eps Vir vindemiatrix|4057 Gam1Leo algieba|5685 Bet Lib zubeneschamali|
5531 Alp2Lib zubenelgenubi|5854 Alp Ser unukalhai|553 Bet Ari sheratan|8322 Del Cap deneb algedi|8232 Bet Aqr sadalsuud|8414 Alp Aqr sadalmelik|
5984 Bet1Sco acrab|39 Gam Peg algenib|6410 Del Her sarin|4915 Alp2CVn cor caroli|681 Omi Cet mira
""")
FIGURES = dict(table("""
And andromeda|Ant antlia|Aps apus|Aqr aquarius|Aql aquila|Ara ara|Ari aries|Aur auriga|Boo boötes|Cae caelum|Cam camelopardalis|Cnc cancer|
CVn canes venatici|CMa canis major|CMi canis minor|Cap capricornus|Car carina|Cas cassiopeia|Cen centaurus|Cep cepheus|Cet cetus|Cha chamaeleon|
Cir circinus|Col columba|Com coma berenices|CrA corona australis|CrB corona borealis|Crv corvus|Crt crater|Cru crux|Cyg cygnus|Del delphinus|
Dor dorado|Dra draco|Equ equuleus|Eri eridanus|For fornax|Gem gemini|Gru grus|Her hercules|Hor horologium|Hya hydra|Hyi hydrus|Ind indus|Lac lacerta|
Leo leo|LMi leo minor|Lep lepus|Lib libra|Lup lupus|Lyn lynx|Lyr lyra|Men mensa|Mic microscopium|Mon monoceros|Mus musca|Nor norma|Oct octans|
Oph ophiuchus|Ori orion|Pav pavo|Peg pegasus|Per perseus|Phe phoenix|Pic pictor|Psc pisces|PsA piscis austrinus|Pup puppis|Pyx pyxis|Ret reticulum|
Sge sagitta|Sgr sagittarius|Sco scorpius|Scl sculptor|Sct scutum|Ser serpens|Sex sextans|Tau taurus|Tel telescopium|Tri triangulum|
TrA triangulum australe|Tuc tucana|UMa ursa major|UMi ursa minor|Vel vela|Vir virgo|Vol volans|Vul vulpecula
"""))
MEANINGS = dict(table("""
And the chained princess|Ant the air pump|Aps the bird of paradise|Aqr the water bearer|Aql the eagle|Ara the altar|Ari the ram|Aur the charioteer|
Boo the herdsman|Cae the chisel|Cam the giraffe|Cnc the crab|CVn the hunting dogs|CMa the great dog|CMi the little dog|Cap the sea goat|
Car the keel of the ship|Cas the queen|Cen the centaur|Cep the king|Cet the whale|Cha the chameleon|Cir the compasses|Col the dove|Com berenice's hair|
CrA the southern crown|CrB the northern crown|Crv the raven|Crt the cup|Cru the southern cross|Cyg the swan|Del the dolphin|Dor the dolphinfish|
Dra the dragon|Equ the little horse|Eri the river|For the furnace|Gem the twins|Gru the crane|Her the hero|Hor the clock|Hya the water snake|
Hyi the little water snake|Ind the wanderer|Lac the lizard|Leo the lion|LMi the little lion|Lep the hare|Lib the scales|Lup the wolf|Lyn the lynx|
Lyr the lyre|Men the table mountain|Mic the microscope|Mon the unicorn|Mus the fly|Nor the set square|Oct the octant|Oph the serpent bearer|
Ori the hunter|Pav the peacock|Peg the winged horse|Per the hero with medusa's head|Phe the phoenix|Pic the easel|Psc the fishes|PsA the southern fish|
Pup the stern of the ship|Pyx the ship's compass|Ret the net|Sge the arrow|Sgr the archer|Sco the scorpion|Scl the sculptor|Sct the shield|
Ser the serpent|Sex the sextant|Tau the bull|Tel the telescope|Tri the triangle|TrA the southern triangle|Tuc the toucan|UMa the great bear|
UMi the little bear|Vel the sails|Vir the maiden|Vol the flying fish|Vul the little fox
"""))
assert set(FIGURES) == set(MEANINGS)

rows = []
for l in gzip.open(f"{SOURCES}/bsc/bsc5b.dat.gz", "rt", encoding="latin-1"):
    try:
        ra = (int(l[75:77]) + int(l[77:79]) / 60 + float(l[79:83]) / 3600) * 15
        dec = (int(l[84:86]) + int(l[86:88]) / 60 + int(l[88:90]) / 3600) * (-1 if l[83] == "-" else 1)
        colour = float(l[109:114]) if l[109:114].strip() else 0.4
        rows.append((float(l[102:107]), ra, dec, colour, int(l[0:4]), l[4:14]))
    except ValueError:
        pass  # a few numbers in the catalogue have no star any more
rows = sorted(r for r in rows if r[0] <= 5.5)

with open(f"{OUT}/stars.bin", "wb") as f:
    for magnitude, ra, dec, colour, *_ in rows:
        f.write(struct.pack("<HhBB", round(ra / 360 * 65535), round(dec / 90 * 32767), round((magnitude + 2) * 30),
                            max(0, min(255, round((colour + 0.4) * 100)))))

place = {r[4]: i for i, r in enumerate(rows)}
names = []
for number, rest in STARS:
    at = place[int(number)]
    designation, name = rest[:7].replace(" ", ""), rest[7:].strip()
    in_catalogue = rows[at][5][3:].replace(" ", "")
    assert in_catalogue.lower() == designation.lower(), f"{name} is {in_catalogue} in the catalogue, not {designation}"
    names.append([at, name])
names.sort()

joined = {}
for f in json.load(open(f"{SOURCES}/lines/lines.json"))["features"]:
    joined.setdefault(f["id"][:3], []).extend(f["geometry"]["coordinates"])
assert set(joined) == set(FIGURES)
figures = []
for id, lines in joined.items():
    v = [0, 0, 0]
    for line in lines:
        for ra, dec in line:
            a, d = math.radians(ra), math.radians(dec)
            v[0] += math.cos(d) * math.cos(a); v[1] += math.cos(d) * math.sin(a); v[2] += math.sin(d)
    middle = [round(math.degrees(math.atan2(v[1], v[0])) % 360, 1), round(math.degrees(math.asin(v[2] / math.hypot(*v))), 1)]
    figures.append([id, FIGURES[id], MEANINGS[id], middle, [[round(x, 1) for p in line for x in (p[0] % 360, p[1])] for line in lines]])

with open(f"{OUT}/sky.json", "w") as f:
    json.dump({"stars": names, "figures": figures}, f, separators=(",", ":"), ensure_ascii=False)
print(len(rows), "stars,", len(names), "names,", len(figures), "constellations")
