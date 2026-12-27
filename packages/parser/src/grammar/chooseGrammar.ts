import { EmbeddedActionsParser } from 'chevrotain';
import { fileType } from '../interface/assets';
import {
  allChooseTokens,
  ChooseColon,
  chooseLexer,
  ChoosePipe,
  ChooseSegment,
} from './tokens';

/** choose 语句中单个选项的 AST 节点 */
export interface IChooseOptionNode {
  label: string;
  target: string;
}

/**
 * choose 选项列表子语法解析器，正式处理未转义 `|` 与 `:` 分隔以及 `\|` / `\:` 转义。
 */
class WebGALChooseParser extends EmbeddedActionsParser {
  constructor() {
    super(allChooseTokens, {
      maxLookahead: 1,
      recoveryEnabled: false,
    });
    this.performSelfAnalysis();
  }

  /** chooseList := chooseOption (ChoosePipe chooseOption)* */
  public chooseList = this.RULE('chooseList', (): IChooseOptionNode[] => {
    const options: IChooseOptionNode[] = [];
    options.push(this.SUBRULE(this.chooseOption));
    this.MANY(() => {
      this.CONSUME(ChoosePipe);
      options.push(this.SUBRULE2(this.chooseOption));
    });
    return options;
  });

  /** chooseOption := ChooseSegment? (ChooseColon ChooseSegment? (ChooseColon ChooseSegment?)*)? */
  public chooseOption = this.RULE('chooseOption', (): IChooseOptionNode => {
    let label = '';
    let target = '';

    this.OPTION(() => {
      label = this.CONSUME(ChooseSegment).image;
    });

    this.OPTION2(() => {
      this.CONSUME(ChooseColon);
      this.OPTION3(() => {
        target = this.CONSUME2(ChooseSegment).image;
      });
      // 若同一选项内出现多余未转义冒号，沿用原实现忽略后续段
      this.MANY(() => {
        this.CONSUME2(ChooseColon);
        this.OPTION4(() => {
          this.CONSUME3(ChooseSegment);
        });
      });
    });

    return { label, target };
  });
}

const chooseParserInstance = new WebGALChooseParser();

/** 将 choose 语句内容解析为结构化选项数组 */
export function parseChooseOptions(contentRaw: string): IChooseOptionNode[] {
  if (contentRaw === '') {
    return [];
  }
  const lexResult = chooseLexer.tokenize(contentRaw);
  chooseParserInstance.input = lexResult.tokens;
  return chooseParserInstance.chooseList();
}

/** 格式化 choose 内容并将含 `.` 的场景文件名目标交由 assetSetter 解析 */
export function parseChooseContent(
  contentRaw: string,
  assetSetter: (fileName: string, assetType: fileType) => string,
): string {
  const options = parseChooseOptions(contentRaw);
  return options
    .map(({ label, target }) => {
      const resolvedTarget = target.includes('.')
        ? assetSetter(target, fileType.scene)
        : target;
      return `${label}:${resolvedTarget}`;
    })
    .join('|');
}

/** 提取 choose 内容中指向场景文件（含 `.`）的子场景列表 */
export function scanChooseSubScenes(content: string): string[] {
  const subScenes: string[] = [];
  for (const { target } of parseChooseOptions(content)) {
    if (target.includes('.')) {
      subScenes.push(target);
    }
  }
  return subScenes;
}
