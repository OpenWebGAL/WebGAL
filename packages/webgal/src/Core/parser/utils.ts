import { CommandId, ISentence } from '@/Core/controller/scene/sceneInterface';
import { IPerform } from '@/Core/Modules/perform/performInterface';
import type { ResourceRequest } from '@/Core/controller/stage/pixi/assets/resourceTypes';
import type { CommandArgType, KernelCommandRegistration, RestorePerformFn } from '@/Core/kernel/extensionTypes';
import { kernelCommandRegistry } from '@/Core/kernel/commandRegistry';

export type ScriptFunction = (sentence: ISentence) => IPerform;

export interface ScriptConfig {
  scriptType: CommandId;
  scriptFunction: ScriptFunction;
  next?: boolean;
  args?: readonly CommandArgType[];
  parserHooks?: KernelCommandRegistration['parserHooks'];
  savesBacklog?: boolean | ((sentence: ISentence) => boolean);
  prefetchPixi?: (sentence: ISentence) => ResourceRequest[];
  skipOnRestore?: boolean;
  restorePerform?: RestorePerformFn;
}

export interface IConfigInterface extends ScriptConfig {
  scriptString: string;
}

export function ScriptConfig(
  scriptType: CommandId,
  scriptFunction: ScriptFunction,
  config?: Omit<ScriptConfig, 'scriptType' | 'scriptFunction'>,
): ScriptConfig {
  return { scriptType, scriptFunction, ...config };
}

export const scriptRegistry: Record<string, IConfigInterface> = {};

export function defineScripts<R extends Record<string, Omit<IConfigInterface, 'scriptString'>>>(
  record: R,
): {
  [K in keyof R]: IConfigInterface;
} {
  const result = {} as Record<keyof R, IConfigInterface>;
  for (const [key, config] of Object.entries(record)) {
    const id = config.scriptType;
    const entry: IConfigInterface = { scriptString: id, ...config };
    result[key as keyof R] = scriptRegistry[id] = entry;
    kernelCommandRegistry.register('@webgal/core', {
      id,
      autoNext: config.next,
      args: config.args,
      parserHooks: config.parserHooks,
      execute: (ctx) => config.scriptFunction(ctx.sentence),
      savesBacklog: config.savesBacklog,
      prefetchPixi: config.prefetchPixi,
      skipOnRestore: config.skipOnRestore,
      restorePerform: config.restorePerform,
    });
  }
  return result;
}
