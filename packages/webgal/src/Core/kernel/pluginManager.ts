import { setStorage } from '@/Core/controller/storage/storageController';
import { stageStateManager } from '@/Core/Modules/stage/stageStateManager';
import { logger } from '@/Core/util/logger';
import { WebGAL } from '@/Core/WebGAL';
import { resolvePluginAssetUrl } from '@/sdk/globalPluginSdk';
import { webgalStore } from '@/store/store';
import { setOptionData, setPluginOptionData } from '@/store/userDataReducer';
import { audioAndUiRegistry, BUILT_IN_TOKENIZERS } from './audioUiRegistry';
import { kernelCommandRegistry } from './commandRegistry';
import { configAndOptionsRegistry } from './configAndOptionsRegistry';
import { registerExpressionFunction } from './expressionEvaluator';
import { kernelEvents } from './kernelEvents';
import { stagePluginRegistry } from './stageRegistry';
import type { GamePluginsConfig, JsonPrimitive, JsonValue, PluginContext, PluginLogger, WebgalPlugin } from './types';
import { viewportController } from './viewportController';

interface ActivePluginRecord {
  plugin: WebgalPlugin;
  ctx: PluginContext;
}

function createScopedLogger(pluginId: string): PluginLogger {
  const prefix = `[plugin:${pluginId}]`;
  return {
    debug: (msg, ...args) => logger.debug(`${prefix} ${msg}`, args[0]),
    info: (msg, ...args) => logger.info(`${prefix} ${msg}`, args[0]),
    warn: (msg, ...args) => logger.warn(`${prefix} ${msg}`, args[0]),
    error: (msg, ...args) => logger.error(`${prefix} ${msg}`, args[0]),
  };
}

async function fetchJsonOptional<T>(url: string): Promise<T | null> {
  if (typeof fetch === 'undefined') return null;
  try {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

function injectPluginStylesheet(pluginId: string, href: string): void {
  if (typeof document === 'undefined' || !document.head) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.type = 'text/css';
  link.href = href;
  link.setAttribute('data-webgal-plugin-style', pluginId);
  document.head.appendChild(link);
}

export class PluginManager {
  private readonly builtInPlugins: WebgalPlugin[] = [];
  private readonly activePlugins = new Map<string, ActivePluginRecord>();

  public constructor() {
    kernelCommandRegistry.setPluginContextResolver((pluginId) => this.getOrCreateContext(pluginId));
  }

  public registerBuiltInPlugin(plugin: WebgalPlugin): void {
    if (!this.builtInPlugins.some((p) => p.id === plugin.id)) {
      this.builtInPlugins.push(plugin);
    }
  }

  public getOrCreateContext(pluginId: string): PluginContext {
    const existing = this.activePlugins.get(pluginId);
    if (existing) return existing.ctx;
    return this.buildContext(pluginId, createScopedLogger(pluginId));
  }

  private buildContext(pluginId: string, scopedLogger: PluginLogger): PluginContext {
    return {
      pluginId,
      pluginBaseUrl: `./game/plugins/${pluginId}/`,
      logger: scopedLogger,
      resolveAssetUrl: (relPath) => resolvePluginAssetUrl(pluginId, relPath),
      getConfig: <T extends JsonValue = JsonValue>(key: string, fallback?: T) =>
        configAndOptionsRegistry.getConfigValue<T>(key, fallback),
      options: {
        initDefaults: (defaults, builtInOverrides) => {
          configAndOptionsRegistry.registerOptionDefaults(pluginId, defaults, builtInOverrides);
          const currentOptions = webgalStore.getState().userData.optionData;
          const savedPluginOpts = currentOptions.pluginOptions?.[pluginId] ?? {};
          for (const [key, val] of Object.entries(defaults)) {
            if (savedPluginOpts[key] === undefined) {
              webgalStore.dispatch(setPluginOptionData({ pluginId, key, value: val }));
            }
          }
          if (builtInOverrides && !configAndOptionsRegistry.hasUserCache()) {
            for (const [key, val] of Object.entries(builtInOverrides)) {
              if (val !== undefined) {
                webgalStore.dispatch(setOptionData({ key: key as any, value: val }));
              }
            }
          }
        },
        get: <T extends Record<string, JsonPrimitive> = Record<string, JsonPrimitive>>() =>
          configAndOptionsRegistry.getPluginOptions<T>(pluginId, webgalStore.getState().userData.optionData),
        set: (key: string, value: JsonPrimitive) => {
          webgalStore.dispatch(setPluginOptionData({ pluginId, key, value }));
          setStorage();
          viewportController.requestLayoutUpdate();
        },
      },
      i18n: {
        addResources: (lang, res) => configAndOptionsRegistry.addI18nResources(lang, res),
      },
      viewport: viewportController,
      assets: {
        registerResourceKind: (desc) => stagePluginRegistry.registerResourceKind(desc),
      },
      stage: {
        get computeFigureLayout() {
          return stagePluginRegistry.computeFigureLayout;
        },
        set computeFigureLayout(fn) {
          stagePluginRegistry.computeFigureLayout = fn;
        },
        registerFigureRenderer: (adapter) => stagePluginRegistry.registerFigureRenderer(adapter),
        registerFilter: (desc) => stagePluginRegistry.registerFilter(desc),
        onLive2DModelCreated: (cb) => stagePluginRegistry.onLive2DModelCreated(cb),
        getFigureHandle: (key: string) => WebGAL.gameplay.pixiStage?.getFigureHandleByKey(key),
        requestRender: () => WebGAL.gameplay.pixiStage?.requestRender(),
      },
      audio: {
        get vocalLipSyncDriver() {
          return audioAndUiRegistry.vocalLipSyncDriver;
        },
        set vocalLipSyncDriver(driver) {
          audioAndUiRegistry.vocalLipSyncDriver = driver;
        },
        get simulatedVocalDriver() {
          return audioAndUiRegistry.simulatedVocalDriver;
        },
        set simulatedVocalDriver(driver) {
          audioAndUiRegistry.simulatedVocalDriver = driver;
        },
      },
      text: {
        get tokenize() {
          return audioAndUiRegistry.tokenize;
        },
        set tokenize(fn) {
          audioAndUiRegistry.tokenize = fn;
        },
        builtInTokenizers: BUILT_IN_TOKENIZERS,
      },
      commands: {
        register: (reg) => kernelCommandRegistry.register(pluginId, reg),
        wrapExecutor: (cmdId, mw) => kernelCommandRegistry.wrapExecutor(cmdId, mw),
        extend: (cmdId, patch) => kernelCommandRegistry.extend(cmdId, patch),
      },
      expressions: {
        registerFunction: (name, fn) => registerExpressionFunction(name, fn),
      },
      ui: {
        registerOverlay: (reg) => audioAndUiRegistry.registerOverlay(pluginId, reg),
        registerScreenVariant: (screen, variantId, mod) =>
          audioAndUiRegistry.registerScreenVariant(screen, variantId, mod),
      },
      state: {
        getView: <T extends JsonValue = JsonValue>() =>
          stageStateManager.getViewPluginState<T>(pluginId) as Readonly<T> | undefined,
        subscribe: <T extends JsonValue = JsonValue>(listener: (state: Readonly<T> | undefined) => void) =>
          stageStateManager.subscribe((viewState) => {
            listener(viewState.pluginState?.[pluginId] as Readonly<T> | undefined);
          }),
      },
      events: {
        on: (event, handler) => kernelEvents.on(event, handler),
      },
    };
  }

  public async mountPlugin(plugin: WebgalPlugin, folderId?: string): Promise<boolean> {
    const scopedLogger = createScopedLogger(plugin.id);
    const assetFolder = folderId ?? plugin.id;
    const ctx = this.buildContext(plugin.id, scopedLogger);

    try {
      if (plugin.style) {
        injectPluginStylesheet(plugin.id, resolvePluginAssetUrl(assetFolder, plugin.style));
      }
      await plugin.setup(ctx);
      this.activePlugins.set(plugin.id, { plugin, ctx });
      return true;
    } catch (error) {
      logger.error(`插件 "${plugin.id}" 初始化失败`, error);
      return false;
    }
  }

  public async bootstrapPlugins(configDeclaredPluginIds: readonly string[] = []): Promise<void> {
    for (const builtIn of this.builtInPlugins) {
      await this.mountPlugin(builtIn);
    }

    const pluginsConfig = await fetchJsonOptional<GamePluginsConfig>('./game/plugins/plugins.json');
    const list = Array.isArray(pluginsConfig) ? pluginsConfig : pluginsConfig?.plugins ?? [];
    const idSet = new Set<string>(configDeclaredPluginIds.filter(Boolean));
    for (const item of list) {
      if (typeof item === 'string') {
        idSet.add(item);
      } else if (item && item.enabled !== false) {
        idSet.add(item.id);
      }
    }
    if (idSet.size === 0) return;

    for (const id of idSet) {
      const entryUrl = resolvePluginAssetUrl(id, 'index.js');
      try {
        const mod = (await import(/* @vite-ignore */ entryUrl)) as {
          default?: WebgalPlugin;
          plugin?: WebgalPlugin;
        };
        const pluginInstance = mod.default ?? mod.plugin;
        if (!pluginInstance || typeof pluginInstance.setup !== 'function') {
          logger.error(`插件 "${id}" 缺少有效的默认导出 setup(ctx)`);
          continue;
        }
        await this.mountPlugin(pluginInstance, id);
      } catch (err) {
        logger.error(`加载外部插件 "${id}" (${entryUrl}) 失败`, err);
      }
    }
  }

  public async notifyReady(): Promise<void> {
    for (const [, record] of this.activePlugins) {
      if (record.plugin.onReady) {
        try {
          await record.plugin.onReady(record.ctx);
        } catch (err) {
          logger.error(`插件 "${record.plugin.id}" onReady 回调异常`, err);
        }
      }
    }
  }
}

export const pluginManager = new PluginManager();
