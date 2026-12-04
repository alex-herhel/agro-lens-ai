import { useEffect, useRef, useState } from "react";
import {
  LngLatBounds,
  Map as MapLibreMap,
  NavigationControl,
  ScaleControl,
  setWorkerUrl,
  type GeoJSONSource,
} from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { TerraDraw, TerraDrawPolygonMode } from "terra-draw";
import { TerraDrawMapLibreGLAdapter } from "terra-draw-maplibre-gl-adapter";
import { styles } from "./styles.js";
import {
  FIELD_DRAW_COLOR,
  MAP_LABEL,
  REGION_ATTRIBUTION_TEXT,
  BASEMAP,
  EMPTY_FEATURE_COLLECTION,
  DRAW_HINT_TEXT,
  MASK_COLOR,
  MASK_LAYER_ID,
  MASK_OPACITY,
  REGIONS_LOAD_ERROR_TEXT,
  REGIONS_URL,
  REGION_COLOR,
  REGION_LAYER_ID,
  SATELLITE_LAYER_ID,
  UKRAINE_VIEW,
  WORLD_RING,
} from "../../constants.js";
import { GeometrySchema } from "../../schemas.js";
import type {
  Basemap,
  MapViewProps,
  RegionId,
  RegionShape,
  Ring,
} from "../../types.js";

setWorkerUrl(workerUrl);

export function MapView({
  regionId,
  basemap,
  isDrawing,
  clearSignal,
  onGeometry,
}: MapViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const drawRef = useRef<TerraDraw | null>(null);
  const onGeometryRef = useRef(onGeometry);
  onGeometryRef.current = onGeometry;
  const latestPropsRef = useRef({ basemap, isDrawing, regionId });
  latestPropsRef.current = { basemap, isDrawing, regionId };
  const regionsRef = useRef(new Map<string, RegionShape>());
  const [regionsFailed, setRegionsFailed] = useState(false);
  const loadedRef = useRef(false);

  useEffect(() => {
    const map = new MapLibreMap({
      container: containerRef.current!,
      style: BASEMAP.vector.styleUrl,
      center: UKRAINE_VIEW.center,
      zoom: UKRAINE_VIEW.zoom,
      attributionControl: { compact: true },
    });
    mapRef.current = map;
    map.addControl(
      new NavigationControl({ visualizePitch: false }),
      "top-left",
    );
    map.addControl(new ScaleControl({ unit: "metric" }), "bottom-left");

    map.once("load", () => {
      const firstSymbol = map
        .getStyle()
        .layers.find((layer) => layer.type === "symbol")?.id;
      map.addSource(SATELLITE_LAYER_ID, {
        type: "raster",
        tiles: [...BASEMAP.satellite.tiles],
        tileSize: 256,
        maxzoom: BASEMAP.satellite.maxzoom,
        attribution: BASEMAP.satellite.attribution,
      });
      map.addLayer(
        {
          id: SATELLITE_LAYER_ID,
          type: "raster",
          source: SATELLITE_LAYER_ID,
          layout: { visibility: "none" },
        },
        firstSymbol,
      );

      map.addSource(MASK_LAYER_ID, {
        type: "geojson",
        data: EMPTY_FEATURE_COLLECTION,
      });
      map.addLayer({
        id: MASK_LAYER_ID,
        type: "fill",
        source: MASK_LAYER_ID,
        paint: { "fill-color": MASK_COLOR, "fill-opacity": MASK_OPACITY.map },
      });
      map.addSource(REGION_LAYER_ID, {
        type: "geojson",
        data: EMPTY_FEATURE_COLLECTION,
        attribution: REGION_ATTRIBUTION_TEXT,
      });
      map.addLayer({
        id: REGION_LAYER_ID,
        type: "line",
        source: REGION_LAYER_ID,
        paint: {
          "line-color": REGION_COLOR,
          "line-width": 2.5,
          "line-dasharray": [2, 1.5],
        },
        layout: { "line-join": "round", "line-cap": "butt" },
      });
      loadRegions(regionsRef.current)
        .then(() =>
          showRegion(
            map,
            regionsRef.current,
            latestPropsRef.current.regionId,
            false,
          ),
        )
        .catch(() => setRegionsFailed(true));

      const draw = new TerraDraw({
        adapter: new TerraDrawMapLibreGLAdapter({ map }),
        modes: [
          new TerraDrawPolygonMode({
            pointerDistance: 12,
            styles: {
              fillColor: FIELD_DRAW_COLOR,
              fillOpacity: 0.25,
              outlineColor: FIELD_DRAW_COLOR,
              outlineWidth: 2,
            },
          }),
        ],
      });
      draw.start();
      draw.on("finish", (id) => {
        const others = draw
          .getSnapshot()
          .map((snapshotFeature) => snapshotFeature.id)
          .filter((featureId) => featureId !== undefined && featureId !== id);
        if (others.length) {
          draw.removeFeatures(others as (string | number)[]);
        }
        const feature = draw.getSnapshotFeature(id);
        const parsed = GeometrySchema.safeParse(feature?.geometry);
        onGeometryRef.current(parsed.success ? parsed.data : null);
      });
      drawRef.current = draw;

      loadedRef.current = true;
      applyBasemap(map, latestPropsRef.current.basemap);
      applyDrawing(draw, latestPropsRef.current.isDrawing);
      if (latestPropsRef.current.isDrawing) {
        map.doubleClickZoom.disable();
      }
    });

    return () => {
      loadedRef.current = false;
      drawRef.current?.stop();
      drawRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !loadedRef.current) {
      return;
    }
    showRegion(map, regionsRef.current, regionId, true);
  }, [regionId]);

  useEffect(() => {
    const map = mapRef.current;
    if (map?.getLayer(SATELLITE_LAYER_ID)) {
      applyBasemap(map, basemap);
    }
  }, [basemap]);

  useEffect(() => {
    if (drawRef.current) {
      applyDrawing(drawRef.current, isDrawing);
    }
    const map = mapRef.current;
    if (map) {
      if (isDrawing) {
        map.doubleClickZoom.disable();
      } else {
        map.doubleClickZoom.enable();
      }
    }
  }, [isDrawing]);

  useEffect(() => {
    if (clearSignal === 0) {
      return;
    }
    drawRef.current?.clear();
  }, [clearSignal]);

  return (
    <div className={styles.root}>
      <div ref={containerRef} className={styles.map} aria-label={MAP_LABEL} />
      {isDrawing && (
        <div className={styles.drawHint} role="status">
          {DRAW_HINT_TEXT}
        </div>
      )}
      {regionsFailed && (
        <div className={styles.regionsError} role="alert">
          {REGIONS_LOAD_ERROR_TEXT}
        </div>
      )}
    </div>
  );
}

function applyBasemap(map: MapLibreMap, basemap: Basemap) {
  map.setLayoutProperty(
    SATELLITE_LAYER_ID,
    "visibility",
    basemap === "satellite" ? "visible" : "none",
  );
  if (map.getLayer(MASK_LAYER_ID)) {
    map.setPaintProperty(MASK_LAYER_ID, "fill-opacity", MASK_OPACITY[basemap]);
  }
}

function applyDrawing(draw: TerraDraw, isDrawing: boolean) {
  draw.setMode(isDrawing ? "polygon" : "static");
}

async function loadRegions(store: Map<string, RegionShape>) {
  const response = await fetch(REGIONS_URL);
  if (!response.ok) {
    throw new Error(`regions ${response.status}`);
  }
  const data = (await response.json()) as GeoJSON.FeatureCollection<
    GeoJSON.Polygon | GeoJSON.MultiPolygon,
    { id: string }
  >;
  if (data?.type !== "FeatureCollection" || !Array.isArray(data.features)) {
    throw new Error("regions invalid");
  }
  for (const feature of data.features) {
    const polygons =
      feature.geometry.type === "Polygon"
        ? [feature.geometry.coordinates]
        : feature.geometry.coordinates;
    const bounds = new LngLatBounds();
    for (const polygon of polygons) {
      for (const [lon, lat] of polygon[0] ?? []) {
        bounds.extend([lon!, lat!]);
      }
    }
    if (typeof feature.properties?.id === "string" && !bounds.isEmpty()) {
      store.set(feature.properties.id, { polygons, bounds });
    }
  }
}

function showRegion(
  map: MapLibreMap,
  store: Map<string, RegionShape>,
  id: RegionId,
  animate: boolean,
) {
  const region = store.get(id);
  if (!region) {
    return;
  }
  const outline: GeoJSON.Feature = {
    type: "Feature",
    properties: {},
    geometry: { type: "MultiPolygon", coordinates: region.polygons },
  };
  const maskFeature: GeoJSON.Feature = {
    type: "Feature",
    properties: {},
    geometry: {
      type: "MultiPolygon",
      coordinates: maskPolygons(region.polygons),
    },
  };
  (map.getSource(REGION_LAYER_ID) as GeoJSONSource | undefined)?.setData(
    outline,
  );
  (map.getSource(MASK_LAYER_ID) as GeoJSONSource | undefined)?.setData(
    maskFeature,
  );
  map.fitBounds(region.bounds, {
    padding: 40,
    maxZoom: 9,
    animate,
    essential: true,
  });
}

function maskPolygons(polygons: Ring[][]): Ring[][] {
  const outers = polygons
    .map((polygon) => polygon[0] ?? [])
    .filter((ring) => ring.length >= 4);
  const holes = polygons.flatMap((polygon) => polygon.slice(1));
  const insideHole = (outer: Ring) =>
    holes.find((hole) => pointInRing(outer[0]!, hole));
  const world: Ring[] = [
    WORLD_RING,
    ...outers.filter((outer) => !insideHole(outer)).map(clockwise),
  ];
  const enclaves = holes.map((hole): Ring[] => [
    counterClockwise(hole),
    ...outers.filter((outer) => insideHole(outer) === hole).map(clockwise),
  ]);
  return [world, ...enclaves];
}

function pointInRing([pointX, pointY]: GeoJSON.Position, ring: Ring) {
  let inside = false;
  for (
    let index = 0, previousIndex = ring.length - 1;
    index < ring.length;
    previousIndex = index++
  ) {
    const [currentX, currentY] = ring[index]!;
    const [previousX, previousY] = ring[previousIndex]!;
    if (
      currentY! > pointY! !== previousY! > pointY! &&
      pointX! <
        ((previousX! - currentX!) * (pointY! - currentY!)) /
          (previousY! - currentY!) +
          currentX!
    ) {
      inside = !inside;
    }
  }
  return inside;
}

const clockwise = (ring: Ring) =>
  signedArea(ring) > 0 ? [...ring].reverse() : ring;
const counterClockwise = (ring: Ring) =>
  signedArea(ring) < 0 ? [...ring].reverse() : ring;

function signedArea(ring: Ring) {
  let sum = 0;
  for (let index = 0; index < ring.length - 1; index++) {
    sum +=
      ring[index]![0]! * ring[index + 1]![1]! -
      ring[index + 1]![0]! * ring[index]![1]!;
  }
  return sum / 2;
}
