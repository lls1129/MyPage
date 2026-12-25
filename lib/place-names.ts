// What to call a spot on the Earth or the Moon: "Japan", "Pacific Ocean",
// "Mare Imbrium". The country follows from the time zone there, which
// lib/places.ts looks up.

import { nearbyLunarFeatures } from "./astronomy/lunar-features";

/** Every country and its time zones (zone.tab of the public tz database). */
const ZONES = `
AD Europe/Andorra; AE Asia/Dubai; AF Asia/Kabul; AG America/Antigua; AI America/Anguilla; AL Europe/Tirane; AM Asia/Yerevan; AO Africa/Luanda;
AQ Antarctica/Casey Antarctica/Davis Antarctica/DumontDUrville Antarctica/Mawson Antarctica/McMurdo Antarctica/Palmer Antarctica/Rothera
Antarctica/Syowa Antarctica/Troll Antarctica/Vostok;
AR America/Argentina/Buenos_Aires America/Argentina/Catamarca America/Argentina/Cordoba America/Argentina/Jujuy America/Argentina/La_Rioja
America/Argentina/Mendoza America/Argentina/Rio_Gallegos America/Argentina/Salta America/Argentina/San_Juan America/Argentina/San_Luis
America/Argentina/Tucuman America/Argentina/Ushuaia;
AS Pacific/Pago_Pago; AT Europe/Vienna;
AU Antarctica/Macquarie Australia/Adelaide Australia/Brisbane Australia/Broken_Hill Australia/Darwin Australia/Eucla Australia/Hobart
Australia/Lindeman Australia/Lord_Howe Australia/Melbourne Australia/Perth Australia/Sydney;
AW America/Aruba; AX Europe/Mariehamn; AZ Asia/Baku; BA Europe/Sarajevo; BB America/Barbados; BD Asia/Dhaka; BE Europe/Brussels;
BF Africa/Ouagadougou; BG Europe/Sofia; BH Asia/Bahrain; BI Africa/Bujumbura; BJ Africa/Porto-Novo; BL America/St_Barthelemy; BM Atlantic/Bermuda;
BN Asia/Brunei; BO America/La_Paz; BQ America/Kralendijk;
BR America/Araguaina America/Bahia America/Belem America/Boa_Vista America/Campo_Grande America/Cuiaba America/Eirunepe America/Fortaleza
America/Maceio America/Manaus America/Noronha America/Porto_Velho America/Recife America/Rio_Branco America/Santarem America/Sao_Paulo;
BS America/Nassau; BT Asia/Thimphu; BW Africa/Gaborone; BY Europe/Minsk; BZ America/Belize;
CA America/Atikokan America/Blanc-Sablon America/Cambridge_Bay America/Creston America/Dawson America/Dawson_Creek America/Edmonton
America/Fort_Nelson America/Glace_Bay America/Goose_Bay America/Halifax America/Inuvik America/Iqaluit America/Moncton America/Rankin_Inlet
America/Regina America/Resolute America/St_Johns America/Swift_Current America/Toronto America/Vancouver America/Whitehorse America/Winnipeg;
CC Indian/Cocos; CD Africa/Kinshasa Africa/Lubumbashi; CF Africa/Bangui; CG Africa/Brazzaville; CH Europe/Zurich; CI Africa/Abidjan;
CK Pacific/Rarotonga; CL America/Coyhaique America/Punta_Arenas America/Santiago Pacific/Easter; CM Africa/Douala; CN Asia/Shanghai Asia/Urumqi;
CO America/Bogota; CR America/Costa_Rica; CU America/Havana; CV Atlantic/Cape_Verde; CW America/Curacao; CX Indian/Christmas;
CY Asia/Famagusta Asia/Nicosia; CZ Europe/Prague; DE Europe/Berlin Europe/Busingen; DJ Africa/Djibouti; DK Europe/Copenhagen; DM America/Dominica;
DO America/Santo_Domingo; DZ Africa/Algiers; EC America/Guayaquil Pacific/Galapagos; EE Europe/Tallinn; EG Africa/Cairo; EH Africa/El_Aaiun;
ER Africa/Asmara; ES Africa/Ceuta Atlantic/Canary Europe/Madrid; ET Africa/Addis_Ababa; FI Europe/Helsinki; FJ Pacific/Fiji; FK Atlantic/Stanley;
FM Pacific/Chuuk Pacific/Kosrae Pacific/Pohnpei; FO Atlantic/Faroe; FR Europe/Paris; GA Africa/Libreville; GB Europe/London; GD America/Grenada;
GE Asia/Tbilisi; GF America/Cayenne; GG Europe/Guernsey; GH Africa/Accra; GI Europe/Gibraltar;
GL America/Danmarkshavn America/Nuuk America/Scoresbysund America/Thule; GM Africa/Banjul; GN Africa/Conakry; GP America/Guadeloupe; GQ Africa/Malabo;
GR Europe/Athens; GS Atlantic/South_Georgia; GT America/Guatemala; GU Pacific/Guam; GW Africa/Bissau; GY America/Guyana; HK Asia/Hong_Kong;
HN America/Tegucigalpa; HR Europe/Zagreb; HT America/Port-au-Prince; HU Europe/Budapest; ID Asia/Jakarta Asia/Jayapura Asia/Makassar Asia/Pontianak;
IE Europe/Dublin; IL Asia/Jerusalem; IM Europe/Isle_of_Man; IN Asia/Kolkata; IO Indian/Chagos; IQ Asia/Baghdad; IR Asia/Tehran; IS Atlantic/Reykjavik;
IT Europe/Rome; JE Europe/Jersey; JM America/Jamaica; JO Asia/Amman; JP Asia/Tokyo; KE Africa/Nairobi; KG Asia/Bishkek; KH Asia/Phnom_Penh;
KI Pacific/Kanton Pacific/Kiritimati Pacific/Tarawa; KM Indian/Comoro; KN America/St_Kitts; KP Asia/Pyongyang; KR Asia/Seoul; KW Asia/Kuwait;
KY America/Cayman; KZ Asia/Almaty Asia/Aqtau Asia/Aqtobe Asia/Atyrau Asia/Oral Asia/Qostanay Asia/Qyzylorda; LA Asia/Vientiane; LB Asia/Beirut;
LC America/St_Lucia; LI Europe/Vaduz; LK Asia/Colombo; LR Africa/Monrovia; LS Africa/Maseru; LT Europe/Vilnius; LU Europe/Luxembourg; LV Europe/Riga;
LY Africa/Tripoli; MA Africa/Casablanca; MC Europe/Monaco; MD Europe/Chisinau; ME Europe/Podgorica; MF America/Marigot; MG Indian/Antananarivo;
MH Pacific/Kwajalein Pacific/Majuro; MK Europe/Skopje; ML Africa/Bamako; MM Asia/Yangon; MN Asia/Hovd Asia/Ulaanbaatar; MO Asia/Macau;
MP Pacific/Saipan; MQ America/Martinique; MR Africa/Nouakchott; MS America/Montserrat; MT Europe/Malta; MU Indian/Mauritius; MV Indian/Maldives;
MW Africa/Blantyre;
MX America/Bahia_Banderas America/Cancun America/Chihuahua America/Ciudad_Juarez America/Hermosillo America/Matamoros America/Mazatlan America/Merida
America/Mexico_City America/Monterrey America/Ojinaga America/Tijuana;
MY Asia/Kuala_Lumpur Asia/Kuching; MZ Africa/Maputo; NA Africa/Windhoek; NC Pacific/Noumea; NE Africa/Niamey; NF Pacific/Norfolk; NG Africa/Lagos;
NI America/Managua; NL Europe/Amsterdam; NO Europe/Oslo; NP Asia/Kathmandu; NR Pacific/Nauru; NU Pacific/Niue; NZ Pacific/Auckland Pacific/Chatham;
OM Asia/Muscat; PA America/Panama; PE America/Lima; PF Pacific/Gambier Pacific/Marquesas Pacific/Tahiti; PG Pacific/Bougainville Pacific/Port_Moresby;
PH Asia/Manila; PK Asia/Karachi; PL Europe/Warsaw; PM America/Miquelon; PN Pacific/Pitcairn; PR America/Puerto_Rico; PS Asia/Gaza Asia/Hebron;
PT Atlantic/Azores Atlantic/Madeira Europe/Lisbon; PW Pacific/Palau; PY America/Asuncion; QA Asia/Qatar; RE Indian/Reunion; RO Europe/Bucharest;
RS Europe/Belgrade;
RU Asia/Anadyr Asia/Barnaul Asia/Chita Asia/Irkutsk Asia/Kamchatka Asia/Khandyga Asia/Krasnoyarsk Asia/Magadan Asia/Novokuznetsk Asia/Novosibirsk
Asia/Omsk Asia/Sakhalin Asia/Srednekolymsk Asia/Tomsk Asia/Ust-Nera Asia/Vladivostok Asia/Yakutsk Asia/Yekaterinburg Europe/Astrakhan
Europe/Kaliningrad Europe/Kirov Europe/Moscow Europe/Samara Europe/Saratov Europe/Ulyanovsk Europe/Volgograd;
RW Africa/Kigali; SA Asia/Riyadh; SB Pacific/Guadalcanal; SC Indian/Mahe; SD Africa/Khartoum; SE Europe/Stockholm; SG Asia/Singapore;
SH Atlantic/St_Helena; SI Europe/Ljubljana; SJ Arctic/Longyearbyen; SK Europe/Bratislava; SL Africa/Freetown; SM Europe/San_Marino; SN Africa/Dakar;
SO Africa/Mogadishu; SR America/Paramaribo; SS Africa/Juba; ST Africa/Sao_Tome; SV America/El_Salvador; SX America/Lower_Princes; SY Asia/Damascus;
SZ Africa/Mbabane; TC America/Grand_Turk; TD Africa/Ndjamena; TF Indian/Kerguelen; TG Africa/Lome; TH Asia/Bangkok; TJ Asia/Dushanbe;
TK Pacific/Fakaofo; TL Asia/Dili; TM Asia/Ashgabat; TN Africa/Tunis; TO Pacific/Tongatapu; TR Europe/Istanbul; TT America/Port_of_Spain;
TV Pacific/Funafuti; TW Asia/Taipei; TZ Africa/Dar_es_Salaam; UA Europe/Kyiv Europe/Simferopol; UG Africa/Kampala; UM Pacific/Midway Pacific/Wake;
US America/Adak America/Anchorage America/Boise America/Chicago America/Denver America/Detroit America/Indiana/Indianapolis America/Indiana/Knox
America/Indiana/Marengo America/Indiana/Petersburg America/Indiana/Tell_City America/Indiana/Vevay America/Indiana/Vincennes America/Indiana/Winamac
America/Juneau America/Kentucky/Louisville America/Kentucky/Monticello America/Los_Angeles America/Menominee America/Metlakatla America/New_York
America/Nome America/North_Dakota/Beulah America/North_Dakota/Center America/North_Dakota/New_Salem America/Phoenix America/Sitka America/Yakutat
Pacific/Honolulu;
UY America/Montevideo; UZ Asia/Samarkand Asia/Tashkent; VA Europe/Vatican; VC America/St_Vincent; VE America/Caracas; VG America/Tortola;
VI America/St_Thomas; VN Asia/Ho_Chi_Minh; VU Pacific/Efate; WF Pacific/Wallis; WS Pacific/Apia; YE Asia/Aden; YT Indian/Mayotte;
ZA Africa/Johannesburg; ZM Africa/Lusaka; ZW Africa/Harare;`;

const COUNTRY_OF_ZONE = new Map(
  ZONES.split(";").flatMap((entry) => {
    const [country, ...zones] = entry.trim().split(/\s+/);
    return zones.map((zone) => [zone, country] as const);
  })
);
const COUNTRY_NAMES = new Intl.DisplayNames(["en"], { type: "region" });

/** Null at sea, whose zones have names like "Etc/GMT+9". */
export function countryAt(zone: string, lat: number, lon: number): string | null {
  // The north of Vietnam officially keeps Bangkok's time.
  const vietnam = zone === "Asia/Bangkok" && ((lat > 16.9 && lon > 104.9) || (lat > 20.5 && lon > 102));
  const country = vietnam ? "VN" : COUNTRY_OF_ZONE.get(zone);
  return country ? (COUNTRY_NAMES.of(country) ?? country).replace(" SAR China", "") : null;
}

/** Seas people know by name, as boxes: south, west, north, east. */
const SEAS: [name: string, south: number, west: number, north: number, east: number][] = [
  ["Mediterranean Sea", 30, -5.6, 41, 36.5],
  ["Mediterranean Sea", 41, 0, 46, 20],
  ["Black Sea", 40.9, 27.4, 47.5, 42],
  ["Caspian Sea", 36, 46.5, 47.5, 55],
  ["Red Sea", 12.7, 32, 30, 43.4],
  ["Baltic Sea", 53.5, 12.3, 66, 30.5],
  ["North Sea", 51, -3, 61, 9],
  ["Hudson Bay", 51, -95, 65, -76],
];

/** Where one ocean ends and the next begins, from north to south. */
type Line = [lat: number, lon: number][];
// Between the Pacific and the Atlantic: through the Americas to Antarctica.
const AMERICAS: Line = [
  [66, -150], [60, -133], [50, -122], [40, -115], [31, -111], [25, -105], [20, -101], [18, -96], [16.5, -94],
  [15.5, -90], [13, -86.5], [11, -84.8], [9.2, -83], [9.1, -78], [7, -77], [0, -78], [-5, -79], [-15, -73],
  [-20, -69], [-40, -71], [-52, -72], [-56, -67.3], [-60, -67.3],
];
// Between the Indian Ocean and the Pacific: Malaya, Sumatra, Java, Timor, Australia.
const ASIA: Line = [
  [25, 97], [15, 98.8], [10, 99], [5, 101], [0, 102.5], [-5.8, 105.5], [-7.5, 110], [-8.4, 116], [-9, 124],
  [-11, 131], [-20, 135], [-38, 145], [-43, 146.5], [-60, 146.9],
];

function at(line: Line, lat: number): number {
  const next = line.findIndex(([l]) => l <= lat);
  if (next <= 0) return line[next === 0 ? 0 : line.length - 1][1];
  const [[north, a], [south, b]] = [line[next - 1], line[next]];
  return a + ((north - lat) / (north - south)) * (b - a);
}

export function seaAt(lat: number, lon: number): string {
  if (lat > 66.5) return "Arctic Ocean";
  if (lat < -60) return "Southern Ocean";
  const sea = SEAS.find(([, south, west, north, east]) => lat >= south && lat <= north && lon >= west && lon <= east);
  if (sea) return sea[0];
  if (lon > at(AMERICAS, lat) && lon < 20) {
    return lat > 9 && lat < 21.5 && lon > -88.5 && lon < -61 ? "Caribbean Sea" : "Atlantic Ocean";
  }
  return lon >= 20 && lon < at(ASIA, lat) ? "Indian Ocean" : "Pacific Ocean";
}

/** Nothing when the time zone isn't known: better no name than a wrong one. */
export function earthPlace(zone: string | null, lat: number, lon: number): string {
  if (!zone) return "";
  return countryAt(zone, lat, lon) ?? (lat < -78 ? "Antarctica" : seaAt(lat, lon));
}

export function moonPlace(lat: number, lon: number): string {
  const [nearest] = nearbyLunarFeatures(lat, lon, 1);
  if (nearest.inside) return nearest.name;
  if (nearest.distanceKm - nearest.size / 2 < 300) return `near ${nearest.name}`;
  return Math.abs(lon) < 90 ? "near side" : "far side";
}
