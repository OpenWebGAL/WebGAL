import i18n from 'i18next';
import type { WebgalConfig } from 'webgal-parser';
import type { IGameVar } from '@/Core/Modules/stage/stageInterface';
import type { IOptionData } from '@/store/userDataInterface';
import type { JsonPrimitive, JsonValue } from './types';

const STRICT_DECIMAL_REGEX = /^[+-]?(?:(?:0|[1-9]\d*)(?:\.\d+)?|\.\d+)$/;

function coerceRawConfigArgs(args: string[]): string | number | boolean {
  if (args.length > 1) return args.join('|');
  const first = (args[0] ?? '').trim();
  const lower = first.toLowerCase();
  if (lower === 'true' || lower === 'false') return lower === 'true';
  if (first !== '' && STRICT_DECIMAL_REGEX.test(first)) return Number(first);
  return first;
}

class ConfigAndOptionsRegistry {
  private readonly pluginOptionDefaults = new Map<string, Record<string, JsonPrimitive>>();
  private readonly builtInOverrides: Array<Partial<Record<string, number | boolean>>> = [];
  private resolvedConfig: Record<string, JsonValue> = {};
  private hasStoredUserCache = false;

  public setHasStoredUserCache(hasCache: boolean): void {
    this.hasStoredUserCache = hasCache;
  }

  public hasUserCache(): boolean {
    return this.hasStoredUserCache;
  }

  public parseGameConfig(parsedConfig: WebgalConfig): IGameVar {
    const gameVar: IGameVar = {};
    const resolved: Record<string, JsonValue> = {};
    for (const item of parsedConfig) {
      const val = coerceRawConfigArgs(item.args ?? []);
      gameVar[item.command] = val;
      resolved[item.command] = item.args && item.args.length > 1 ? [...item.args] : val;
    }
    this.resolvedConfig = resolved;
    return gameVar;
  }

  public getConfigValue<T extends JsonValue = JsonValue>(key: string, fallback?: T): T | undefined {
    const val = this.resolvedConfig[key];
    return (val !== undefined ? val : fallback) as T | undefined;
  }

  public registerOptionDefaults(
    pluginId: string,
    defaults: Record<string, JsonPrimitive>,
    builtInOverrides?: Partial<Record<string, number | boolean>>,
  ): void {
    const prev = this.pluginOptionDefaults.get(pluginId) ?? {};
    this.pluginOptionDefaults.set(pluginId, { ...prev, ...defaults });
    if (builtInOverrides) {
      this.builtInOverrides.push(builtInOverrides);
    }
  }

  public buildEffectiveBuiltInOptionDefaults(initialDefaults: IOptionData): IOptionData {
    const base: IOptionData = { ...initialDefaults, pluginOptions: {} };
    for (const patch of this.builtInOverrides) {
      Object.assign(base, patch);
    }
    for (const [pluginId, defs] of this.pluginOptionDefaults) {
      base.pluginOptions![pluginId] = { ...defs };
    }
    return base;
  }

  public getPluginOptions<T extends Record<string, JsonPrimitive> = Record<string, JsonPrimitive>>(
    pluginId: string,
    optionData: IOptionData,
  ): Readonly<T> {
    const defaults = this.pluginOptionDefaults.get(pluginId) ?? {};
    const saved = optionData.pluginOptions?.[pluginId] ?? {};
    return Object.freeze({ ...defaults, ...saved }) as Readonly<T>;
  }

  public addI18nResources(languageCode: string, resources: Record<string, unknown>): void {
    i18n.addResourceBundle(languageCode, 'translation', resources, true, true);
  }
}

export const configAndOptionsRegistry = new ConfigAndOptionsRegistry();
