// Pins are stored as a point on a ball of radius 1. On both maps longitude 0
// is at +X, and east runs toward -Z (how three.js wraps a map around a ball).

export type PinPosition = [number, number, number];

export function pinPositionAt(lat: number, lon: number): PinPosition {
  const la = (lat * Math.PI) / 180;
  const lo = (lon * Math.PI) / 180;
  return [Math.cos(la) * Math.cos(lo), Math.sin(la), -Math.cos(la) * Math.sin(lo)];
}

export function positionOf(pin: { position_x: number; position_y: number; position_z: number }): PinPosition {
  return [pin.position_x, pin.position_y, pin.position_z];
}

export function latLonOf([x, y, z]: PinPosition): { lat: number; lon: number } {
  const length = Math.hypot(x, y, z) || 1;
  return {
    lat: (Math.asin(y / length) * 180) / Math.PI,
    lon: (Math.atan2(-z, x) * 180) / Math.PI,
  };
}
