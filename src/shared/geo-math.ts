import { EARTH_RADIUS_M } from "../constants.js";
import type { Coordinate, Geometry } from "../types.js";

const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

function ringAreaM2(ring: readonly Coordinate[]): number {
  const vertexCount = ring.length;
  if (vertexCount < 3) {
    return 0;
  }
  let sum = 0;
  for (let index = 0; index < vertexCount; index++) {
    const previous = ring[index]!;
    const current = ring[(index + 1) % vertexCount]!;
    const next = ring[(index + 2) % vertexCount]!;
    sum +=
      (toRadians(next[0]) - toRadians(previous[0])) *
      Math.sin(toRadians(current[1]));
  }
  return Math.abs((sum * EARTH_RADIUS_M * EARTH_RADIUS_M) / 2);
}

export const polygonAreaKm2 = (ring: readonly Coordinate[]) =>
  ringAreaM2(ring) / 1e6;

export function ringCentroid(ring: readonly Coordinate[]): [number, number] {
  const points = ring.length > 1 ? ring.slice(0, -1) : ring;
  let lon = 0,
    lat = 0;
  for (const point of points) {
    lon += point[0];
    lat += point[1];
  }
  return [lon / points.length, lat / points.length];
}

export function measureField(field: Geometry) {
  const ring = field.coordinates[0];
  const [longitude, latitude] = ringCentroid(ring);
  return {
    latitude,
    longitude,
    areaHectares: polygonAreaKm2(ring) * 100,
    vertexCount: ring.length - 1,
  };
}
