import type * as PIXI from 'pixi.js';
import type { IStageState } from '@/Core/Modules/stage/stageInterface';
import type { IResolvedStageCommitOptions } from '@/Core/Modules/stage/stageStateManager';
import type {
  AssetRegistryApi,
  AudioRegistryApi,
  CommandRegistryApi,
  ExpressionRegistryApi,
  StageRegistryApi,
  TextRegistryApi,
  UiRegistryApi,
} from './extensionTypes';

export type JsonPrimitive = string | number | boolean | null;
export type JsonArray = JsonValue[];
export type JsonObject = { [key: string]: JsonValue };
export type JsonValue = JsonPrimitive | JsonArray | JsonObject;

export type GameAssetKind = 'background' | 'bgm' | 'figure' | 'scene' | 'tex' | 'vocal' | 'video';

export type GamePluginsConfig =
  | string[]
  | {
      plugins: Array<string | { id: string; enabled?: boolean }>;
    };

export interface WebgalPluginSdk {
  readonly sdkVersion: '1.0.0';
  readonly engineVersion: string;
  readonly pixi: typeof PIXI;
  getLive2DDisplay(): { Live2DModel: any } | null;
  resolvePluginAssetUrl(pluginId: string, relativePath: string): string;
  resolveGameAssetUrl(fileName: string, assetKind: GameAssetKind): string;
  definePlugin(plugin: WebgalPlugin): WebgalPlugin;
}

export interface WebgalPlugin {
  readonly id: string;
  readonly version?: string;
  /** 相对插件目录的可选样式表路径，如 "style.css" */
  readonly style?: string;
  setup(ctx: PluginContext): void | Promise<void>;
  onReady?(ctx: PluginContext): void | Promise<void>;
}

export interface PluginLogger {
  debug(message: string, ...args: unknown[]): void;
  info(message: string, ...args: unknown[]): void;
  warn(message: string, ...args: unknown[]): void;
  error(message: string, ...args: unknown[]): void;
}

export interface PluginOptionsApi {
  /** 注册插件默认设置项；可选传入 builtInOverrides 修改首次无存档或重置时的内置默认设置 */
  initDefaults(
    defaults: Record<string, JsonPrimitive>,
    builtInOverrides?: Partial<Record<string, number | boolean>>,
  ): void;
  get<T extends Record<string, JsonPrimitive> = Record<string, JsonPrimitive>>(): Readonly<T>;
  set(key: string, value: JsonPrimitive): void;
}

export interface I18nRegistryApi {
  addResources(languageCode: string, resources: Record<string, unknown>): void;
}

export interface StageDimensions {
  width: number;
  height: number;
}

export type ViewportRotationDeg = 0 | 90 | 180 | -90;

export interface ViewportTransformInput {
  windowWidth: number;
  windowHeight: number;
  stageWidth: number;
  stageHeight: number;
  isIOS: boolean;
  bottomInset: number;
}

export interface ViewportTransformResult {
  rotationDeg: ViewportRotationDeg;
  scale: number;
  offsetX: number;
  offsetY: number;
  transitionCss?: string;
}

export type ViewportLayoutFn = (input: ViewportTransformInput) => ViewportTransformResult;

export interface ViewportApi {
  /** 舞台逻辑宽高（默认 2560 × 1440），插件可直接读取或赋值修改 */
  dimensions: StageDimensions;
  /** 窗口缩放与旋转布局计算函数，默认绑定引擎内置实现，插件可直接替换或包裹 */
  computeLayout: ViewportLayoutFn;
  requestLayoutUpdate(): void;
}

export interface StageStateApi {
  /** 在初始状态表的 plugins[pluginId] 下声明默认字段，随舞台重置与旧存档缺省补齐生效 */
  initDefaults(defaults: Record<string, JsonValue>): void;
  /** 获取已提交（commit）的当前视图状态 */
  getView(): Readonly<IStageState>;
  /** 订阅当前视图状态的提交更新 */
  subscribe(listener: (viewState: Readonly<IStageState>) => void): () => void;
}

export interface KernelEventMap {
  'stage:waiting-change': { isWaiting: boolean };
  'stage:dimensions-change': StageDimensions;
  'stage:commit': { stageState: Readonly<IStageState>; options: Readonly<IResolvedStageCommitOptions> };
  'scene:before-transition': { targetSceneUrl: string; targetSentenceId: number };
  'scene:after-transition': { sceneName: string; sentenceId: number };
  'dialog:text-settle': void;
}

export interface KernelEventApi {
  on<K extends keyof KernelEventMap>(event: K, handler: (payload: KernelEventMap[K]) => void): () => void;
}

export interface PluginContext {
  readonly pluginId: string;
  readonly pluginBaseUrl: string;
  readonly logger: PluginLogger;
  resolveAssetUrl(relativePath: string): string;
  getConfig<T extends JsonValue = JsonValue>(key: string, fallback?: T): T | undefined;

  readonly options: PluginOptionsApi;
  readonly i18n: I18nRegistryApi;
  readonly viewport: ViewportApi;
  readonly assets: AssetRegistryApi;
  readonly stage: StageRegistryApi;
  readonly audio: AudioRegistryApi;
  readonly text: TextRegistryApi;
  readonly commands: CommandRegistryApi;
  readonly expressions: ExpressionRegistryApi;
  readonly ui: UiRegistryApi;
  readonly stageState: StageStateApi;
  readonly events: KernelEventApi;
}
