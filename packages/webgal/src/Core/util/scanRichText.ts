const STYLE_KEY_REGEX = /^style(?:-alltext)?=/;
const NON_STYLE_KEY_REGEX = /^(?:tips|ruby)=/;

// CSS 函数可以嵌套；仅在 style / style-alltext 的字符串字面量中忽略括号与转义字符。
function findArgumentEnd(input: string, start: number): number {
  let depth = 1;
  let quote = '';
  let inStyleValue = false;
  let atTokenStart = true;

  for (let i = start; i < input.length; i++) {
    const ch = input[i];
    if (quote) {
      if (ch === '\\') {
        i++;
      } else if (ch === quote) {
        quote = '';
      }
      continue;
    }

    if (/\s/.test(ch)) {
      atTokenStart = true;
      continue;
    }

    if (atTokenStart) {
      const rest = input.slice(i);
      if (STYLE_KEY_REGEX.test(rest)) {
        inStyleValue = true;
      } else if (NON_STYLE_KEY_REGEX.test(rest)) {
        inStyleValue = false;
      }
      atTokenStart = false;
    }

    if (inStyleValue && (ch === '"' || ch === "'")) {
      quote = ch;
    } else if (ch === '(') {
      depth++;
    } else if (ch === ')' && --depth === 0) {
      return i;
    }
  }
  return -1;
}

export function* scanRichText(input: string): Generator<{ text: string; enhance?: string }> {
  const pattern = /\[([^\]]+)\]\(/g;
  let cursor = 0;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(input)) !== null) {
    const start = pattern.lastIndex;
    const end = findArgumentEnd(input, start);
    if (end < 0) continue;
    if (end === start) continue;
    if (match.index > cursor) yield { text: input.slice(cursor, match.index) };
    yield { text: match[1], enhance: input.slice(start, end) };
    cursor = end + 1;
    pattern.lastIndex = cursor;
  }
  if (cursor < input.length) yield { text: input.slice(cursor) };
}
