import type { ReactNode } from "react";
import { Box, type SxProps, type Theme } from "@mui/material";

interface WhatsAppFormattedTextProps {
  text: string;
  sx?: SxProps<Theme>;
}

/**
 * Renders WhatsApp-style inline formatting (*bold*, _italic_, ~strike~, `code`)
 * while preserving exact newlines, blank lines, and spaces 1:1 (pre-wrap).
 */
function formatWhatsAppLine(line: string, lineKey: number): ReactNode[] {
  const tokenRegex = /(\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~|`[^`\n]+`)/g;
  const parts: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let tokenIdx = 0;

  while ((match = tokenRegex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      parts.push(line.slice(lastIndex, match.index));
    }
    const token = match[0];
    const inner = token.slice(1, -1);
    const key = `${lineKey}-${tokenIdx++}`;

    if (token.startsWith("*")) {
      parts.push(<strong key={key}>{inner}</strong>);
    } else if (token.startsWith("_")) {
      parts.push(<em key={key}>{inner}</em>);
    } else if (token.startsWith("~")) {
      parts.push(<del key={key}>{inner}</del>);
    } else if (token.startsWith("`")) {
      parts.push(
        <code
          key={key}
          style={{
            fontFamily: "monospace",
            backgroundColor: "rgba(0,0,0,0.06)",
            padding: "0 3px",
            borderRadius: 3,
          }}
        >
          {inner}
        </code>,
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < line.length) {
    parts.push(line.slice(lastIndex));
  }

  return parts;
}

export default function WhatsAppFormattedText({ text, sx }: WhatsAppFormattedTextProps) {
  const lines = text.split("\n");

  return (
    <Box
      sx={[
        {
          whiteSpace: "pre-wrap",
          wordBreak: "break-word",
          lineHeight: 1.5,
        },
        ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
      ]}
    >
      {lines.map((line, idx) => (
        <span key={idx}>
          {formatWhatsAppLine(line, idx)}
          {idx < lines.length - 1 ? "\n" : null}
        </span>
      ))}
    </Box>
  );
}
