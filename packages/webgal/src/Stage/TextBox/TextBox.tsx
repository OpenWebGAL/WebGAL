import { ReactNode, useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { RootState } from '@/store/store';
import { useFontFamily } from '@/hooks/useFontFamily';
import { getTextLineLimit, useTextAnimationDuration, useTextDelay } from '@/hooks/useTextOptions';
import { getTextSize } from '@/UI/getTextSize';
import { match } from '@/Core/util/match';
import { textSize } from '@/store/userDataInterface';
import useEscape from '@/hooks/useEscape';
import { useStageState } from '@/hooks/useStageState';
import { concatTextLines } from './concatTextLines';
import { getDialogSegments } from '@/Core/Modules/stage/dialogText';
import { stageStateManager } from '@/Core/Modules/stage/stageStateManager';
import { WebGAL } from '@/Core/WebGAL';
import { ScreenSlotRenderer } from '@/screens/ScreenSlotRenderer';
import { useUiCommonProps } from '@/screens/stage/shared';
import { getMockTextBoxSample, useActiveUiScreen, useUiMockDataEnabled } from '@/sdk/mockData';

export interface EnhancedNode {
  reactNode: ReactNode;
  enhancedValue?: { key: string; value: string }[];
}

export const TextBox = () => {
  const stageState = useStageState();
  const userDataState = useSelector((state: RootState) => state.userData);
  const textDelay = useTextDelay(userDataState.optionData.textSpeed);
  const textDuration = useTextAnimationDuration(userDataState.optionData.textSpeed);
  let size = getTextSize(userDataState.optionData.textSize) + '%';
  const font = useFontFamily();
  const isRead = stageState.isRead;
  const isText = stageState.showText !== '' || stageState.showName !== '';
  let textSizeState = userDataState.optionData.textSize;
  if (isText && stageState.showTextSize !== -1) {
    size = getTextSize(stageState.showTextSize) + '%';
    textSizeState = stageState.showTextSize;
  }
  const lineLimit = getTextLineLimit(textSizeState, userDataState.globalGameVar.Max_line);
  const dialogSegments = getDialogSegments(stageState);
  // 按原始语句分别解析，连续 concat 也不重新合并前面已经显示的节点。
  const { textArray, concatPrefixNodeCount } = concatTextLines(
    dialogSegments.map((text) => compileSentence(text, lineLimit, true)),
    lineLimit,
  );
  const isHasName = stageState.showName !== '';
  const currentDialogKey = stageState.currentDialogKey;
  const miniAvatar = stageState.miniAvatar;
  const textboxOpacity = userDataState.optionData.textboxOpacity;

  const mockDataEnabled = useUiMockDataEnabled();
  const activeUiScreen = useActiveUiScreen();
  const uiCommon = useUiCommonProps();
  const [settled, setSettled] = useState({ key: '', segments: '', signal: 0 });

  useEffect(() => {
    // 结算和换句可能在同一批渲染中发生，按事件触发时已提交的对话记录终态。
    const onSettle = () => {
      const dialog = stageStateManager.getViewStageState();
      const key = dialog.currentDialogKey;
      const segments = getDialogSegments(dialog).join('\0');
      setSettled((prev) => ({ key, segments, signal: prev.signal + 1 }));
    };
    WebGAL.events.textSettle.on(onSettle);
    return () => {
      WebGAL.events.textSettle.off(onSettle);
    };
  }, []);

  const customLineHeight = Number(userDataState.globalGameVar.Line_height);
  const defaultLineHeight = textSizeState === textSize.medium ? 2.2 : 2;
  const lineHeight = !Number.isNaN(customLineHeight) && customLineHeight > 0 ? customLineHeight : defaultLineHeight;
  const fontSizePercent = Number.parseFloat(size) || getTextSize(textSizeState);
  const mockSample = mockDataEnabled ? getMockTextBoxSample() : null;
  const isTextboxPreview = activeUiScreen === 'textbox';
  // concat 沿用对话 key，新增分段仍需播放打字机动画。
  const isSettled = settled.key === currentDialogKey && settled.segments === dialogSegments.join('\0');

  return (
    <ScreenSlotRenderer
      screen="textbox"
      screenProps={{
        visible: isTextboxPreview || Boolean(mockSample) || isText,
        isHasName: Boolean(mockSample) || isTextboxPreview || isHasName,
        showName: mockSample ? mockSample.showName : stageState.showName,
        dialogSegments: mockSample ? mockSample.dialogSegments : dialogSegments,
        currentDialogKey: mockSample ? mockSample.currentDialogKey : currentDialogKey,
        isRead: mockSample ? false : isRead,
        isPreview: isTextboxPreview,
        miniAvatarUrl: miniAvatar,
        fontFamily: font,
        fontSizePercent,
        lineHeight,
        lineLimit,
        textDelayMs: textDelay,
        textDurationMs: textDuration,
        textRevealEndMs:
          !mockSample && stageState.isDialogNotend
            ? (textArray.flat().length - concatPrefixNodeCount) * textDelay
            : undefined,
        textboxOpacity,
        isDialogNotend: mockSample ? false : Boolean(stageState.isDialogNotend),
        settledSignal: !mockSample && isSettled ? settled.signal : 0,
        ...uiCommon,
      }}
    />
  );
};

function isCJK(character: string) {
  return !!character.match(/[\u4e00-\u9fa5]|[\u0800-\u4e00]|[\uac00-\ud7ff]/);
}

/**
 * 编译文本拓展语法到增强版节点
 * @param sentence 原始文本
 * @param lineLimit 行数限制
 * @param ignoreLineLimit 是否忽略行数限制
 * @param replace_space_with_nbsp 是否将空格替换为不间断空格
 */
// eslint-disable-next-line max-params
export function compileSentence(
  sentence: string,
  lineLimit: number,
  ignoreLineLimit?: boolean,
  replace_space_with_nbsp = true,
): EnhancedNode[][] {
  // 先拆行
  const lines = sentence.split(/(?<!\\)\|/).map((val: string) => useEscape(val));
  // 对每一行进行注音处理
  const rubyLines = lines.map((line) => parseString(line));
  const nodeLines = rubyLines.map((line) => {
    const ln: EnhancedNode[] = [];
    line.forEach((node, index) => {
      match(node.type)
        .with(SegmentType.String, () => {
          const chars = splitChars(node.value as string, replace_space_with_nbsp);
          // eslint-disable-next-line max-nested-callbacks
          ln.push(...chars.map((c) => ({ reactNode: c })));
        })
        .endsWith(SegmentType.Link, () => {
          const val = node.value as EnhancedValue;
          // 检查是否是注音文本（通过检查是否有ruby值）
          if (val.ruby) {
            // 注音文本作为整体处理
            const enhancedNode = (
              <span className="__enhanced_text" key={val.text + `${index}`}>
                <ruby key={index + val.text}>
                  {val.text}
                  <rt>{val.ruby}</rt>
                </ruby>
              </span>
            );
            ln.push({ reactNode: enhancedNode, enhancedValue: val.values });
          } else {
            // 样式文本逐字处理
            const chars = splitChars(val.text, replace_space_with_nbsp);
            // eslint-disable-next-line max-nested-callbacks
            chars.forEach((char, charIndex) => {
              const enhancedNode = (
                <span className="__enhanced_text" key={val.text + `${index}-${charIndex}`}>
                  {char}
                </span>
              );
              ln.push({ reactNode: enhancedNode, enhancedValue: val.values });
            });
          }
        });
    });
    return ln;
  });
  return nodeLines.slice(0, ignoreLineLimit ? undefined : lineLimit);
}

/**
 * @param sentence
 * @param replace_space_with_nbsp
 */
export function splitChars(sentence: string, replace_space_with_nbsp = true) {
  if (!sentence) return [''];
  const words: string[] = [];
  let word = '';
  let cjkFlag = isCJK(sentence[0]);

  const isPunctuation = (ch: string): boolean => {
    const regex = /[!-\/:-@\[-`{-~\u2000-\u206F\u3000-\u303F\uff00-\uffef]/g;
    return regex.test(ch);
  };

  for (const character of sentence) {
    // if (character === '|') {
    //   if (word) {
    //     words.push(word);
    //     word = '';
    //   }
    //   words.push('<br />');
    //   cjkFlag = false;
    //   continue;
    // }
    if (character === ' ' || character === '\u00a0') {
      // Space
      if (word) {
        words.push(word);
        word = '';
      }
      if (replace_space_with_nbsp) {
        words.push('\u00a0');
      } else words.push(character);
      cjkFlag = false;
    } else if (isCJK(character) && !isPunctuation(character)) {
      if (!cjkFlag && word) {
        words.push(word);
        word = '';
      }
      words.push(character);
      cjkFlag = true;
    } else {
      if (isPunctuation(character)) {
        if (word) {
          // If it is a punctuation and there is a preceding word, add it to the word
          word += character;
          words.push(word);
          word = '';
        } else if (words.length > 0) {
          // If no preceding word in the current iteration, but there are already words in the array, append to the last word
          words[words.length - 1] += character;
        } else {
          // If no preceding word, still add the punctuation as a new word
          words.push(character);
        }
        continue;
      }

      if (cjkFlag && word) {
        words.push(word);
        word = '';
      }
      word += character;
      cjkFlag = false;
    }
  }

  if (word) {
    words.push(word);
  }

  return words;
}

enum SegmentType {
  String = 'SegmentType.String',
  Link = 'SegmentType.Link',
}

interface EnhancedValue {
  text: string;
  ruby: string;
  values: { key: string; value: string }[];
}

interface Segment {
  type: SegmentType;
  value?: string | EnhancedValue;
}

function parseString(input: string): Segment[] {
  const regex = /(\[([^\]]+)\]\(([^)]+)\))|([\s\S]+?(?=\[|$))/g;
  const result: Segment[] = [];
  let match: RegExpExecArray | null;

  while ((match = regex.exec(input)) !== null) {
    if (match[1]) {
      // 链接部分
      const text = match[2];
      const enhance = match[3];
      let parsedEnhanced: KeyValuePair[] = [];
      let ruby = '';
      if (enhance.match(/style=|tips=|ruby=|style-alltext=/)) {
        parsedEnhanced = parseEnhancedString(enhance);
        const rubyKvPair = parsedEnhanced.find((e) => e.key === 'ruby');
        if (rubyKvPair) {
          ruby = rubyKvPair.value;
        }
      } else {
        ruby = enhance;
      }
      result.push({ type: SegmentType.Link, value: { text, ruby, values: parsedEnhanced } });
    } else {
      // 普通文本
      const text = match[0];
      result.push({ type: SegmentType.String, value: text });
    }
  }

  // 我也不知道为什么，不加这个就会导致在 Enhanced Value 处于行首时故障
  // 你可以认为这个代码不明所以，但是不要删除
  result.unshift({ type: SegmentType.String, value: '' });
  return result;
}

interface KeyValuePair {
  key: string;
  value: string;
}

function parseEnhancedString(enhanced: string): KeyValuePair[] {
  const result: KeyValuePair[] = [];
  const regex = /(\S+)=(.*?)(?=\s+\S+=|\s*$)/g;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(enhanced)) !== null) {
    result.push({
      key: match[1],
      value: match[2].replace(/~/g, ':').trim(),
    });
  }

  return result;
}
