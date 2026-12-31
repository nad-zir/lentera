"use client";

import React from "react";

export type SubheadingStyle = "bold" | "underline" | "italic" | "bold_underline";

function renderInlineFormatting(text: string): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      tokens.push(
        <strong key={`fmt-${keyIdx++}`} className="font-bold text-[var(--pk-text)]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith("__") && token.endsWith("__")) {
      tokens.push(
        <u key={`fmt-${keyIdx++}`} className="underline decoration-2 underline-offset-2">
          {token.slice(2, -2)}
        </u>
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      tokens.push(
        <em key={`fmt-${keyIdx++}`} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }
  return tokens;
}

function getHeadingStyleClass(style: SubheadingStyle): string {
  if (style === "underline") return "font-semibold underline underline-offset-4";
  if (style === "italic") return "font-semibold italic";
  if (style === "bold_underline") return "font-extrabold underline underline-offset-4";
  return "font-extrabold";
}

export function RichMaterialContent({
  content,
  subheadingStyle = "bold",
  className = "",
}: {
  content: string;
  subheadingStyle?: SubheadingStyle;
  className?: string;
}) {
  const lines = content.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let listItems: { ordered: boolean; text: string }[] = [];
  let blockIdx = 0;

  const flushList = () => {
    if (listItems.length === 0) return;
    const isOrdered = listItems[0].ordered;
    const items = listItems.map((item, idx) => (
      <li key={`li-${blockIdx}-${idx}`} className="leading-relaxed">
        {renderInlineFormatting(item.text)}
      </li>
    ));
    blocks.push(
      isOrdered ? (
        <ol
          key={`list-${blockIdx++}`}
          className="list-decimal pl-5 space-y-1 text-sm text-[var(--pk-text)]"
        >
          {items}
        </ol>
      ) : (
        <ul
          key={`list-${blockIdx++}`}
          className="list-disc pl-5 space-y-1 text-sm text-[var(--pk-text)]"
        >
          {items}
        </ul>
      )
    );
    listItems = [];
  };

  const headingCls = getHeadingStyleClass(subheadingStyle);

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      flushList();
      continue;
    }

    if (line.startsWith("### ")) {
      flushList();
      blocks.push(
        <h4
          key={`h3-${blockIdx++}`}
          className={`text-sm font-display text-[var(--pk-primary)] pt-2 ${headingCls}`}
        >
          {renderInlineFormatting(line.slice(4))}
        </h4>
      );
    } else if (line.startsWith("## ") || line.startsWith("# ")) {
      flushList();
      const text = line.startsWith("## ") ? line.slice(3) : line.slice(2);
      blocks.push(
        <h3
          key={`h2-${blockIdx++}`}
          className={`text-base font-display text-[var(--pk-text)] pt-3 pb-1 border-b border-[var(--pk-border)] ${headingCls}`}
        >
          {renderInlineFormatting(text)}
        </h3>
      );
    } else if (/^[-*•]\s+/.test(line)) {
      if (listItems.length > 0 && listItems[0].ordered) flushList();
      listItems.push({ ordered: false, text: line.replace(/^[-*•]\s+/, "") });
    } else if (/^\d+\.\s+/.test(line)) {
      if (listItems.length > 0 && !listItems[0].ordered) flushList();
      listItems.push({ ordered: true, text: line.replace(/^\d+\.\s+/, "") });
    } else {
      flushList();
      blocks.push(
        <p
          key={`p-${blockIdx++}`}
          className="text-sm text-[var(--pk-text)] leading-relaxed"
        >
          {renderInlineFormatting(line)}
        </p>
      );
    }
  }
  flushList();

  return <div className={`space-y-2.5 ${className}`}>{blocks}</div>;
}
