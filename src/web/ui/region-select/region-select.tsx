import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { IconChevron } from "../icons/icons.js";
import { styles } from "./styles.js";
import {
  NO_OBLAST_MATCH_TEXT,
  OBLAST_LABEL_TEXT,
  OBLAST_LIST_LABEL,
  REGION_SELECT_OPEN_KEYS,
  REGIONS,
} from "../../../constants.js";
import type { RegionId, RegionSelectProps } from "../../../types.js";

export function RegionSelect({ value, onChange }: RegionSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const listId = useId();

  const selected = REGIONS.find((region) => region.id === value) ?? REGIONS[0];
  const options = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return REGIONS.filter(
      (region) =>
        region.id !== value &&
        (!normalizedQuery ||
          region.name.toLowerCase().includes(normalizedQuery)),
    );
  }, [query, value]);

  const close = () => {
    setOpen(false);
    setQuery("");
  };
  const pick = (id: RegionId) => {
    onChange(id);
    close();
  };

  useEffect(() => {
    if (!open) {
      return;
    }
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        close();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  useEffect(() => {
    if (open) {
      inputRef.current?.focus();
    }
  }, [open]);

  useEffect(() => setActive(0), [query, open]);

  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>(`[data-index="${active}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((current) => Math.min(current + 1, options.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((current) => Math.max(current - 1, 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      const option = options[active];
      if (option) {
        pick(option.id);
      }
    } else if (event.key === "Escape") {
      event.preventDefault();
      close();
    } else if (event.key === "Tab") {
      close();
    }
  };

  return (
    <div ref={rootRef} className={styles.root}>
      <div className={open ? styles.box.open : styles.box.closed}>
        {open ? (
          <div className={styles.searchRow}>
            <span className={styles.label}>{OBLAST_LABEL_TEXT}</span>
            <input
              ref={inputRef}
              className={styles.search}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={onKeyDown}
              placeholder={selected.name}
              role="combobox"
              aria-expanded
              aria-controls={listId}
              aria-activedescendant={
                options[active] ? `${listId}-${options[active].id}` : undefined
              }
              aria-label={OBLAST_LABEL_TEXT}
              autoComplete="off"
              spellCheck={false}
            />
            <span className={styles.chevronOpen}>
              <IconChevron />
            </span>
          </div>
        ) : (
          <button
            type="button"
            className={styles.trigger}
            onClick={() => setOpen(true)}
            onKeyDown={(event) => {
              if (REGION_SELECT_OPEN_KEYS.includes(event.key)) {
                event.preventDefault();
                setOpen(true);
              }
            }}
            aria-haspopup="listbox"
            aria-expanded={false}
          >
            <span className={styles.label}>{OBLAST_LABEL_TEXT}</span>
            <span className={styles.value}>{selected.name}</span>
            <span className={styles.chevron}>
              <IconChevron />
            </span>
          </button>
        )}

        {open && (
          <ul
            ref={listRef}
            id={listId}
            role="listbox"
            aria-label={OBLAST_LIST_LABEL}
            className={styles.list}
          >
            {options.map((region, index) => (
              <li
                key={region.id}
                id={`${listId}-${region.id}`}
                data-index={index}
                role="option"
                aria-selected={index === active}
                className={
                  index === active ? styles.optionActive : styles.option
                }
                onPointerEnter={() => setActive(index)}
                onClick={() => pick(region.id)}
              >
                {region.name}
              </li>
            ))}
            {options.length === 0 && (
              <li className={styles.empty}>{NO_OBLAST_MATCH_TEXT(query)}</li>
            )}
          </ul>
        )}
      </div>
    </div>
  );
}
