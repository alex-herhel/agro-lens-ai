import { test } from "node:test";
import assert from "node:assert/strict";
import { polygonAreaKm2, ringCentroid } from "./geo-math.js";
import { AnalysisGeometrySchema, GeometrySchema } from "../schemas.js";

const square = (lon: number, lat: number, size: number): [number, number][] => [
  [lon, lat],
  [lon + size, lat],
  [lon + size, lat + size],
  [lon, lat + size],
  [lon, lat],
];

test("1°×1° square at the equator ≈ 12,391 km²", () => {
  const areaKm2 = polygonAreaKm2(square(0, 0, 1));
  assert.ok(Math.abs(areaKm2 - 12391) / 12391 < 0.01, `got ${areaKm2}`);
});

test("area does not depend on winding order", () => {
  const ring = square(10, 50, 0.1);
  assert.equal(
    polygonAreaKm2(ring).toFixed(6),
    polygonAreaKm2([...ring].reverse()).toFixed(6),
  );
});

test("ring centroid", () => {
  const ring = square(-98, 38, 0.02);
  const [lon, lat] = ringCentroid(ring);
  assert.ok(Math.abs(lon + 97.99) < 1e-9 && Math.abs(lat - 38.01) < 1e-9);
});

test("polygon schema rejects open rings and out-of-range coords", () => {
  const open = square(0, 0, 0.01).slice(0, -1);
  assert.equal(
    GeometrySchema.safeParse({ type: "Polygon", coordinates: [open] }).success,
    false,
  );
  const bad = square(179.99, 0, 0.1);
  assert.equal(
    GeometrySchema.safeParse({ type: "Polygon", coordinates: [bad] }).success,
    false,
  );
});

test("analysis geometry caps polygon area", () => {
  const small = { type: "Polygon", coordinates: [square(-98, 38, 0.02)] };
  const huge = { type: "Polygon", coordinates: [square(-98, 38, 1)] };
  assert.equal(AnalysisGeometrySchema.safeParse(small).success, true);
  assert.equal(AnalysisGeometrySchema.safeParse(huge).success, false);
});
