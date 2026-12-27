import {
  createToken,
  CustomPatternMatcherFunc,
  CustomPatternMatcherReturn,
  IMultiModeLexerDefinition,
  Lexer,
  TokenType,
} from 'chevrotain';

const CHAR_LF = 10; // \n
const CHAR_SPACE = 32; // ' '
const CHAR_HYPHEN = 45; // -
const CHAR_COLON = 58; // :
const CHAR_SEMI = 59; // ;
const CHAR_EQUALS = 61; // =
const CHAR_BACKSLASH = 92; // \
const CHAR_PIPE = 124; // |

/**
 * 构造无回溯的连续文本块匹配器：
 * 沿输入按 charCode 扫描至换行、未转义分号、参数分隔符 ` -` 或上下文终止符。
 * 遇到转义分号 `\;` 时直接消费并在 token.payload 中附带反转义后的文本，
 * 避免语法层为极少数转义字符反复循环调用子规则。
 */
function createChunkMatcher(
  extraStopCharCode: number,
): CustomPatternMatcherFunc {
  return (text, startOffset) => {
    const len = text.length;
    let i = startOffset;
    let hasEscapedSemi = false;

    while (i < len) {
      const ch = text.charCodeAt(i);
      if (ch === CHAR_LF || ch === CHAR_SEMI || ch === extraStopCharCode) {
        break;
      }
      if (
        ch === CHAR_BACKSLASH &&
        i + 1 < len &&
        text.charCodeAt(i + 1) === CHAR_SEMI
      ) {
        hasEscapedSemi = true;
        i += 2;
        continue;
      }
      if (
        ch === CHAR_SPACE &&
        i + 1 < len &&
        text.charCodeAt(i + 1) === CHAR_HYPHEN
      ) {
        break;
      }
      i++;
    }

    if (i === startOffset) {
      return null;
    }

    const raw = text.slice(startOffset, i);
    const result: CustomPatternMatcherReturn = [raw];
    if (hasEscapedSemi) {
      result.payload = raw.replaceAll('\\;', ';');
    }
    return result;
  };
}

// ---------- 抽象 Token 分类（供语法层统一消费） ----------

export const LineBreak = createToken({ name: 'LineBreak', pattern: Lexer.NA });
export const CommentToken = createToken({
  name: 'CommentToken',
  pattern: Lexer.NA,
});
export const ArgStartToken = createToken({
  name: 'ArgStartToken',
  pattern: Lexer.NA,
});

// ---------- 跨模式共用与状态切换 Token ----------

export const Newline = createToken({
  name: 'Newline',
  pattern: '\n',
  line_breaks: true,
  categories: [LineBreak],
});

export const NewlinePop = createToken({
  name: 'NewlinePop',
  pattern: '\n',
  line_breaks: true,
  pop_mode: true,
  categories: [LineBreak],
});

export const Comment = createToken({
  name: 'Comment',
  pattern: /;[^\n]*/,
  line_breaks: false,
  categories: [CommentToken],
});

export const CommentPop = createToken({
  name: 'CommentPop',
  pattern: /;[^\n]*/,
  line_breaks: false,
  pop_mode: true,
  categories: [CommentToken],
});

export const Colon = createToken({
  name: 'Colon',
  pattern: ':',
  line_breaks: false,
  push_mode: 'content_mode',
});

export const ArgStartFromHead = createToken({
  name: 'ArgStartFromHead',
  pattern: ' -',
  line_breaks: false,
  push_mode: 'arg_key_mode',
  categories: [ArgStartToken],
});

export const ArgStartSwitchToKey = createToken({
  name: 'ArgStartSwitchToKey',
  pattern: ' -',
  line_breaks: false,
  pop_mode: true,
  push_mode: 'arg_key_mode',
  categories: [ArgStartToken],
});

export const ArgStartStayKey = createToken({
  name: 'ArgStartStayKey',
  pattern: ' -',
  line_breaks: false,
  categories: [ArgStartToken],
});

export const Equals = createToken({
  name: 'Equals',
  pattern: '=',
  line_breaks: false,
  pop_mode: true,
  push_mode: 'arg_val_mode',
});

// ---------- 各模式下的正文块 Token ----------

export const HeadChunk = createToken({
  name: 'HeadChunk',
  pattern: createChunkMatcher(CHAR_COLON),
  line_breaks: false,
});

export const ContentChunk = createToken({
  name: 'ContentChunk',
  pattern: createChunkMatcher(-1),
  line_breaks: false,
});

export const ArgKeyChunk = createToken({
  name: 'ArgKeyChunk',
  pattern: createChunkMatcher(CHAR_EQUALS),
  line_breaks: false,
});

export const ArgValChunk = createToken({
  name: 'ArgValChunk',
  pattern: createChunkMatcher(-1),
  line_breaks: false,
});

/**
 * WebGAL 脚本多模式词法定义：
 * - head_mode：行首阶段，识别命令名/说话人/续行对白，遇 `:` 入 content_mode，遇 ` -` 入 arg_key_mode
 * - content_mode：语句主体阶段，允许任意 `:`，遇 ` -` 切至 arg_key_mode
 * - arg_key_mode：参数名阶段，遇 `=` 切至 arg_val_mode
 * - arg_val_mode：参数值阶段，允许任意 `=` 与 `:`，遇 ` -` 切回 arg_key_mode
 */
export const webgalLexerDefinition: IMultiModeLexerDefinition = {
  modes: {
    head_mode: [Newline, Comment, Colon, ArgStartFromHead, HeadChunk],
    content_mode: [NewlinePop, CommentPop, ArgStartSwitchToKey, ContentChunk],
    arg_key_mode: [
      NewlinePop,
      CommentPop,
      ArgStartStayKey,
      Equals,
      ArgKeyChunk,
    ],
    arg_val_mode: [NewlinePop, CommentPop, ArgStartSwitchToKey, ArgValChunk],
  },
  defaultMode: 'head_mode',
};

export const allScriptTokens: TokenType[] = [
  LineBreak,
  CommentToken,
  ArgStartToken,
  Newline,
  NewlinePop,
  Comment,
  CommentPop,
  Colon,
  ArgStartFromHead,
  ArgStartSwitchToKey,
  ArgStartStayKey,
  Equals,
  HeadChunk,
  ContentChunk,
  ArgKeyChunk,
  ArgValChunk,
];

/** 单例多模式词法分析器，关闭行列追踪以获得最佳吞吐性能 */
export const webgalLexer = new Lexer(webgalLexerDefinition, {
  positionTracking: 'onlyOffset',
});

// ---------- choose 子语言词法定义 ----------

const matchChooseSegment: CustomPatternMatcherFunc = (text, startOffset) => {
  const len = text.length;
  let i = startOffset;
  while (i < len) {
    const ch = text.charCodeAt(i);
    if (ch === CHAR_PIPE || ch === CHAR_COLON) {
      break;
    }
    if (ch === CHAR_BACKSLASH && i + 1 < len) {
      i += 2;
      continue;
    }
    i++;
  }
  if (i === startOffset) {
    return null;
  }
  return [text.slice(startOffset, i)];
};

export const ChoosePipe = createToken({
  name: 'ChoosePipe',
  pattern: '|',
  line_breaks: false,
});

export const ChooseColon = createToken({
  name: 'ChooseColon',
  pattern: ':',
  line_breaks: false,
});

export const ChooseSegment = createToken({
  name: 'ChooseSegment',
  pattern: matchChooseSegment,
  line_breaks: false,
});

export const allChooseTokens: TokenType[] = [
  ChoosePipe,
  ChooseColon,
  ChooseSegment,
];

export const chooseLexer = new Lexer(allChooseTokens, {
  positionTracking: 'onlyOffset',
});
