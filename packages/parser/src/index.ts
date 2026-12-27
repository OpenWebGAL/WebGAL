import {
  ADD_NEXT_ARG_LIST,
  SCRIPT_CONFIG,
  ConfigMap,
  ConfigItem,
} from './config/scriptConfig';
import { configParser, WebgalConfig } from './configParser/configParser';
import { fileType } from './interface/assets';
import {
  arg,
  BUILTIN_COMMANDS,
  BuiltInCommandId,
  CommandId,
  commandType,
  IAsset,
  IScene,
  ISentence,
  normalizeLegacyCommandId,
} from './interface/sceneInterface';
import { sceneParser } from './sceneParser';
import { IWebGALStyleObj, scss2cssinjsParser } from './styleParser';
import {
  isLineBreakPlaceholder,
  sceneTextPreProcess,
  WEBGAL_LINE_BREAK_MARK,
} from './sceneTextPreProcessor';
import {
  CommandArgSchema,
  CommandDefinition,
  CommandExtensionPatch,
  CommandParseContext,
  CommandRegistry,
  CommandScanContext,
  defineCommand,
  ResolvedCommandDefinition,
} from './registry/commandRegistry';
import {
  IRawArgNode,
  IRawSentenceNode,
  OffsetRange,
  parseRawScene,
} from './grammar/scriptGrammar';
import { IChooseOptionNode, parseChooseOptions } from './grammar/chooseGrammar';

export default class SceneParser {
  private readonly registry: CommandRegistry;

  constructor(
    private readonly assetsPrefetcher:
      | ((assetList: IAsset[]) => void)
      | undefined,
    private readonly assetSetter: (
      fileName: string,
      assetType: fileType,
    ) => string,
    private readonly ADD_NEXT_ARG_LIST: CommandId[] = [],
    SCRIPT_CONFIG_INPUT:
      | CommandDefinition[]
      | ConfigItem[]
      | ConfigMap = SCRIPT_CONFIG,
  ) {
    this.registry = new CommandRegistry(
      SCRIPT_CONFIG_INPUT as
        | CommandDefinition[]
        | Map<string, CommandDefinition>,
      ADD_NEXT_ARG_LIST,
    );
  }

  /** 注册单条自定义指令（也可覆盖同名内置指令的语义行为） */
  registerCommand(definition: CommandDefinition): this {
    this.registry.register(definition);
    return this;
  }

  /** 批量注册自定义指令 */
  registerCommands(definitions: CommandDefinition[]): this {
    this.registry.registerAll(definitions);
    return this;
  }

  /** 注销已注册的指令 */
  unregisterCommand(scriptString: string): boolean {
    return this.registry.unregister(scriptString);
  }

  /** 为已注册指令叠加附加参数 Schema 或解析/扫描钩子，返回精确卸载函数 */
  extendCommand(
    scriptString: string,
    patch: CommandExtensionPatch,
  ): () => void {
    return this.registry.extend(scriptString, patch);
  }

  /** 查询已注册的指令定义 */
  getCommand(scriptString: string): ResolvedCommandDefinition | undefined {
    return this.registry.get(scriptString);
  }

  parse(rawScene: string, sceneName: string, sceneUrl: string): IScene {
    return sceneParser(
      rawScene,
      sceneName,
      sceneUrl,
      this.assetsPrefetcher,
      this.assetSetter,
      this.ADD_NEXT_ARG_LIST,
      this.registry,
    );
  }

  /** 仅运行预处理与 Chevrotain 语法分析，返回带字符偏移区间的逐行原始 AST */
  parseAst(rawScene: string): IRawSentenceNode[] {
    return parseRawScene(sceneTextPreProcess(rawScene));
  }

  parseConfig(configText: string): WebgalConfig {
    return configParser(configText);
  }

  stringifyConfig(config: WebgalConfig): string {
    return config.reduce(
      (previousValue, curr) =>
        previousValue +
        `${curr.command}:${curr.args.join('|')}${
          curr.options.length <= 0
            ? ''
            : curr.options.reduce(
                (p, c) => p + ' -' + c.key + '=' + c.value,
                '',
              )
        };\n`,
      '',
    );
  }

  parseScssToWebgalStyleObj(scssString: string): IWebGALStyleObj {
    return scss2cssinjsParser(scssString);
  }
}

export {
  ADD_NEXT_ARG_LIST,
  SCRIPT_CONFIG,
  BUILTIN_COMMANDS,
  commandType,
  normalizeLegacyCommandId,
  fileType,
  sceneTextPreProcess,
  isLineBreakPlaceholder,
  WEBGAL_LINE_BREAK_MARK,
  CommandRegistry,
  defineCommand,
  parseRawScene,
  parseChooseOptions,
};

export type {
  BuiltInCommandId,
  CommandId,
  arg,
  IAsset,
  ISentence,
  IScene,
  WebgalConfig,
  ConfigItem,
  ConfigMap,
  CommandArgSchema,
  CommandDefinition,
  CommandExtensionPatch,
  CommandParseContext,
  CommandScanContext,
  ResolvedCommandDefinition,
  OffsetRange,
  IRawArgNode,
  IRawSentenceNode,
  IChooseOptionNode,
};
