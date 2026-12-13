// CSS 函数可以嵌套，字符串和转义字符中的括号不参与配对。
function findArgumentEnd(input: string, start: number): number {
  const hasStyle = /^(?:style(?:-alltext)?|tips|ruby)=/.test(input.slice(start));
  let depth = 1;
  let quote = '';
  for (let i = start; i < input.length; i++) {
    const ch = input[i];
    if (ch === '\\') {
      i++;
    } else if (quote) {
      if (ch === quote) quote = '';
    } else if (hasStyle && (ch === '"' || ch === "'")) {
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
    if (end < 0) break;
    if (end === start) continue;
    if (match.index > cursor) yield { text: input.slice(cursor, match.index) };
    yield { text: match[1], enhance: input.slice(start, end) };
    cursor = end + 1;
    pattern.lastIndex = cursor;
  }
  if (cursor < input.length) yield { text: input.slice(cursor) };
}
