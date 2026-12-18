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

it('handles apostrophes in explicit ruby/tips and leading spaces before style', () => {
  const [tokens] = parseRichTextLines(
    "[甲](ruby=it's style=color:red)[乙](tips=It's fine)[丙](style=color:blue tips=That's ok)[丁]( style=content:\")\")",
  );
  expect(tokens[0]).toMatchObject({ text: '甲', ruby: "it's", styleCss: 'color:red' });
  expect(tokens[1]).toMatchObject({ text: '乙' });
  expect(tokens[2]).toMatchObject({ text: '丙', styleCss: 'color:blue' });
  expect(tokens[3]).toMatchObject({ text: '丁', styleCss: 'content:")"' });
});

it('keeps parsing later markup after an unclosed bracket or quote', () => {
  const [tokens] = parseRichTextLines('前[表情](:(，后[希望](きぼう)');
  expect(tokens[tokens.length - 1]).toMatchObject({ text: '希望', ruby: 'きぼう' });
  expect(tokens.slice(0, -1).map((token) => token.text).join('')).toBe('前[表情](:(，后');

  const [quoteTokens] = parseRichTextLines('[坏](style=content:"unclosed) [好](こう)');
  expect(quoteTokens[quoteTokens.length - 1]).toMatchObject({ text: '好', ruby: 'こう' });
});

it('keeps trailing literal backslashes in ruby', () => {
  const [tokens] = parseRichTextLines('[笑](^_^\\\\)');
  expect(tokens[0]).toMatchObject({ text: '笑', ruby: '^_^\\' });
});
