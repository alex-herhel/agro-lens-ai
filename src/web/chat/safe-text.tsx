import { Fragment, type ReactNode } from "react";
import { styles } from "./styles.js";
import type { SafeTextProps } from "../../types.js";

export function SafeText({ text }: SafeTextProps) {
  const blocks: ReactNode[] = [];
  const lines = text.replace(/\r/g, "").split("\n");
  let paragraph: string[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;

  const flushParagraph = () => {
    if (paragraph.length) {
      blocks.push(
        <p key={blocks.length} className={styles.textParagraph}>
          {inline(paragraph.join(" "))}
        </p>,
      );
    }
    paragraph = [];
  };
  const flushList = () => {
    if (!list) {
      return;
    }
    const items = list.items.map((item, index) => (
      <li key={index}>{inline(item)}</li>
    ));
    blocks.push(
      list.ordered ? (
        <ol key={blocks.length} className={styles.textOrderedList}>
          {items}
        </ol>
      ) : (
        <ul key={blocks.length} className={styles.textBulletList}>
          {items}
        </ul>
      ),
    );
    list = null;
  };

  for (const raw of lines) {
    const line = raw.trim();
    const bullet = /^[-*•]\s+(.*)$/.exec(line);
    const numbered = /^\d+[.)]\s+(.*)$/.exec(line);
    const heading = /^#{1,6}\s+(.*)$/.exec(line);
    if (!line) {
      flushParagraph();
      flushList();
    } else if (bullet || numbered) {
      flushParagraph();
      const ordered = !!numbered;
      if (!list || list.ordered !== ordered) {
        flushList();
        list = { ordered, items: [] };
      }
      list.items.push((bullet ?? numbered)![1]!);
    } else if (heading) {
      flushParagraph();
      flushList();
      blocks.push(
        <p key={blocks.length} className={styles.textHeading}>
          {inline(heading[1]!)}
        </p>,
      );
    } else {
      flushList();
      paragraph.push(line);
    }
  }
  flushParagraph();
  flushList();
  return <div>{blocks}</div>;
}

function inline(text: string): ReactNode {
  const parts = text.split(/\*\*(.+?)\*\*/g);
  return parts.map((part, index) =>
    index % 2 === 1 ? (
      <strong key={index}>{part}</strong>
    ) : (
      <Fragment key={index}>{part}</Fragment>
    ),
  );
}
