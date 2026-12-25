// What stands overhead where, to light the explorer's globes as they are lit
// right now: the Sun, the Moon and the stars over the Earth, the Sun and the
// Earth over the Moon. Short formulas from the Astronomical Almanac, right to
// about half a degree. (astronomy-engine is far more exact, and far too much
// to download for a picture.)

export type Overhead = { lat: number; lon: number };

const RAD = Math.PI / 180;
const TILT = 23.4393; // of the Earth's axis
const sin = (deg: number) => Math.sin(deg * RAD);
const cos = (deg: number) => Math.cos(deg * RAD);
/** Into -180…180. */
const around = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180;

/** Days since noon on 1 January 2000. */
const days = (at: Date | number) => Number(at) / 86_400_000 - 10957.5;

/** How far the Earth has turned under the stars, in degrees. */
export const siderealAngle = (at: Date | number) => 280.46061837 + 360.98564736629 * days(at);

/** The Moon's average place among the stars. Its near side faces away from
 *  there, so this is also how far the Moon has turned. */
const meanMoon = (d: number) => 218.3165 + 13.17639647 * d;

function sunLongitude(d: number): number {
  const g = 357.528 + 0.9856003 * d;
  return 280.46 + 0.9856474 * d + 1.915 * sin(g) + 0.02 * sin(2 * g);
}

function moonPlace(d: number): Overhead {
  const t = d / 36525;
  return {
    lon:
      218.32 +
      481267.881 * t +
      6.29 * sin(135.0 + 477198.87 * t) -
      1.27 * sin(259.3 - 413335.36 * t) +
      0.66 * sin(235.7 + 890534.22 * t) +
      0.21 * sin(269.9 + 954397.74 * t) -
      0.19 * sin(357.5 + 35999.05 * t) -
      0.11 * sin(186.5 + 966404.03 * t),
    lat:
      5.13 * sin(93.3 + 483202.02 * t) +
      0.28 * sin(228.2 + 960400.89 * t) -
      0.28 * sin(318.3 + 6003.15 * t) -
      0.17 * sin(217.6 - 407332.21 * t),
  };
}

function overEarth(at: Date, { lat, lon }: Overhead): Overhead {
  const up = sin(lat) * cos(TILT) + cos(lat) * sin(TILT) * sin(lon);
  const ra = Math.atan2(cos(lat) * sin(lon) * cos(TILT) - sin(lat) * sin(TILT), cos(lat) * cos(lon)) / RAD;
  return { lat: Math.asin(up) / RAD, lon: around(ra - siderealAngle(at)) };
}

export function sunOverEarth(at: Date): Overhead {
  return overEarth(at, { lat: 0, lon: sunLongitude(days(at)) });
}

export function moonOverEarth(at: Date): Overhead {
  return overEarth(at, moonPlace(days(at)));
}

export function sunOverMoon(at: Date): Overhead {
  const d = days(at);
  return { lat: 0, lon: around(sunLongitude(d) - meanMoon(d) - 180) };
}

export function earthOverMoon(at: Date): Overhead {
  const d = days(at);
  const moon = moonPlace(d);
  return { lat: -moon.lat, lon: around(moon.lon - meanMoon(d)) };
}

/** How far away the Moon is, in kilometres. */
export function moonDistance(at: Date): number {
  const t = days(at) / 36525;
  const [sun, moon, apart] = [357.53 + 35999.05 * t, 134.96 + 477198.87 * t, 297.85 + 445267.11 * t];
  return 385001 - 20905 * cos(moon) - 3699 * cos(2 * apart - moon) - 2956 * cos(2 * apart) - 570 * cos(2 * moon) + 246 * cos(2 * apart - 2 * moon) - 205 * cos(2 * apart - sun) - 171 * cos(2 * apart + moon);
}

/**
 * How to turn a ball of stars, laid out like a globe with right ascension as
 * longitude, so that each star is over the right spot: first `tilt` around the
 * line through longitude 0, then `turn` around the axis. In radians.
 */
export function starTurn(body: "earth" | "moon", at: Date): { tilt: number; turn: number } {
  return body === "earth"
    ? { tilt: 0, turn: -siderealAngle(at) * RAD }
    : { tilt: -TILT * RAD, turn: -(meanMoon(days(at)) + 180) * RAD };
}
