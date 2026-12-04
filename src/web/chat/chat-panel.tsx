import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import {
  analyzeSelection,
  friendlyHttpError,
  streamChat,
} from "../services/api.js";
import { ChartView } from "../charts/chart-view.js";
import { KeyPanel } from "./key-panel.js";
import { SafeText } from "./safe-text.js";
import { styles } from "./styles.js";
import {
  ANALYSIS_BADGE_TEXT,
  ANALYSIS_ORDER,
  ANALYZE_WITHOUT_AI_BUTTON_TEXT,
  ASSISTANT_SECTION_LABEL,
  EMPTY_CHAT_INTRO_TEXT,
  EXAMPLE_QUESTIONS,
  MAX_HISTORY_TURN_CHARS,
  MAX_HISTORY_TURNS,
  MAX_USER_MESSAGE_CHARS,
  MESSAGE_INPUT_LABEL,
  MESSAGE_PLACEHOLDER_WITH_KEY,
  MESSAGE_PLACEHOLDER_WITHOUT_KEY,
  NO_KEY_HINT_TEXT,
  NO_KEY_QUESTION_TEXT,
  SELECT_FIRST_TITLE,
  SEND_BUTTON_TEXT,
  STOP_BUTTON_TEXT,
  STOPPED_TEXT,
  THINKING_TEXT,
  TOOL_DATA_SUMMARY_TEXT,
  TOOL_FAILED_SUFFIX_TEXT,
  TOOL_LABELS,
  TOOL_RUNNING_SUFFIX_TEXT,
} from "../../constants.js";
import type {
  ChatPanelProps,
  ChatItem,
  ServerEvent,
  TextTurn,
  ToolName,
} from "../../types.js";

let nextId = 1;

export function ChatPanel({ selection }: ChatPanelProps) {
  const [items, setItems] = useState<ChatItem[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [hasKey, setHasKey] = useState(false);
  const keyRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [items]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const updateLast = (
    mutate: (reply: Extract<ChatItem, { role: "assistant" }>) => void,
  ) =>
    setItems((previous) => {
      const next = [...previous];
      const last = next[next.length - 1];
      if (last?.role !== "assistant") {
        return previous;
      }
      const copy = { ...last, parts: last.parts.map((part) => ({ ...part })) };
      mutate(copy);
      next[next.length - 1] = copy;
      return next;
    });

  const applyEvent = (event: ServerEvent) => {
    updateLast((reply) => {
      switch (event.type) {
        case "text_delta": {
          const tail = reply.parts[reply.parts.length - 1];
          if (tail?.kind === "text") {
            tail.text += event.text;
          } else {
            reply.parts.push({ kind: "text", text: event.text });
          }
          break;
        }
        case "tool_start":
          reply.parts.push({
            kind: "tool",
            callId: event.callId,
            name: event.name,
            status: "running",
            charts: [],
          });
          break;
        case "tool_result": {
          const part = reply.parts.find(
            (candidate) =>
              candidate.kind === "tool" && candidate.callId === event.callId,
          );
          if (part?.kind === "tool") {
            part.status = event.isError ? "error" : "done";
            part.summary = event.summary;
            part.charts = event.charts ?? [];
          }
          break;
        }
        case "done":
          reply.pending = false;
          break;
        case "error":
          reply.pending = false;
          reply.error = event.message;
          break;
      }
    });
  };

  const historyFrom = (conversation: ChatItem[]): TextTurn[] =>
    conversation
      .flatMap((item): TextTurn[] => {
        if (item.role === "user") {
          return [{ role: "user", text: item.text }];
        }
        if (item.source === "analysis" || item.error) {
          return [];
        }
        const text = item.parts
          .filter((part) => part.kind === "text")
          .map((part) => (part.kind === "text" ? part.text : ""))
          .join("\n")
          .trim();
        return text
          ? [{ role: "assistant", text: text.slice(0, MAX_HISTORY_TURN_CHARS) }]
          : [];
      })
      .slice(-MAX_HISTORY_TURNS);

  const run = async (message: string) => {
    if (!message || busy) {
      return;
    }
    const history = historyFrom(items);
    setBusy(true);
    setItems((previous) => [
      ...previous,
      { id: nextId++, role: "user", text: message },
      {
        id: nextId++,
        role: "assistant",
        source: "ai",
        parts: [],
        pending: true,
      },
    ]);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      await streamChat({
        message,
        history,
        selection,
        apiKey: keyRef.current,
        signal: controller.signal,
        onEvent: applyEvent,
      });
      updateLast((reply) => {
        reply.pending = false;
      });
    } catch (error) {
      const stoppedByUser = controller.signal.aborted;
      controller.abort();
      updateLast((reply) => {
        reply.pending = false;
        reply.error = stoppedByUser ? STOPPED_TEXT : friendlyHttpError(error);
      });
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  };

  const send = (event?: FormEvent) => {
    event?.preventDefault();
    const message = draft.trim();
    if (!message || busy) {
      return;
    }
    setDraft("");
    void run(message);
  };

  const analyze = async () => {
    if (!selection || busy) {
      return;
    }
    setBusy(true);
    const baseId = nextId;
    setItems((previous) => [
      ...previous,
      {
        id: nextId++,
        role: "assistant",
        source: "analysis",
        pending: true,
        parts: ANALYSIS_ORDER.map((name) => ({
          kind: "tool" as const,
          callId: `a${baseId}-${name}`,
          name,
          status: "running" as const,
          charts: [],
        })),
      },
    ]);
    try {
      const results = await analyzeSelection(selection);
      updateLast((reply) => {
        for (const part of reply.parts) {
          const result =
            part.kind === "tool"
              ? results.find((candidate) => candidate.name === part.name)
              : undefined;
          if (part.kind === "tool" && result) {
            Object.assign(part, {
              status: result.isError ? "error" : "done",
              summary: result.summary,
              charts: result.charts,
            });
          }
        }
        reply.pending = false;
      });
    } catch (error) {
      updateLast((reply) => {
        for (const part of reply.parts) {
          if (part.kind === "tool") {
            part.status = "error";
          }
        }
        reply.pending = false;
        reply.error = friendlyHttpError(error);
      });
    } finally {
      setBusy(false);
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      void send();
    }
  };

  return (
    <section className={styles.root} aria-label={ASSISTANT_SECTION_LABEL}>
      <KeyPanel
        hasKey={hasKey}
        onSetKey={(key) => {
          keyRef.current = key;
          setHasKey(true);
        }}
        onForget={() => {
          keyRef.current = null;
          setHasKey(false);
        }}
      />

      <div className={styles.list} ref={listRef}>
        {items.length === 0 && (
          <div className={styles.empty}>
            <p>{EMPTY_CHAT_INTRO_TEXT}</p>
            <ul className={styles.emptyExamples}>
              {EXAMPLE_QUESTIONS.map((question) => (
                <li key={question}>{question}</li>
              ))}
            </ul>
            <p>
              {NO_KEY_QUESTION_TEXT}{" "}
              <strong>{ANALYZE_WITHOUT_AI_BUTTON_TEXT}</strong>{" "}
              {NO_KEY_HINT_TEXT}
            </p>
          </div>
        )}
        {items.map((item) =>
          item.role === "user" ? (
            <div key={item.id} className={styles.userMessage}>
              {item.text}
            </div>
          ) : (
            <div key={item.id} className={styles.assistantMessage}>
              {item.source === "analysis" && (
                <div className={styles.badge}>{ANALYSIS_BADGE_TEXT}</div>
              )}
              {item.parts.map((part, index) =>
                part.kind === "text" ? (
                  <SafeText key={index} text={part.text} />
                ) : (
                  <div key={index} className={styles.tool}>
                    <div className={styles.toolHead}>
                      <span
                        className={styles.toolDot[part.status]}
                        aria-hidden
                      />
                      {TOOL_LABELS[part.name as ToolName] ?? part.name}
                      {part.status === "running" && TOOL_RUNNING_SUFFIX_TEXT}
                      {part.status === "error" && TOOL_FAILED_SUFFIX_TEXT}
                    </div>
                    {part.charts.map((chart) => (
                      <ChartView key={chart.id} spec={chart} />
                    ))}
                    {part.summary && item.source === "analysis" && (
                      <SafeText text={part.summary} />
                    )}
                    {part.summary && item.source !== "analysis" && (
                      <details>
                        <summary className={styles.toolDataSummary}>
                          {TOOL_DATA_SUMMARY_TEXT}
                        </summary>
                        <pre className={styles.toolData}>{part.summary}</pre>
                      </details>
                    )}
                  </div>
                ),
              )}
              {item.pending && item.parts.length === 0 && (
                <div className={styles.thinking}>{THINKING_TEXT}</div>
              )}
              {item.error && <p className={styles.error}>{item.error}</p>}
            </div>
          ),
        )}
      </div>

      <form className={styles.composer} onSubmit={send}>
        <textarea
          className={styles.textarea}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKeyDown}
          maxLength={MAX_USER_MESSAGE_CHARS}
          rows={2}
          placeholder={
            hasKey
              ? MESSAGE_PLACEHOLDER_WITH_KEY
              : MESSAGE_PLACEHOLDER_WITHOUT_KEY
          }
          aria-label={MESSAGE_INPUT_LABEL}
        />
        <div className={styles.actions}>
          <button
            type="button"
            className={styles.button}
            onClick={() => void analyze()}
            disabled={!selection || busy}
            title={selection ? "" : SELECT_FIRST_TITLE}
          >
            {ANALYZE_WITHOUT_AI_BUTTON_TEXT}
          </button>
          {busy && abortRef.current ? (
            <button
              type="button"
              className={styles.button}
              onClick={() => abortRef.current?.abort()}
            >
              {STOP_BUTTON_TEXT}
            </button>
          ) : (
            <button
              type="submit"
              className={styles.buttonPrimary}
              disabled={!draft.trim() || busy}
            >
              {SEND_BUTTON_TEXT}
            </button>
          )}
        </div>
      </form>
    </section>
  );
}
