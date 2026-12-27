import { SCREEN_CONSTANTS } from '@/Core/util/constants';
import { kernelEvents } from './kernelEvents';
import type {
  StageDimensions,
  ViewportApi,
  ViewportLayoutFn,
  ViewportTransformInput,
  ViewportTransformResult,
} from './types';

declare global {
  interface Window {
    __WEBGAL_DEVICE_INFO__?: { isIOS?: boolean; isIOSPhone?: boolean; isIPad?: boolean };
    __WEBGAL_VIEWPORT_HANDOFF__?: () => void;
  }
}

export const defaultViewportLayout: ViewportLayoutFn = (input: ViewportTransformInput): ViewportTransformResult => {
  const { windowWidth: w, windowHeight: h, stageWidth, stageHeight, isIOS, bottomInset } = input;
  const layoutHeight = Math.max(h - bottomInset, 1);
  const aspectRatio = stageHeight / stageWidth;

  if (w > h || isIOS) {
    const scale = isIOS
      ? w > h
        ? w * aspectRatio >= h
          ? layoutHeight / stageHeight
          : w / stageWidth
        : w / stageWidth
      : w * aspectRatio >= h
      ? layoutHeight / stageHeight
      : w / stageWidth;
    return {
      rotationDeg: 0,
      scale,
      offsetX: -(stageWidth - w) / 2,
      offsetY: -(stageHeight - layoutHeight) / 2,
    };
  }

  const zoomH2 = w / stageHeight;
  const zoomW2 = layoutHeight / stageWidth;
  const scale = h * aspectRatio >= w ? zoomH2 : zoomW2;
  return {
    rotationDeg: 90,
    scale,
    offsetX: -(stageHeight / 2 - layoutHeight / 2),
    offsetY: stageWidth / 2 - w / 2,
  };
};

class ViewportController implements ViewportApi {
  private _dimensions: StageDimensions = {
    width: SCREEN_CONSTANTS.width,
    height: SCREEN_CONSTANTS.height,
  };
  private _computeLayout: ViewportLayoutFn = defaultViewportLayout;
  private mounted = false;
  private iosResizeTimer: number | null = null;
  private onDimensionsChangeStageCallback: ((dims: StageDimensions) => void) | null = null;

  public get dimensions(): StageDimensions {
    return { ...this._dimensions };
  }

  public set dimensions(next: StageDimensions) {
    const width = Math.max(1, Math.round(next.width));
    const height = Math.max(1, Math.round(next.height));
    if (width === this._dimensions.width && height === this._dimensions.height && this.mounted) {
      return;
    }
    this._dimensions = { width, height };
    this.syncCssVariables();
    this.onDimensionsChangeStageCallback?.(this.dimensions);
    this.requestLayoutUpdate();
    kernelEvents.emit('stage:dimensions-change', this.dimensions);
  }

  public get computeLayout(): ViewportLayoutFn {
    return this._computeLayout;
  }

  public set computeLayout(fn: ViewportLayoutFn) {
    this._computeLayout = fn;
    if (this.mounted) {
      this.requestLayoutUpdate();
    }
  }

  public getDimensions(): StageDimensions {
    return this.dimensions;
  }

  public bindStageResizeCallback(cb: ((dims: StageDimensions) => void) | null): void {
    this.onDimensionsChangeStageCallback = cb;
  }

  public mount(): void {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    if (!this.mounted) {
      this.mounted = true;
      window.__WEBGAL_VIEWPORT_HANDOFF__?.();
      window.addEventListener('resize', this.handleWindowResize);
      document.addEventListener('fullscreenchange', this.handleWindowResize);
      document.addEventListener('keydown', this.handleF11Key);
    }
    this.syncCssVariables();
    this.applyLayout();
  }

  public requestLayoutUpdate(): void {
    if (!this.mounted || typeof window === 'undefined') return;
    this.applyLayout();
  }

  private syncCssVariables(): void {
    if (typeof document === 'undefined') return;
    const rootStyle = document.documentElement.style;
    rootStyle.setProperty('--webgal-stage-width', `${this._dimensions.width}px`);
    rootStyle.setProperty('--webgal-stage-height', `${this._dimensions.height}px`);
  }

  private handleF11Key = (e: KeyboardEvent): void => {
    if (e.key === 'F11') {
      window.setTimeout(() => this.handleWindowResize(), 100);
    }
  };

  private handleWindowResize = (): void => {
    const isIOS = Boolean(window.__WEBGAL_DEVICE_INFO__?.isIOS);
    if (isIOS) {
      if (this.iosResizeTimer !== null) window.clearTimeout(this.iosResizeTimer);
      this.iosResizeTimer = window.setTimeout(() => {
        this.iosResizeTimer = null;
        this.applyLayout();
      }, 500);
      return;
    }
    this.applyLayout();
  };

  private applyLayout(): void {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const isIOS = Boolean(window.__WEBGAL_DEVICE_INFO__?.isIOS);
    const { width: stageWidth, height: stageHeight } = this._dimensions;
    const result = this._computeLayout({
      windowWidth: window.innerWidth,
      windowHeight: window.innerHeight,
      stageWidth,
      stageHeight,
      isIOS,
      bottomInset: isIOS ? 15 : 0,
    });

    const root = document.querySelector<HTMLElement>('#root');
    const titleEnter = document.querySelector<HTMLElement>('.html-body__title-enter');
    const ebg = document.querySelector<HTMLElement>('.html-body__effect-background');
    const appEl = document.querySelector<HTMLElement>('.App');

    const rotatePart = result.rotationDeg !== 0 ? `rotate(${result.rotationDeg}deg) ` : '';
    const transformCss = `${rotatePart}translate(${result.offsetX}px, ${result.offsetY}px) scale(${result.scale}, ${result.scale})`;

    for (const el of [root, titleEnter]) {
      if (!el) continue;
      el.style.width = `${stageWidth}px`;
      el.style.height = `${stageHeight}px`;
      if (result.transitionCss !== undefined) el.style.transition = result.transitionCss;
      el.style.transform = transformCss;
    }
    if (appEl) {
      appEl.style.width = `${stageWidth}px`;
      appEl.style.height = `${stageHeight}px`;
    }
    if (ebg) {
      if (result.rotationDeg === 0) {
        ebg.style.width = '100vw';
        ebg.style.height = '100vh';
        ebg.style.transform = '';
      } else {
        ebg.style.width = `${stageWidth}px`;
        ebg.style.height = `${stageHeight}px`;
        ebg.style.transform = `${rotatePart}translate(${result.offsetX}px, ${result.offsetY}px) scale(${
          result.scale * 1.75
        }, ${result.scale * 1.75})`;
      }
    }
  }
}

export const viewportController = new ViewportController();
