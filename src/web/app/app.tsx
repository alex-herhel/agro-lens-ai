import { useMemo, useState } from "react";
import { MapView } from "../map/map-view.js";
import { ChatPanel } from "../chat/chat-panel.js";
import { IconLeaf, IconPolygon, IconTrash } from "../ui/icons/icons.js";
import { RegionSelect } from "../ui/region-select/region-select.js";
import { styles } from "./styles.js";
import {
  APP_COUNTRY_TEXT,
  APP_NAME_TEXT,
  BASEMAP_BUTTON_TEXT,
  BASEMAP_GROUP_LABEL,
  CLEAR_BUTTON_TEXT,
  CLEAR_BUTTON_TITLE,
  DEFAULT_REGION_ID,
  DRAW_FIELD_BUTTON_TEXT,
  EMPTY_SELECTION_TEXT,
  MAX_ANALYSIS_AREA_KM2,
  OVER_AREA_LIMIT_TEXT,
  POLYGON_SELECTION_TEXT,
  SELECTION_LABEL_TEXT,
  SELECTION_TOOLS_LABEL,
} from "../../constants.js";
import type { Basemap, Geometry, RegionId } from "../../types.js";
import { polygonAreaKm2 } from "../../shared/geo-math.js";

export function App() {
  const [regionId, setRegionId] = useState<RegionId>(DEFAULT_REGION_ID);
  const [basemap, setBasemap] = useState<Basemap>("map");
  const [isDrawing, setIsDrawing] = useState(false);
  const [geometry, setGeometry] = useState<Geometry | null>(null);
  const [clearSignal, setClearSignal] = useState(0);

  const clearAll = () => {
    setIsDrawing(false);
    setClearSignal((previous) => previous + 1);
    setGeometry(null);
  };

  const selectionSummary = useMemo(() => {
    if (!geometry) {
      return null;
    }
    const ring = geometry.coordinates[0];
    const areaKm2 = polygonAreaKm2(ring);
    const polygonSummary = POLYGON_SELECTION_TEXT(
      ring.length - 1,
      areaKm2 * 100,
    );
    return areaKm2 > MAX_ANALYSIS_AREA_KM2
      ? OVER_AREA_LIMIT_TEXT(polygonSummary, MAX_ANALYSIS_AREA_KM2 * 100)
      : polygonSummary;
  }, [geometry]);

  return (
    <div className={styles.root}>
      <header className={styles.header}>
        <div className={styles.brand}>
          <span className={styles.brandMark}>
            <IconLeaf />
          </span>
          <span className={styles.brandName}>{APP_NAME_TEXT}</span>
          <span className={styles.brandSubtitle}>{APP_COUNTRY_TEXT}</span>
        </div>

        <div className={styles.group}>
          <RegionSelect value={regionId} onChange={setRegionId} />
        </div>

        <div
          className={styles.group}
          role="group"
          aria-label={SELECTION_TOOLS_LABEL}
        >
          <div className={styles.segmented}>
            <button
              type="button"
              className={styles.segmentedButton}
              aria-pressed={isDrawing}
              onClick={() => setIsDrawing(!isDrawing)}
            >
              <IconPolygon /> {DRAW_FIELD_BUTTON_TEXT}
            </button>
          </div>
          <button
            type="button"
            className={styles.clearButton}
            onClick={clearAll}
            disabled={!geometry && !isDrawing}
            title={CLEAR_BUTTON_TITLE}
          >
            <IconTrash />
            <span className={styles.hideOnSmall}>{CLEAR_BUTTON_TEXT}</span>
          </button>
        </div>

        <div className={styles.spacer} />

        <div
          className={styles.segmented}
          role="group"
          aria-label={BASEMAP_GROUP_LABEL}
        >
          <button
            type="button"
            className={styles.segmentedButtonSmall}
            aria-pressed={basemap === "map"}
            onClick={() => setBasemap("map")}
          >
            {BASEMAP_BUTTON_TEXT.map}
          </button>
          <button
            type="button"
            className={styles.segmentedButtonSmall}
            aria-pressed={basemap === "satellite"}
            onClick={() => setBasemap("satellite")}
          >
            {BASEMAP_BUTTON_TEXT.satellite}
          </button>
        </div>
      </header>

      <main className={styles.main}>
        <MapView
          regionId={regionId}
          basemap={basemap}
          isDrawing={isDrawing}
          clearSignal={clearSignal}
          onGeometry={(nextGeometry) => {
            setGeometry(nextGeometry);
            if (nextGeometry) {
              setIsDrawing(false);
            }
          }}
        />
        <aside className={styles.aside}>
          <div className={styles.selection}>
            <span className={styles.selectionLabel}>
              {SELECTION_LABEL_TEXT}
            </span>
            {selectionSummary ?? EMPTY_SELECTION_TEXT}
          </div>
          <ChatPanel selection={geometry} />
        </aside>
      </main>
    </div>
  );
}
