import { EmbeddedActionsParser, IToken } from 'chevrotain';
import {
  allScriptTokens,
  ArgKeyChunk,
  ArgStartToken,
  ArgValChunk,
  Colon,
  CommentToken,
  ContentChunk,
  Equals,
  HeadChunk,
  LineBreak,
  webgalLexer,
} from './tokens';

/** 基于 Chevrotain onlyOffset 的零行列开销源码字符区间（左闭右开） */
export interface OffsetRange {
  startOffset: number;
  endOffset: number;
}

/** 语法分析阶段产出的原始参数节点 */
export interface IRawArgNode {
  key: string;
  value?: string;
  range: OffsetRange;
}

/** 语法分析阶段产出的单行语句 AST 节点 */
export interface IRawSentenceNode {
  head: string;
  hasColon: boolean;
  content: string;
  args: IRawArgNode[];
  comment: string;
  hasComment: boolean;
  lineNumber: number;
  range: OffsetRange;
}

function tokenText(token: IToken): string {
  return (token.payload as string | undefined) ?? token.image;
}

function tokenEnd(token: IToken): number {
  return token.startOffset + token.image.length;
}

/**
 * 基于 Chevrotain EmbeddedActionsParser 的 WebGAL LL(1) 语法分析器。
 * 词法与语法严格分离，不硬编码任何指令关键字，使自定义指令无需重编译文法即可热插拔。
 */
class WebGALScriptParser extends EmbeddedActionsParser {
  constructor() {
    super(allScriptTokens, {
      maxLookahead: 1,
      recoveryEnabled: false,
    });
    this.performSelfAnalysis();
  }

  /** scene := line (LineBreak line)* */
  public scene = this.RULE(
    'scene',
    (
      startLineNumber = 0,
      baseOffset = 0,
      chunkLength = 0,
    ): IRawSentenceNode[] => {
      const lines: IRawSentenceNode[] = [];
      let lineNumber = startLineNumber;
      let lineStartOffset = baseOffset;

      lines.push(
        this.SUBRULE(this.line, {
          ARGS: [lineNumber++, baseOffset, lineStartOffset],
        }),
      );
      this.MANY(() => {
        const lb = this.CONSUME(LineBreak);
        this.ACTION(() => {
          lines[lines.length - 1].range.endOffset = baseOffset + lb.startOffset;
          lineStartOffset = baseOffset + tokenEnd(lb);
        });
        lines.push(
          this.SUBRULE2(this.line, {
            ARGS: [lineNumber++, baseOffset, lineStartOffset],
          }),
        );
      });
      this.ACTION(() => {
        lines[lines.length - 1].range.endOffset = baseOffset + chunkLength;
      });
      return lines;
    },
  );

  /** line := HeadChunk? (Colon ContentChunk?)? argItem* CommentToken? */
  public line = this.RULE(
    'line',
    (
      lineNumber: number,
      baseOffset: number,
      lineStartOffset: number,
    ): IRawSentenceNode => {
      let head = '';
      let hasColon = false;
      let content = '';
      const args: IRawArgNode[] = [];
      let comment = '';
      hasColon = false;
      let hasComment = false;

      this.OPTION(() => {
        head = tokenText(this.CONSUME(HeadChunk));
      });

      this.OPTION2(() => {
        this.CONSUME(Colon);
        hasColon = true;
        this.OPTION3(() => {
          content = tokenText(this.CONSUME(ContentChunk));
        });
      });

      this.MANY(() => {
        args.push(this.SUBRULE(this.argItem, { ARGS: [baseOffset] }));
      });

      this.OPTION4(() => {
        const commentTok = this.CONSUME(CommentToken);
        hasComment = true;
        comment = commentTok.image.slice(1);
      });

      return {
        head,
        hasColon,
        content,
        args,
        comment,
        hasComment,
        lineNumber,
        range: { startOffset: lineStartOffset, endOffset: lineStartOffset },
      };
    },
  );

  /** argItem := ArgStartToken ArgKeyChunk? (Equals ArgValChunk?)? */
  public argItem = this.RULE('argItem', (baseOffset: number): IRawArgNode => {
    const startTok = this.CONSUME(ArgStartToken);
    let endOffset = baseOffset + tokenEnd(startTok);
    let key = '';
    let value: string | undefined;

    this.OPTION(() => {
      const keyTok = this.CONSUME(ArgKeyChunk);
      key = tokenText(keyTok);
      endOffset = baseOffset + tokenEnd(keyTok);
    });

    this.OPTION2(() => {
      const eqTok = this.CONSUME(Equals);
      endOffset = baseOffset + tokenEnd(eqTok);
      value = '';
      this.OPTION3(() => {
        const valTok = this.CONSUME(ArgValChunk);
        value = tokenText(valTok);
        endOffset = baseOffset + tokenEnd(valTok);
      });
    });

    return {
      key,
      value,
      range: { startOffset: baseOffset + startTok.startOffset, endOffset },
    };
  });
}

const scriptParserInstance = new WebGALScriptParser();

/** 每批送入 Chevrotain 的最大行数，避免超长脚本一次性生成十万级 Token 触发老生代 GC */
const CHUNK_MAX_LINES = 1024;

function createFallbackLineNode(
  rawLine: string,
  lineNumber: number,
  startOffset: number,
): IRawSentenceNode {
  return {
    head: '',
    hasColon: false,
    content: '',
    args: [],
    comment: rawLine,
    hasComment: rawLine.length > 0,
    lineNumber,
    range: { startOffset, endOffset: startOffset + rawLine.length },
  };
}

function parseSingleLineSafe(
  rawLine: string,
  lineNumber: number,
  startOffset: number,
): IRawSentenceNode {
  const lexResult = webgalLexer.tokenize(rawLine);
  if (lexResult.errors.length > 0) {
    return createFallbackLineNode(rawLine, lineNumber, startOffset);
  }
  scriptParserInstance.input = lexResult.tokens;
  const nodes = scriptParserInstance.scene(
    lineNumber,
    startOffset,
    rawLine.length,
  );
  if (scriptParserInstance.errors.length > 0 || !nodes || nodes.length !== 1) {
    return createFallbackLineNode(rawLine, lineNumber, startOffset);
  }
  return nodes[0];
}

function parseChunk(
  chunk: string,
  startLineNumber: number,
  baseOffset: number,
): IRawSentenceNode[] {
  const lexResult = webgalLexer.tokenize(chunk);
  if (lexResult.errors.length === 0) {
    scriptParserInstance.input = lexResult.tokens;
    const nodes = scriptParserInstance.scene(
      startLineNumber,
      baseOffset,
      chunk.length,
    );
    if (scriptParserInstance.errors.length === 0 && Array.isArray(nodes)) {
      return nodes;
    }
  }
  // 单行语法异常降级：逐行独立解析，防止局部非法输入导致整块返回 undefined 崩溃
  const lines = chunk.split('\n');
  const recovered: IRawSentenceNode[] = [];
  let offset = baseOffset;
  for (let i = 0; i < lines.length; i++) {
    recovered.push(parseSingleLineSafe(lines[i], startLineNumber + i, offset));
    offset += lines[i].length + 1;
  }
  return recovered;
}

/**
 * 按行分块流式调用 Chevrotain 词法与语法分析器，保持峰值 Token 内存恒定。
 */
export function parseRawSceneChunked(
  preprocessedText: string,
  onNode: (node: IRawSentenceNode) => void,
): void {
  const normalized =
    preprocessedText.indexOf('\r') === -1
      ? preprocessedText
      : preprocessedText.replaceAll('\r', '');

  let chunkStart = 0;
  let lineOffset = 0;
  const len = normalized.length;

  while (true) {
    let pos = chunkStart;
    let lineCount = 0;
    let newlineIdx = -1;

    while (lineCount < CHUNK_MAX_LINES) {
      newlineIdx = normalized.indexOf('\n', pos);
      if (newlineIdx === -1) {
        break;
      }
      lineCount++;
      if (lineCount === CHUNK_MAX_LINES) {
        break;
      }
      pos = newlineIdx + 1;
    }

    if (newlineIdx === -1) {
      const nodes = parseChunk(
        normalized.slice(chunkStart),
        lineOffset,
        chunkStart,
      );
      for (let i = 0; i < nodes.length; i++) {
        onNode(nodes[i]);
      }
      break;
    }

    const nodes = parseChunk(
      normalized.slice(chunkStart, newlineIdx),
      lineOffset,
      chunkStart,
    );
    for (let i = 0; i < nodes.length; i++) {
      onNode(nodes[i]);
    }
    lineOffset += nodes.length;
    chunkStart = newlineIdx + 1;
    if (chunkStart > len) {
      break;
    }
  }
}

export function parseRawScene(preprocessedText: string): IRawSentenceNode[] {
  const result: IRawSentenceNode[] = [];
  parseRawSceneChunked(preprocessedText, (node) => {
    result.push(node);
  });
  return result;
}
