import type SceneParser from 'webgal-parser';
import { fileType, type CommandArgSchema as ParserArgSchema } from 'webgal-parser';
import { BUILTIN_COMMANDS, CommandId, ISentence } from '@/Core/controller/scene/sceneInterface';
import { createNonePerform, IPerform } from '@/Core/Modules/perform/performInterface';
import type { ResourceRequest } from '@/Core/controller/stage/pixi/assets/resourceTypes';
import { stageStateManager } from '@/Core/Modules/stage/stageStateManager';
import { logger } from '@/Core/util/logger';
import type { GameAssetKind, JsonValue, PluginContext } from './types';
import type {
  CommandArgType,
  CommandExecutionContext,
  CommandExtensionPatch,
  KernelCommandRegistration,
  RestorePerformFn,
  ScriptExecutorFn,
  ScriptExecutorMiddleware,
} from './extensionTypes';

const ASSET_KIND_TO_FILE_TYPE: Record<GameAssetKind, fileType> = {
  background: fileType.background,
  bgm: fileType.bgm,
  figure: fileType.figure,
  scene: fileType.scene,
  tex: fileType.tex,
  vocal: fileType.vocal,
  video: fileType.video,
};

function toParserArgSchemas(args?: readonly CommandArgType[]): ParserArgSchema[] | undefined {
  if (!args || args.length === 0) return undefined;
  return args.map((item) => ({
    key: item.key,
    type: item.type,
    default: item.default,
    options: item.options,
    assetType: item.assetKind ? ASSET_KIND_TO_FILE_TYPE[item.assetKind] : undefined,
  }));
}

interface StoredCommandEntry {
  ownerPluginId: string;
  registration: KernelCommandRegistration;
}

export class KernelCommandRegistry {
  private parser: SceneParser | null = null;
  private pluginContextResolver: ((pluginId: string) => PluginContext) | null = null;
  private readonly entries = new Map<CommandId, StoredCommandEntry>();
  private readonly middlewares = new Map<CommandId, ScriptExecutorMiddleware[]>();
  private readonly extraPrefetchers = new Map<CommandId, Array<(sentence: ISentence) => ResourceRequest[]>>();

  public bindParser(parser: SceneParser): void {
    this.parser = parser;
    for (const [, { registration }] of this.entries) {
      this.syncRegistrationToParser(registration);
    }
  }

  public setPluginContextResolver(resolver: (pluginId: string) => PluginContext): void {
    this.pluginContextResolver = resolver;
  }

  private syncRegistrationToParser(reg: KernelCommandRegistration): void {
    if (!this.parser) return;
    this.parser.registerCommand({
      scriptString: reg.id,
      scriptType: reg.id,
      autoNext: reg.autoNext,
      assetType: reg.contentAssetKind ? ASSET_KIND_TO_FILE_TYPE[reg.contentAssetKind] : undefined,
      preserveNone: reg.preserveNone,
      argsSchema: toParserArgSchemas(reg.args),
      ...reg.parserHooks,
    });
  }

  public register(ownerPluginId: string, registration: KernelCommandRegistration): void {
    this.entries.set(registration.id, { ownerPluginId, registration });
    this.syncRegistrationToParser(registration);
  }

  public wrapExecutor(commandId: CommandId, middleware: ScriptExecutorMiddleware): void {
    const list = this.middlewares.get(commandId) ?? [];
    list.push(middleware);
    this.middlewares.set(commandId, list);
  }

  public extend(commandId: CommandId, patch: CommandExtensionPatch): void {
    this.parser?.extendCommand(commandId, {
      argsSchema: toParserArgSchemas(patch.args),
      parseArgs: patch.parseArgs,
      scanAssets: patch.scanAssets,
    });

    if (patch.prefetchPixi) {
      const list = this.extraPrefetchers.get(commandId) ?? [];
      list.push(patch.prefetchPixi);
      this.extraPrefetchers.set(commandId, list);
    }
  }

  public createExecutionContext(sentence: ISentence, pluginId: string): CommandExecutionContext {
    const plugin = this.pluginContextResolver ? this.pluginContextResolver(pluginId) : ({ pluginId } as PluginContext);

    return {
      sentence,
      pluginId,
      getCalculationPluginState: <T extends JsonValue = JsonValue>() => stageStateManager.getPluginState<T>(pluginId),
      setCalculationPluginState: <T extends JsonValue = JsonValue>(next: T | ((prev: T | undefined) => T)) =>
        stageStateManager.setPluginState<T>(pluginId, next),
      getStageVar: (key: string) => stageStateManager.getCalculationStageState().GameVar[key] as JsonValue | undefined,
      setStageVar: (key: string, value: string | number | boolean) => stageStateManager.setStageVar({ key, value }),
      commitStageState: () => stageStateManager.commit(),
      plugin,
    };
  }

  public executeCommand(sentence: ISentence): IPerform {
    const entry = this.entries.get(sentence.command);
    if (!entry) {
      logger.warn(`指令 "${sentence.command}" 未注册对应的脚本执行器，已安全跳过`);
      return createNonePerform();
    }

    const ctx = this.createExecutionContext(sentence, entry.ownerPluginId);
    const chain = this.middlewares.get(sentence.command);
    if (!chain || chain.length === 0) {
      return entry.registration.execute(ctx);
    }

    let dispatch: () => IPerform = () => entry.registration.execute(ctx);
    for (let i = 0; i < chain.length; i++) {
      const mw = chain[i];
      const next = dispatch;
      dispatch = () => mw(ctx, next);
    }
    return dispatch();
  }

  public shouldSaveBacklog(sentence: ISentence): boolean {
    const rule = this.entries.get(sentence.command)?.registration.savesBacklog;
    if (typeof rule === 'function') return rule(sentence);
    if (typeof rule === 'boolean') return rule;
    return sentence.command === BUILTIN_COMMANDS.say;
  }

  public shouldSkipOnRestore(sentence: ISentence): boolean {
    return Boolean(this.entries.get(sentence.command)?.registration.skipOnRestore);
  }

  public getRestorePerform(sentence: ISentence): RestorePerformFn | undefined {
    return this.entries.get(sentence.command)?.registration.restorePerform;
  }

  public collectPixiPrefetchRequests(sentence: ISentence): ResourceRequest[] {
    const base = this.entries.get(sentence.command)?.registration.prefetchPixi?.(sentence) ?? [];
    const extras = this.extraPrefetchers.get(sentence.command);
    if (!extras || extras.length === 0) return base;
    return [...base, ...extras.flatMap((fn) => fn(sentence))];
  }

  public getExecutor(commandId: CommandId): ScriptExecutorFn | undefined {
    return this.entries.get(commandId)?.registration.execute;
  }

  public has(commandId: CommandId): boolean {
    return this.entries.has(commandId);
  }
}

export const kernelCommandRegistry = new KernelCommandRegistry();
