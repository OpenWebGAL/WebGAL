import type * as PIXI from 'pixi.js';
import type { ComponentType } from 'react';
import type { CommandDefinition, CommandId, CommandParseContext, CommandScanContext } from 'webgal-parser';
import type { arg, IAsset, ISentence } from '@/Core/controller/scene/sceneInterface';
import type { IPerform } from '@/Core/Modules/perform/performInterface';
import type { IFigureAssociatedAnimation, IFigurePosition } from '@/Core/Modules/stage/stageInterface';
import type { BlinkParam, FocusParam } from '@/Core/live2DCore';
import type { WebGALPixiContainer } from '@/Core/controller/stage/pixi/WebGALPixiContainer';
import type {
  LoadDependency,
  PreparedResource,
  ResourceKind,
  ResourceRequest,
} from '@/Core/controller/stage/pixi/assets/resourceTypes';
import type { CustomScreenModule, UiScreenId } from '@/screens/contracts';
import type { GameAssetKind, JsonValue, PluginContext, StageDimensions } from './types';

export interface CommandArgType {
  key: string;
  type: 'boolean' | 'number' | 'string' | 'enum' | 'asset' | 'json';
  default?: string | number | boolean;
  options?: readonly string[];
  assetKind?: GameAssetKind;
}

export interface CommandExecutionContext {
  readonly sentence: ISentence;
  readonly pluginId: string;
  getCalculationPluginState<T extends JsonValue = JsonValue>(): T | undefined;
  setCalculationPluginState<T extends JsonValue = JsonValue>(nextState: T | ((prev: T | undefined) => T)): void;
  getStageVar(key: string): JsonValue | undefined;
  setStageVar(key: string, value: string | number | boolean): void;
  commitStageState(): void;
  readonly plugin: PluginContext;
}

export type ScriptExecutorFn = (ctx: CommandExecutionContext) => IPerform;
export type RestorePerformFn = (ctx: CommandExecutionContext) => IPerform | null;
export type ScriptExecutorMiddleware = (ctx: CommandExecutionContext, next: () => IPerform) => IPerform;

export interface KernelCommandRegistration {
  id: CommandId;
  autoNext?: boolean;
  contentAssetKind?: GameAssetKind;
  preserveNone?: boolean;
  args?: readonly CommandArgType[];
  execute: ScriptExecutorFn;
  parserHooks?: Pick<
    CommandDefinition,
    'collectAsset' | 'isSubScene' | 'parseContent' | 'parseArgs' | 'scanAssets' | 'scanSubScenes'
  >;
  savesBacklog?: boolean | ((sentence: ISentence) => boolean);
  prefetchPixi?: (sentence: ISentence) => ResourceRequest[];
  skipOnRestore?: boolean;
  restorePerform?: RestorePerformFn;
}

export interface CommandExtensionPatch {
  args?: readonly CommandArgType[];
  parseArgs?: (args: arg[], ctx: CommandParseContext) => arg[];
  scanAssets?: (content: string, args: arg[], ctx: CommandScanContext) => IAsset[];
  prefetchPixi?: (sentence: ISentence) => ResourceRequest[];
}

export interface CommandRegistryApi {
  register(registration: KernelCommandRegistration): void;
  wrapExecutor(commandId: CommandId, middleware: ScriptExecutorMiddleware): void;
  extend(commandId: CommandId, patch: CommandExtensionPatch): void;
}

export type ExpressionPureFunction = (...args: any[]) => any;

export interface ExpressionRegistryApi {
  registerFunction(name: string, fn: ExpressionPureFunction): void;
}

export type ExtensibleResourceKind = ResourceKind | (string & {});

export interface CustomResourceKindDescriptor {
  kind: string;
  matchUrl?(url: URL, ext: string): boolean;
  decodeAs: 'text' | 'json' | 'binary' | 'texture';
  prepare?(rawData: unknown, requestUrl: string, loadDep: LoadDependency): Promise<PreparedResource>;
}

export interface AssetRegistryApi {
  registerResourceKind(descriptor: CustomResourceKindDescriptor): void;
}

export interface FigureMountContext {
  readonly key: string;
  readonly uuid: string;
  readonly url: string;
  readonly ext: string;
  readonly position: IFigurePosition;
  readonly overrideBounds?: [number, number, number, number];
  /** 舞台容器，默认保留首层 AlphaFilter 以保证多部件模型合成与透明度正确 */
  readonly container: WebGALPixiContainer;
  readonly stageDimensions: StageDimensions;
  loadAsset<T = unknown>(request: { url: string; kind: ExtensibleResourceKind }, onReady: (value: T) => void): void;
  applyInitialLayout(intrinsicSize: { width: number; height: number }, figureKind: string): void;
  notifyReferenceBoxChanged(): void;
  getInitialLive2DState(): {
    motion?: string;
    skin?: string;
    expression?: string;
    blink?: BlinkParam;
    focus?: FocusParam;
  };
  requestRender(): void;
}

export interface MountedFigureHandle {
  readonly sourceType: string;
  setMotion?(motion: string, skin?: string): void;
  setExpression?(expression: string): void;
  setBlink?(blink: BlinkParam): void;
  setFocus?(focus: FocusParam): void;
  /** 设置口型张合度（0..1）；传 null 释放嘴巴参数控制权 */
  setMouthOpenY?(openY: number | null): void;
  setMouthTextureState?(state: 'open' | 'half_open' | 'closed'): void;
  setBlinkTextureState?(state: 'open' | 'closed'): void;
  destroy?(): void;
}

export interface FigureRendererAdapter {
  readonly id: string;
  readonly priority?: number;
  match(url: URL, ext: string): boolean;
  mount(ctx: FigureMountContext): MountedFigureHandle | Promise<MountedFigureHandle>;
}

export interface FigureLayoutInput {
  figureKind: 'image' | 'video' | 'gif' | 'live2d' | 'spine' | 'character' | (string & {});
  adapterId: string;
  position: IFigurePosition;
  intrinsicWidth: number;
  intrinsicHeight: number;
  stageWidth: number;
  stageHeight: number;
  overrideBounds?: [number, number, number, number];
}

export interface FigureLayoutOutput {
  baseX: number;
  baseY: number;
  scaleX: number;
  scaleY: number;
  pivotX: number;
  pivotY: number;
}

export type FigureLayoutFn = (input: FigureLayoutInput) => FigureLayoutOutput;

export interface StageFilterPropertySchema<T extends number | string = number | string> {
  default: T;
  relativeCalc?: 'add' | 'multiply' | 'multiplyWithZeroFallback' | 'absolute';
  apply(filter: PIXI.Filter, value: T, container: WebGALPixiContainer): void;
}

export interface StageFilterDescriptor<F extends PIXI.Filter = PIXI.Filter> {
  readonly id: string;
  readonly order?: number;
  readonly properties: Record<string, StageFilterPropertySchema<any>>;
  create(): F;
  isNeutral?(values: Record<string, number | string>): boolean;
  destroy?(filter: F): void;
}

export interface StageRegistryApi {
  /** 立绘初始缩放与基准站位计算函数，默认绑定引擎内置实现，插件可直接替换或包裹 */
  computeFigureLayout: FigureLayoutFn;
  registerFigureRenderer(adapter: FigureRendererAdapter): void;
  registerFilter<F extends PIXI.Filter>(descriptor: StageFilterDescriptor<F>): void;
  onLive2DModelCreated(callback: (info: { key: string; model: any }) => void): void;
  getFigureHandle(key: string): MountedFigureHandle | undefined;
  requestRender(): void;
}

export interface LipSyncTarget {
  readonly key: string;
  readonly position: string;
  readonly associatedAnimation?: IFigureAssociatedAnimation;
  setMouthOpenY(openY: number | null): void;
  setMouthTextureState(state: 'open' | 'half_open' | 'closed'): void;
}

export interface VocalLipSyncSession {
  start(audioElement: HTMLAudioElement, audioContext: AudioContext, target: LipSyncTarget): void;
  stop(): void;
}

export interface SimulatedVocalSession {
  start(target: LipSyncTarget): void;
  stop(): void;
}

export type VocalLipSyncDriver = (target: LipSyncTarget) => VocalLipSyncSession | null;
export type SimulatedVocalDriver = (target: LipSyncTarget) => SimulatedVocalSession;

export interface AudioRegistryApi {
  /** 真实语音采样口型驱动，默认绑定引擎内置实现，插件可直接赋值替换或包裹 */
  vocalLipSyncDriver: VocalLipSyncDriver;
  /** 无配音对白模拟口型驱动，默认绑定引擎内置实现，插件可直接赋值替换或包裹 */
  simulatedVocalDriver: SimulatedVocalDriver;
}

export type TextTokenizer = (segmentText: string, options: { replaceSpaceWithNbsp: boolean }) => string[];

export interface TextRegistryApi {
  /** 富文本打字机分词函数，默认绑定 wordCjk 内置分词器，插件可直接赋值替换或包裹 */
  tokenize: TextTokenizer;
  readonly builtInTokenizers: {
    readonly wordCjk: TextTokenizer;
    readonly grapheme: TextTokenizer;
  };
}

export type OverlaySlot = 'stage-below-textbox' | 'stage-above-textbox' | 'app-top';

export interface OverlayRegistration {
  id: string;
  slot: OverlaySlot;
  zIndex?: number;
  component: ComponentType<{ pluginId: string }>;
}

export interface UiRegistryApi {
  registerOverlay(registration: OverlayRegistration): void;
  registerScreenVariant(screen: UiScreenId, variantId: string, module: CustomScreenModule): void;
}
