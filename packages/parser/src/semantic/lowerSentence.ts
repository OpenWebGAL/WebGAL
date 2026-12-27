import { IRawSentenceNode } from '../grammar/scriptGrammar';
import { fileType } from '../interface/assets';
import {
  arg,
  BUILTIN_COMMANDS,
  CommandId,
  IAsset,
  ISentence,
} from '../interface/sceneInterface';
import {
  AssetSetter,
  CommandParseContext,
  CommandRegistry,
  CommandScanContext,
  ResolvedCommandDefinition,
} from '../registry/commandRegistry';
import { lowerArgs } from './lowerArgs';

/**
 * 将 Chevrotain 产出的单行 AST 节点结合指令注册表规约为最终的 ISentence。
 */
export function lowerSentence(
  node: IRawSentenceNode,
  registry: CommandRegistry,
  assetSetter: AssetSetter,
  collectAssets: boolean,
): ISentence {
  const { head, hasColon, args: rawArgs, comment, lineNumber } = node;

  // 空行或纯注释行提前返回 comment 语句
  if (!hasColon && rawArgs.length === 0 && head.trim() === '') {
    return {
      command: BUILTIN_COMMANDS.comment,
      commandRaw: 'comment',
      content: comment.trim(),
      args: [{ key: 'next', value: true }],
      sentenceAssets: [],
      subScene: [],
      inlineComment: '',
      startLine: lineNumber,
      endLine: lineNumber,
      isLineBreakHolder: false,
    };
  }

  const trimmedHead = head.trim();
  const def = hasColon
    ? registry.get(head)
    : registry.get(head) ?? registry.get(trimmedHead);
  const command: CommandId = def ? def.scriptType : BUILTIN_COMMANDS.say;
  const contentRaw = hasColon ? node.content.trim() : trimmedHead;

  let args: arg[] = [];
  if (hasColon && command === BUILTIN_COMMANDS.say && head !== 'say') {
    args.push({ key: 'speaker', value: head });
  }
  if (registry.shouldAutoNext(command, def)) {
    args.push({ key: 'next', value: true });
  }
  if (rawArgs.length > 0) {
    lowerArgs(rawArgs, assetSetter, args, def?.argsSchemaMap);
  }

  let parseCtx: CommandParseContext | undefined;
  const getParseCtx = (): CommandParseContext => {
    if (!parseCtx) {
      parseCtx = { commandRaw: trimmedHead, hasColon, assetSetter, lineNumber };
    }
    return parseCtx;
  };

  if (def?.parseArgs) {
    args = def.parseArgs(args, getParseCtx());
  }

  const content = resolveContent(contentRaw, def, assetSetter, getParseCtx);
  const sentenceAssets = collectAssets
    ? scanSentenceAssets(command, trimmedHead, content, args, def, lineNumber)
    : [];
  const subScene = collectAssets
    ? scanSentenceSubScenes(
        command,
        trimmedHead,
        content,
        args,
        def,
        lineNumber,
      )
    : [];

  return {
    command,
    commandRaw: trimmedHead,
    content,
    args,
    sentenceAssets,
    subScene,
    inlineComment: comment.trim(),
    startLine: lineNumber,
    endLine: lineNumber,
    isLineBreakHolder: false,
  };
}

function resolveContent(
  contentRaw: string,
  def: ResolvedCommandDefinition | undefined,
  assetSetter: AssetSetter,
  getParseCtx: () => CommandParseContext,
): string {
  if (!def?.preserveNone && (contentRaw === 'none' || contentRaw === '')) {
    return '';
  }
  if (def?.parseContent) {
    return def.parseContent(contentRaw, getParseCtx());
  }
  if (def?.assetType !== undefined) {
    return assetSetter(contentRaw, def.assetType);
  }
  return contentRaw;
}

function scanSentenceAssets(
  command: CommandId,
  commandRaw: string,
  content: string,
  args: arg[],
  def: ResolvedCommandDefinition | undefined,
  lineNumber: number,
): IAsset[] {
  let assets: IAsset[];
  if (def?.scanAssets) {
    const scanCtx: CommandScanContext = { command, commandRaw, lineNumber };
    assets = def.scanAssets(content, args, scanCtx);
  } else if (command === BUILTIN_COMMANDS.say) {
    assets = [];
    for (let i = 0; i < args.length; i++) {
      if (args[i].key === 'vocal') {
        const value = args[i].value as string;
        assets.push({
          name: value,
          url: value,
          lineNumber,
          type: fileType.vocal,
        });
      }
    }
  } else {
    assets = [];
  }

  if (
    def?.collectAsset &&
    def.assetType !== undefined &&
    content !== '' &&
    content !== 'none'
  ) {
    assets.push({
      name: content,
      url: content,
      lineNumber,
      type: def.assetType,
    });
  }

  // 若参数 Schema 中存在 asset 类型参数，一并自动收入预加载列表
  if (def?.argsSchemaMap) {
    for (let i = 0; i < args.length; i++) {
      const schema = def.argsSchemaMap.get(args[i].key);
      const val = args[i].value;
      if (
        schema?.type === 'asset' &&
        schema.assetType !== undefined &&
        typeof val === 'string' &&
        val !== ''
      ) {
        assets.push({
          name: val,
          url: val,
          lineNumber,
          type: schema.assetType,
        });
      }
    }
  }
  return assets;
}

function scanSentenceSubScenes(
  command: CommandId,
  commandRaw: string,
  content: string,
  args: arg[],
  def: ResolvedCommandDefinition | undefined,
  lineNumber: number,
): string[] {
  if (def?.scanSubScenes) {
    const scanCtx: CommandScanContext = { command, commandRaw, lineNumber };
    return def.scanSubScenes(content, args, scanCtx);
  }
  if (def?.isSubScene && content !== '') {
    return [content];
  }
  return [];
}
