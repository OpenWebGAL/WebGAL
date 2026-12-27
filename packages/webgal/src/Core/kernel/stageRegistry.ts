import type * as PIXI from 'pixi.js';
import { getFigureBaseX } from '@/Core/Modules/stage/stageInterface';
import type {
  CustomResourceKindDescriptor,
  FigureLayoutFn,
  FigureLayoutInput,
  FigureLayoutOutput,
  FigureRendererAdapter,
  StageFilterDescriptor,
} from './extensionTypes';

export const defaultComputeFigureLayout: FigureLayoutFn = (input: FigureLayoutInput): FigureLayoutOutput => {
  const { position, intrinsicWidth, intrinsicHeight, stageWidth, stageHeight, overrideBounds } = input;
  const safeWidth = Math.max(1, intrinsicWidth);
  const safeHeight = Math.max(1, intrinsicHeight);
  const targetScale = Math.min(stageWidth / safeWidth, stageHeight / safeHeight);
  const targetWidth = safeWidth * targetScale;
  const targetHeight = safeHeight * targetScale;

  let baseY = stageHeight / 2;
  if (targetHeight < stageHeight) {
    baseY = stageHeight / 2 + (stageHeight - targetHeight) / 2;
  }
  const baseX = getFigureBaseX(position, stageWidth, targetWidth);
  const pivotX = overrideBounds ? (overrideBounds[0] + overrideBounds[2]) * 0.5 : 0;
  const pivotY = stageHeight / 2 + (overrideBounds ? (overrideBounds[1] + overrideBounds[3]) * 0.5 : 0);

  return {
    baseX,
    baseY,
    scaleX: targetScale,
    scaleY: targetScale,
    pivotX,
    pivotY,
  };
};

class StagePluginRegistry {
  public computeFigureLayout: FigureLayoutFn = defaultComputeFigureLayout;
  private readonly resourceKinds = new Map<string, CustomResourceKindDescriptor>();
  private readonly figureAdapters: FigureRendererAdapter[] = [];
  private readonly customFilters = new Map<string, StageFilterDescriptor<any>>();
  private readonly live2dCreatedListeners = new Set<(info: { key: string; model: any }) => void>();

  public registerResourceKind(descriptor: CustomResourceKindDescriptor): void {
    this.resourceKinds.set(descriptor.kind, descriptor);
  }

  public getResourceKind(kind: string): CustomResourceKindDescriptor | undefined {
    return this.resourceKinds.get(kind);
  }

  public matchCustomResourceKind(url: URL, ext: string): string | undefined {
    const entries = [...this.resourceKinds.values()];
    for (let i = entries.length - 1; i >= 0; i--) {
      if (entries[i].matchUrl?.(url, ext)) return entries[i].kind;
    }
    return undefined;
  }

  public registerFigureRenderer(adapter: FigureRendererAdapter): void {
    this.figureAdapters.push(adapter);
    this.figureAdapters.sort((a, b) => (b.priority ?? 100) - (a.priority ?? 100));
  }

  public findFigureRenderer(url: URL, ext: string): FigureRendererAdapter | undefined {
    return this.figureAdapters.find((adapter) => adapter.match(url, ext));
  }

  public registerFilter<F extends PIXI.Filter>(descriptor: StageFilterDescriptor<F>): void {
    this.customFilters.set(descriptor.id, descriptor);
  }

  public getFilterDescriptor(id: string): StageFilterDescriptor<PIXI.Filter> | undefined {
    return this.customFilters.get(id);
  }

  public getAllFilterDescriptors(): StageFilterDescriptor<PIXI.Filter>[] {
    return [...this.customFilters.values()];
  }

  public onLive2DModelCreated(callback: (info: { key: string; model: any }) => void): void {
    this.live2dCreatedListeners.add(callback);
  }

  public notifyLive2DModelCreated(key: string, model: any): void {
    this.live2dCreatedListeners.forEach((cb) => cb({ key, model }));
  }
}

export const stagePluginRegistry = new StagePluginRegistry();
