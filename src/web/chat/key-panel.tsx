import { useState, type KeyboardEvent } from "react";
import { styles } from "./styles.js";
import {
  ANTHROPIC_KEY_PATTERN,
  FORGET_KEY_BUTTON_TEXT,
  KEY_ACTIVE_TEXT,
  INVALID_KEY_FORMAT_ERROR_TEXT,
  KEY_INPUT_LABEL,
  KEY_INPUT_PLACEHOLDER,
  KEY_PANEL_SUMMARY_TEXT,
  KEY_PRIVACY_NOTE_TEXT,
  SUBMIT_KEY_BUTTON_TEXT,
} from "../../constants.js";
import type { KeyPanelProps } from "../../types.js";

export function KeyPanel({ hasKey, onSetKey, onForget }: KeyPanelProps) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    const key = draft.trim();

    if (!ANTHROPIC_KEY_PATTERN.test(key)) {
      setError(INVALID_KEY_FORMAT_ERROR_TEXT);
      return;
    }
    onSetKey(key);
    setDraft("");
    setError(null);
  };

  const submitOnEnter = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      submit();
    }
  };

  if (hasKey) {
    return (
      <div className={styles.keyActive}>
        <span>{KEY_ACTIVE_TEXT}</span>
        <button
          type="button"
          className={styles.keyForgetButton}
          onClick={onForget}
        >
          {FORGET_KEY_BUTTON_TEXT}
        </button>
      </div>
    );
  }

  return (
    <details className={styles.keyRoot}>
      <summary className={styles.keySummary}>{KEY_PANEL_SUMMARY_TEXT}</summary>
      <div className={styles.keyForm}>
        <input
          className={styles.keyInput}
          type="text"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={submitOnEnter}
          placeholder={KEY_INPUT_PLACEHOLDER}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          data-1p-ignore
          data-lpignore="true"
          data-bwignore
          aria-label={KEY_INPUT_LABEL}
        />
        <button type="button" className={styles.keySubmit} onClick={submit}>
          {SUBMIT_KEY_BUTTON_TEXT}
        </button>
      </div>
      {error && <p className={styles.keyError}>{error}</p>}
      <p className={styles.keyNote}>{KEY_PRIVACY_NOTE_TEXT}</p>
    </details>
  );
}
