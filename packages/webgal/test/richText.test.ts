import { expect, it } from 'vitest';
import { parseRichTextLines } from '../src/sdk/richTextRenderer';

it.each(['transform:rotate(-8deg);transform-origin:center;', 'color:rgba(1,2,3,.5)', 'width:calc(100% - var(--gap))', 'content:")"'])(
  'keeps the complete CSS value %s',
  (css) => {
    const [tokens] = parseRichTextLines('前[字](style-alltext=' + css + ')[音](おと)后');
    expect(tokens.map((token) => token.text).join('')).toBe('前字音后');
    expect(tokens[1].styleAllTextCss).toBe(css);
    expect(tokens[2].ruby).toBe('おと');
  },
);

it('keeps unclosed markup as text', () => {
  const input = '[字](style=transform:rotate(5deg)';
  expect(parseRichTextLines(input)[0].map((token) => token.text).join('')).toBe(input);
});

it('keeps apostrophes in ruby and escaped semicolons in styles', () => {
  const [tokens] = parseRichTextLines("[甲](it's)[乙](style=transform:rotate(-8deg)\\;color:red)");
  expect(tokens[0].ruby).toBe("it's");
  expect(tokens[1].styleCss).toBe('transform:rotate(-8deg);color:red');
});
