import {
  parseChooseContent,
  scanChooseSubScenes,
} from '../grammar/chooseGrammar';
import { fileType } from '../interface/assets';
import {
  arg,
  BUILTIN_COMMANDS,
  CommandId,
  IAsset,
} from '../interface/sceneInterface';

export type AssetSetter = (fileName: string, assetType: fileType) => string;

export type CommandArgPrimitive = string | number | boolean;

export interface CommandArgSchema {
  key: string;
  type: 'boolean' | 'number' | 'string' | 'enum' | 'asset' | 'json';
  default?: CommandArgPrimitive;
  options?: readonly string[];
  assetType?: fileType;
}

/** 传递给指令内容/参数自定义钩子的解析上下文 */
export interface CommandParseContext {
  commandRaw: string;
  hasColon: boolean;
  assetSetter: AssetSetter;
  lineNumber: number;
}

/** 传递给指令资源/子场景扫描钩子的上下文 */
export interface CommandScanContext {
  command: CommandId;
  commandRaw: string;
  lineNumber: number;
}

/**
 * 指令元数据定义：以字符串指令标识统一驱动内置与插件指令的解析、参数转型与资源扫描。
 */
export interface CommandDefinition {
  scriptString: string;
  /** 指令唯一字符串标识；省略时默认取 scriptString 本身 */
  scriptType?: CommandId;
  autoNext?: boolean;
  assetType?: fileType;
  collectAsset?: boolean;
  isSubScene?: boolean;
  preserveNone?: boolean;
  argsSchema?: readonly CommandArgSchema[];
  parseContent?: (contentRaw: string, ctx: CommandParseContext) => string;
  parseArgs?: (args: arg[], ctx: CommandParseContext) => arg[];
  scanAssets?: (
    content: string,
    args: arg[],
    ctx: CommandScanContext,
  ) => IAsset[];
  scanSubScenes?: (
    content: string,
    args: arg[],
    ctx: CommandScanContext,
  ) => string[];
}

export interface ResolvedCommandDefinition extends CommandDefinition {
  scriptType: CommandId;
  argsSchemaMap?: ReadonlyMap<string, CommandArgSchema>;
}

/** 多插件对同一条已注册指令追加参数 Schema 或扫描钩子的叠加补丁 */
export interface CommandExtensionPatch {
  argsSchema?: readonly CommandArgSchema[];
  parseArgs?: (args: arg[], ctx: CommandParseContext) => arg[];
  scanAssets?: (
    content: string,
    args: arg[],
    ctx: CommandScanContext,
  ) => IAsset[];
  scanSubScenes?: (
    content: string,
    args: arg[],
    ctx: CommandScanContext,
  ) => string[];
}

export function defineCommand(
  definition: CommandDefinition,
): CommandDefinition {
  return definition;
}

function scanSayAssets(
  _content: string,
  args: arg[],
  ctx: CommandScanContext,
): IAsset[] {
  const assets: IAsset[] = [];
  for (const item of args) {
    if (item.key === 'vocal') {
      const value = item.value as string;
      assets.push({
        name: value,
        url: value,
        lineNumber: ctx.lineNumber,
        type: fileType.vocal,
      });
    }
  }
  return assets;
}

type BuiltinDefaults = Omit<CommandDefinition, 'scriptString' | 'scriptType'>;

const BUILTIN_BEHAVIOR_MAP = new Map<CommandId, BuiltinDefaults>([
  [BUILTIN_COMMANDS.say, { scanAssets: scanSayAssets }],
  [
    BUILTIN_COMMANDS.changeBg,
    { assetType: fileType.background, collectAsset: true },
  ],
  [
    BUILTIN_COMMANDS.changeFigure,
    { assetType: fileType.figure, collectAsset: true },
  ],
  [
    BUILTIN_COMMANDS.changeFigureDiff,
    { assetType: fileType.figure, collectAsset: true },
  ],
  [
    BUILTIN_COMMANDS.miniAvatar,
    { assetType: fileType.figure, collectAsset: true },
  ],
  [BUILTIN_COMMANDS.bgm, { assetType: fileType.bgm, collectAsset: true }],
  [BUILTIN_COMMANDS.video, { assetType: fileType.video, collectAsset: true }],
  [
    BUILTIN_COMMANDS.playEffect,
    { assetType: fileType.vocal, collectAsset: false },
  ],
  [
    BUILTIN_COMMANDS.unlockBgm,
    { assetType: fileType.bgm, collectAsset: false },
  ],
  [
    BUILTIN_COMMANDS.unlockCg,
    { assetType: fileType.background, collectAsset: false },
  ],
  [
    BUILTIN_COMMANDS.changeScene,
    { assetType: fileType.scene, isSubScene: true },
  ],
  [BUILTIN_COMMANDS.callScene, { assetType: fileType.scene, isSubScene: true }],
  [
    BUILTIN_COMMANDS.choose,
    {
      parseContent: (raw, ctx) => parseChooseContent(raw, ctx.assetSetter),
      scanSubScenes: (content) => scanChooseSubScenes(content),
    },
  ],
]);

function buildResolvedDefinition(
  base: CommandDefinition,
  patches: readonly CommandExtensionPatch[],
): ResolvedCommandDefinition {
  const scriptType = base.scriptType ?? base.scriptString;
  const defaults = BUILTIN_BEHAVIOR_MAP.get(scriptType);
  const merged: CommandDefinition = defaults
    ? { ...defaults, ...base, scriptType }
    : { ...base, scriptType };

  const schemaMap = new Map<string, CommandArgSchema>();
  for (const s of merged.argsSchema ?? []) schemaMap.set(s.key, s);
  for (const p of patches) {
    for (const s of p.argsSchema ?? []) schemaMap.set(s.key, s);
  }

  const parseArgsFns = [
    merged.parseArgs,
    ...patches.map((p) => p.parseArgs),
  ].filter(Boolean) as NonNullable<CommandDefinition['parseArgs']>[];
  const scanAssetsFns = [
    merged.scanAssets,
    ...patches.map((p) => p.scanAssets),
  ].filter(Boolean) as NonNullable<CommandDefinition['scanAssets']>[];
  const scanSubScenesFns = [
    merged.scanSubScenes,
    ...patches.map((p) => p.scanSubScenes),
  ].filter(Boolean) as NonNullable<CommandDefinition['scanSubScenes']>[];

  return {
    ...merged,
    scriptType,
    argsSchemaMap: schemaMap.size > 0 ? schemaMap : undefined,
    parseArgs:
      parseArgsFns.length === 0
        ? undefined
        : (args, ctx) => parseArgsFns.reduce((acc, fn) => fn(acc, ctx), args),
    scanAssets:
      scanAssetsFns.length === 0
        ? undefined
        : (content, args, ctx) =>
            scanAssetsFns.flatMap((fn) => fn(content, args, ctx)),
    scanSubScenes:
      scanSubScenesFns.length === 0
        ? undefined
        : (content, args, ctx) =>
            scanSubScenesFns.flatMap((fn) => fn(content, args, ctx)),
  };
}

/**
 * 可扩展指令注册表：支持动态注册/注销自定义指令，以及多个插件对同一指令叠加钩子与参数 Schema。
 */
export class CommandRegistry {
  private readonly baseByName = new Map<string, CommandDefinition>();
  private readonly patchesByName = new Map<string, CommandExtensionPatch[]>();
  private readonly resolvedByName = new Map<
    string,
    ResolvedCommandDefinition
  >();
  private readonly autoNextTypes: Set<CommandId>;

  constructor(
    configInput: CommandDefinition[] | Map<string, CommandDefinition>,
    autoNextList: CommandId[] = [],
  ) {
    this.autoNextTypes = new Set(autoNextList);
    if (Array.isArray(configInput)) {
      for (const item of configInput) {
        this.register(item);
      }
    } else {
      for (const [name, item] of configInput.entries()) {
        this.baseByName.set(name, item);
        this.rebuild(name);
      }
    }
  }

  private rebuild(scriptString: string): void {
    const base = this.baseByName.get(scriptString);
    if (!base) {
      this.resolvedByName.delete(scriptString);
      return;
    }
    const patches = this.patchesByName.get(scriptString) ?? [];
    this.resolvedByName.set(
      scriptString,
      buildResolvedDefinition(base, patches),
    );
  }

  register(definition: CommandDefinition): void {
    this.baseByName.set(definition.scriptString, definition);
    this.rebuild(definition.scriptString);
  }

  registerAll(definitions: CommandDefinition[]): void {
    for (const def of definitions) {
      this.register(def);
    }
  }

  unregister(scriptString: string): boolean {
    const existed = this.baseByName.delete(scriptString);
    this.resolvedByName.delete(scriptString);
    return existed;
  }

  extend(scriptString: string, patch: CommandExtensionPatch): () => void {
    const list = this.patchesByName.get(scriptString) ?? [];
    list.push(patch);
    this.patchesByName.set(scriptString, list);
    this.rebuild(scriptString);
    return () => {
      const current = this.patchesByName.get(scriptString);
      if (!current) return;
      const idx = current.indexOf(patch);
      if (idx >= 0) {
        current.splice(idx, 1);
        if (current.length === 0) this.patchesByName.delete(scriptString);
        this.rebuild(scriptString);
      }
    };
  }

  get(scriptString: string): ResolvedCommandDefinition | undefined {
    return this.resolvedByName.get(scriptString);
  }

  has(scriptString: string): boolean {
    return this.resolvedByName.has(scriptString);
  }

  shouldAutoNext(type: CommandId, def?: CommandDefinition): boolean {
    if (def?.autoNext !== undefined) {
      return def.autoNext;
    }
    return this.autoNextTypes.has(type);
  }

  getBuiltinDefaults(type: CommandId): BuiltinDefaults | undefined {
    return BUILTIN_BEHAVIOR_MAP.get(type);
  }
}
