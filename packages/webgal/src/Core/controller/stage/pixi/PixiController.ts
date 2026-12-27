import {
  getFigureBaseX,
  IFigureAssociatedAnimation,
  IFigureMetadata,
  IFigurePosition,
  ITransform,
} from '@/Core/Modules/stage/stageInterface';
import { Live2D } from '@/Core/WebGAL';
import { baseBlinkParam, baseFocusParam, BlinkParam, FocusParam } from '@/Core/live2DCore';
import { isIOS } from '@/Core/initializeScript';
import { WebGALPixiContainer } from '@/Core/controller/stage/pixi/WebGALPixiContainer';
import { addCharacterFigureImpl, updateCharacterFigureImpl } from '@/Core/controller/stage/pixi/characterFigure';
import { addSpineBgImpl, addSpineFigureImpl } from '@/Core/controller/stage/pixi/spine';
import { SCREEN_CONSTANTS } from '@/Core/util/constants';
import { logger } from '@/Core/util/logger';
import { v4 as uuid } from 'uuid';
import { cloneDeep, isEqual } from 'lodash';
import * as PIXI from 'pixi.js';
import { INSTALLED } from 'pixi.js';
import { GifResource } from './GifResource';
import { figureCash } from '@/Core/gameScripts/vocal/conentsCash';
import { AssetManager } from './assets/AssetManager';
import { acquireVideoTexture } from './assets/videoTexture';
import { ResourceRequest } from './assets/resourceTypes';
import { stageStateManager } from '@/Core/Modules/stage/stageStateManager';
import { queryStageObjectReferenceBox, type QueryTargetReferenceBoxResult } from './referenceBox';
import { assignPixiTransform } from './stageEffectTransform';

import { stagePluginRegistry } from '@/Core/kernel/stageRegistry';
import type { FigureMountContext, FigureRendererAdapter, MountedFigureHandle } from '@/Core/kernel/extensionTypes';
import type { StageDimensions } from '@/Core/kernel/types';

export interface IAnimationObject {
  setStartState: Function;
  setEndState: Function;
  tickerFunc: PIXI.TickerCallback<number>;
  getEndStateEffect?: Function;
  forceStopWithoutSetEndState?: Function;
}

interface IStageAnimationObject {
  // 一般与作用目标有关
  key: string;
  targetKey?: string;
  animationObject: IAnimationObject;
}

export interface IStageObject {
  // 唯一标识
  uuid: string;
  // 一般与作用目标有关
  key: string;
  pixiContainer: WebGALPixiContainer | null;
  // 相关的源 url
  sourceUrl: string;
  sourceExt: string;
  sourceType: 'img' | 'live2d' | 'spine' | 'character' | 'gif' | 'video' | 'stage' | (string & {});
  spineAnimation?: string;
  /** 创建这个立绘时用的身份，见 syncPixiStageState 的 getFigureIdentity */
  figureIdentity?: string;
  /** 创建组合角色时用的身份，见 characterFigure 的 getCharacterIdentity */
  characterIdentity?: string;
  /** 组合角色当前选用的资源键，见 resourceTypes 的 resourceKey */
  characterResourceKey?: string;
  /** 组合角色最新换装请求标识，异步完成后据此丢弃过期请求 */
  characterRequestId?: string;
  isExiting?: boolean;
  releaseInstance?: () => void;
  /** 插件渲染适配器或内置受管挂载句柄 */
  handle?: MountedFigureHandle;
  /** 口型、眨眼各自最新的换图请求，旧请求完成时据此丢弃 */
  textureRequests?: Partial<Record<'mouth' | 'blink', string>>;
  /** Sprite 当前显示的口型眨眼图地址；未设置时显示的是 sourceUrl */
  textureUrl?: string;
  /** 差分混合进行中，口型眨眼暂不换图 */
  isDiffBlending?: boolean;
}

export interface ILive2DRecord {
  target: string;
  motion: string;
  expression: string;
  blink: BlinkParam;
  focus: FocusParam;
}

// @ts-ignore
window.PIXI = PIXI;

INSTALLED.push(GifResource);

export default class PixiStage {
  public static assignTransform<T extends ITransform>(target: T, source?: ITransform, convertAlpha = true) {
    assignPixiTransform(target, source, convertAlpha);
  }

  /**
   * 当前的 PIXI App
   */
  public currentApp: PIXI.Application | null = null;
  public readonly mainStageContainer: WebGALPixiContainer;
  public readonly foregroundEffectsContainer: PIXI.Container;
  public readonly backgroundEffectsContainer: PIXI.Container;
  public readonly figureContainer: PIXI.Container;
  public figureObjects = this.createReactiveList<IStageObject>([]);
  public stageWidth = SCREEN_CONSTANTS.width;
  public stageHeight = SCREEN_CONSTANTS.height;
  public readonly assets = new AssetManager();
  public readonly backgroundContainer: PIXI.Container;
  public backgroundObjects = this.createReactiveList<IStageObject>([]);
  public mainStageObject: IStageObject;
  public addSpineFigure = addSpineFigureImpl.bind(this);
  public addSpineBg = addSpineBgImpl.bind(this);
  public addCharacterFigure = addCharacterFigureImpl.bind(this);
  public updateCharacterFigure = updateCharacterFigureImpl.bind(this);
  // 注册到 Ticker 上的函数
  private stageAnimations = this.createReactiveList<IStageAnimationObject>([]);

  private live2dFigureRecorder: Array<ILive2DRecord> = [];
  // 锁定变换对象（对象可能正在执行动画，不能应用变换）
  private lockTransformTarget: Array<string> = [];
  // 手动请求渲染防抖标记
  private isRenderPending = false;
  // 更新 ticker 状态的防抖标记
  private isTickerUpdatePending = false;
  private referenceBoxWaiters = new Map<string, Set<() => void>>();
  /** 受管口型张合度记录（key -> 0..1），防止 Live2D 每帧动作更新将口型覆盖回闭嘴态 */
  private managedMouthOpenY = new Map<string, number>();

  private MAX_TEX_COUNT = 10;

  public constructor(initialDimensions?: StageDimensions) {
    if (initialDimensions) {
      this.stageWidth = initialDimensions.width;
      this.stageHeight = initialDimensions.height;
    }
    const app = new PIXI.Application({
      width: this.stageWidth,
      height: this.stageHeight,
      backgroundAlpha: 0,
      preserveDrawingBuffer: true,
      autoStart: false,
    });
    // @ts-ignore
    window.PIXIapp = this; // @ts-ignore
    window.__PIXI_APP__ = app;
    // 若舞台 DOM 容器已存在则立即挂载画布，否则待 React <Stage /> 挂载时调用 mountCanvas 接入
    const pixiContainer = document.getElementById('pixiContianer');
    if (pixiContainer) {
      pixiContainer.innerHTML = '';
      pixiContainer.appendChild(app.view);
    }

    // 设置样式
    app.renderer.view.style.position = 'absolute';
    app.renderer.view.style.display = 'block';
    app.renderer.view.id = 'pixiCanvas';
    // @ts-ignore
    app.renderer.autoResize = true;
    const appRoot = document.getElementById('root');
    const targetW = initialDimensions?.width ?? (appRoot?.clientWidth || this.stageWidth);
    const targetH = initialDimensions?.height ?? (appRoot?.clientHeight || this.stageHeight);
    app.renderer.resize(targetW, targetH);
    if (isIOS) {
      app.renderer.view.style.zIndex = '-5';
    }

    // 添加主舞台容器
    this.mainStageContainer = new WebGALPixiContainer();
    // 设置可排序
    this.mainStageContainer.sortableChildren = true;
    this.mainStageContainer.setBaseX(this.stageWidth / 2);
    this.mainStageContainer.setBaseY(this.stageHeight / 2);
    this.mainStageContainer.pivot.set(this.stageWidth / 2, this.stageHeight / 2);
    app.stage.addChild(this.mainStageContainer);

    this.mainStageObject = {
      uuid: uuid(),
      key: 'stage-main',
      pixiContainer: this.mainStageContainer,
      sourceUrl: '',
      sourceType: 'stage',
      sourceExt: '',
    };

    // 添加 4 个 Container 用于做渲染
    this.foregroundEffectsContainer = new PIXI.Container(); // 前景特效
    this.foregroundEffectsContainer.zIndex = 3;
    this.figureContainer = new PIXI.Container();
    this.figureContainer.sortableChildren = true; // 允许立绘启用 z-index
    this.figureContainer.zIndex = 2;
    this.backgroundEffectsContainer = new PIXI.Container(); // 背景特效
    this.backgroundEffectsContainer.zIndex = 1;
    this.backgroundContainer = new PIXI.Container();
    this.backgroundContainer.zIndex = 0;
    this.mainStageContainer.addChild(
      this.foregroundEffectsContainer,
      this.figureContainer,
      this.backgroundEffectsContainer,
      this.backgroundContainer,
    );
    this.currentApp = app;
    if (app.renderer instanceof PIXI.Renderer) this.assets.attach(app.renderer);
    this.requestRender();
  }

  public mountCanvas(containerEl?: HTMLElement | null): void {
    const target = containerEl ?? (typeof document !== 'undefined' ? document.getElementById('pixiContianer') : null);
    const view = this.currentApp?.view;
    if (!target || !view || view.parentElement === target) return;
    target.innerHTML = '';
    target.appendChild(view);
    this.requestRender();
  }

  public resizeStage(width: number, height: number): void {
    this.stageWidth = width;
    this.stageHeight = height;
    this.currentApp?.renderer.resize(width, height);
    this.mainStageContainer.setBaseX(width / 2);
    this.mainStageContainer.setBaseY(height / 2);
    this.mainStageContainer.pivot.set(width / 2, height / 2);
    this.requestRender();
  }

  public getFigureHandleByKey(key: string): MountedFigureHandle | undefined {
    return this.figureObjects.find((e) => e.key === key && !e.isExiting)?.handle;
  }

  public requestRender() {
    if (this.isRenderPending) return;
    this.isRenderPending = true;

    requestAnimationFrame(() => {
      this.isRenderPending = false;
      if (!this.currentApp?.ticker.started) {
        this.currentApp?.render();
      }
    });
  }

  public getFigureObjects() {
    return this.figureObjects;
  }

  public getAllLockedObject() {
    return this.lockTransformTarget;
  }

  /**
   * 注册动画
   * @param animationObject
   * @param key
   * @param target
   */
  public registerAnimation(animationObject: IAnimationObject | null, key: string, target = 'default') {
    if (!animationObject) return;
    this.stageAnimations.push({ animationObject, key: key, targetKey: target });
    // 上锁
    this.lockStageObject(target);
    animationObject.setStartState();
    this.currentApp?.ticker.add(animationObject.tickerFunc);
  }

  /**
   * 移除动画
   * @param key
   */
  public removeAnimationByIndex(index: number) {
    if (index >= 0) {
      const thisTickerFunc = this.stageAnimations[index];
      this.currentApp?.ticker.remove(thisTickerFunc.animationObject.tickerFunc);
      thisTickerFunc.animationObject.setEndState();
      this.unlockStageObject(thisTickerFunc.targetKey ?? 'default');
      this.stageAnimations.splice(index, 1);
    }
  }

  public removeAnimationWithoutSetEndState(key: string) {
    const index = this.stageAnimations.findIndex((e) => e.key === key);
    if (index >= 0) {
      const thisTickerFunc = this.stageAnimations[index];
      this.currentApp?.ticker.remove(thisTickerFunc.animationObject.tickerFunc);
      if (thisTickerFunc.animationObject.forceStopWithoutSetEndState) {
        thisTickerFunc.animationObject.forceStopWithoutSetEndState();
      }
      this.unlockStageObject(thisTickerFunc.targetKey ?? 'default');
      this.stageAnimations.splice(index, 1);
    }
  }

  public removeAllAnimations() {
    while (this.stageAnimations.length > 0) {
      this.removeAnimationByIndex(0);
    }
  }

  public removeAnimation(key: string) {
    const index = this.stageAnimations.findIndex((e) => e.key === key);
    this.removeAnimationByIndex(index);
  }

  public hasAnimation(key: string): boolean {
    return this.stageAnimations.some((animation) => animation.key === key);
  }

  public removeAnimationByTargetKey(targetKey: string) {
    let index = this.stageAnimations.findIndex((e) => e.targetKey === targetKey);
    while (index !== -1) {
      this.removeAnimationByIndex(index);
      index = this.stageAnimations.findIndex((e) => e.targetKey === targetKey);
    }
  }

  // eslint-disable-next-line max-params
  public performMouthSyncAnimation(
    key: string,
    targetAnimation: IFigureAssociatedAnimation,
    mouthState: string,
    presetPosition: string,
  ) {
    const currentFigure = this.getStageObjByKey(key)?.pixiContainer as WebGALPixiContainer;

    if (!currentFigure) {
      return;
    }

    const mouthTextureUrls: any = {
      open: targetAnimation.mouthAnimation.open,
      half_open: targetAnimation.mouthAnimation.halfOpen,
      closed: targetAnimation.mouthAnimation.close,
    };

    this.swapFigureTexture(key, 'mouth', mouthTextureUrls[mouthState]);
  }

  // eslint-disable-next-line max-params
  public performBlinkAnimation(
    key: string,
    targetAnimation: IFigureAssociatedAnimation,
    blinkState: string,
    presetPosition: string,
  ) {
    const currentFigure = this.getStageObjByKey(key)?.pixiContainer as WebGALPixiContainer;

    if (!currentFigure) {
      return;
    }
    const blinkTextureUrls: any = {
      open: targetAnimation.blinkAnimation.open,
      closed: targetAnimation.blinkAnimation.close,
    };

    this.swapFigureTexture(key, 'blink', blinkTextureUrls[blinkState]);
  }

  /**
   * 口型与眨眼各自只采用本通道最新一次请求；空路径表示未配置该差分，不发起加载。
   * 差分优先：混合进行中不换图；语音等演出捕获的旧表情配置已被差分替换，同样丢弃。
   */
  private swapFigureTexture(key: string, channel: 'mouth' | 'blink', url: string) {
    const object = this.getStageObjByKey(key);
    if (!object || object.isExiting || object.sourceType !== 'img') return;
    if (object.isDiffBlending || !url || url.endsWith('/')) return;
    if (!this.isCurrentAssociatedTexture(key, url)) return;
    const request = uuid();
    object.textureRequests = { ...object.textureRequests, [channel]: request };
    this.loadStageAsset(
      object.uuid,
      () => {
        if (object.textureRequests?.[channel] !== request || object.isDiffBlending) return;
        // 加载期间可能已换了差分，完成时再确认一次。
        if (!this.isCurrentAssociatedTexture(key, url)) return;
        const texture = this.assets.getReady<PIXI.Texture>({ url, kind: 'texture' });
        const sprite = object.pixiContainer?.children?.[0] as PIXI.Sprite | undefined;
        if (!texture || !sprite) return;
        sprite.texture = texture;
        object.textureUrl = url;
        this.requestRender();
      },
      { url, kind: 'texture' },
    );
  }

  /** 只接受已提交状态中该立绘当前的口型眨眼图 */
  private isCurrentAssociatedTexture(key: string, url: string) {
    const current = stageStateManager.getViewStageState().figureAssociatedAnimation.find((e) => e.targetId === key);
    return (
      !!current && [...Object.values(current.mouthAnimation), ...Object.values(current.blinkAnimation)].includes(url)
    );
  }

  /**
   * 添加背景
   * @param key 背景的标识，一般和背景类型有关
   * @param url 背景图片url
   */
  public addBg(key: string, url: string) {
    // 准备用于存放这个背景的 Container
    const thisBgContainer = new WebGALPixiContainer();

    // 是否有相同 key 的背景
    const setBgIndex = this.backgroundObjects.findIndex((e) => e.key === key);
    const isBgSet = setBgIndex >= 0;

    // 已经有一个这个 key 的背景存在了
    if (isBgSet) {
      // 挤占
      this.removeStageObjectByKey(key);
    }

    // 挂载
    this.backgroundContainer.addChild(thisBgContainer);
    const bgUuid = uuid();
    const sourceExt = this.getExtName(url);
    this.backgroundObjects.push({
      uuid: bgUuid,
      key: key,
      pixiContainer: thisBgContainer,
      sourceUrl: url,
      sourceType: sourceExt === 'gif' ? 'gif' : 'img',
      sourceExt,
    });

    // 完成图片加载后执行的函数
    const setup = () => {
      // 对象已同步入表，资源就绪后直接挂载；动画由 commit 后的演出启动。
      const texture = this.assets.getReady<PIXI.Texture>({ url, kind: 'texture' });
      if (texture && this.getStageObjByUuid(bgUuid)) {
        /**
         * 重设大小
         */
        const originalWidth = texture.width;
        const originalHeight = texture.height;
        const scaleX = this.stageWidth / originalWidth;
        const scaleY = this.stageHeight / originalHeight;
        const targetScale = Math.max(scaleX, scaleY);
        const bgSprite = new PIXI.Sprite(texture);
        bgSprite.scale.x = targetScale;
        bgSprite.scale.y = targetScale;
        bgSprite.anchor.set(0.5);
        bgSprite.position.y = this.stageHeight / 2;
        thisBgContainer.setBaseX(this.stageWidth / 2);
        thisBgContainer.setBaseY(this.stageHeight / 2);
        thisBgContainer.pivot.set(0, this.stageHeight / 2);

        // 挂载
        thisBgContainer.addChild(bgSprite);
        if (texture.baseTexture.resource instanceof GifResource) texture.baseTexture.resource.play();
        this.notifyTargetReferenceBoxChanged(key);
        this.requestRender();
      }
    };

    /**
     * 加载器部分
     */
    this.loadStageAsset(bgUuid, setup);
  }

  /**
   * 添加视频背景
   * @param key 背景的标识，一般和背景类型有关
   * @param url 背景图片url
   */
  public addVideoBg(key: string, url: string) {
    // 准备用于存放这个背景的 Container
    const thisBgContainer = new WebGALPixiContainer();

    // 是否有相同 key 的背景
    const setBgIndex = this.backgroundObjects.findIndex((e) => e.key === key);
    const isBgSet = setBgIndex >= 0;

    // 已经有一个这个 key 的背景存在了
    if (isBgSet) {
      // 挤占
      this.removeStageObjectByKey(key);
    }

    // 挂载
    this.backgroundContainer.addChild(thisBgContainer);
    const bgUuid = uuid();
    this.backgroundObjects.push({
      uuid: bgUuid,
      key: key,
      pixiContainer: thisBgContainer,
      sourceUrl: url,
      sourceType: 'video',
      sourceExt: this.getExtName(url),
    });

    const setup = () => {
      const prepared = this.assets.getReady<PIXI.Texture>({ url, kind: 'texture' });
      if (!prepared) return;
      return acquireVideoTexture(prepared, url)
        .then(async ({ texture, video, release }) => {
          const object = this.getStageObjByUuid(bgUuid);
          if (!object) {
            release();
            return;
          }
          object.releaseInstance = release;
          await this.assets.prepare([texture]);
          if (!this.getStageObjByUuid(bgUuid)) return;
          const originalWidth = video.videoWidth;
          const originalHeight = video.videoHeight;
          const scaleX = this.stageWidth / originalWidth;
          const scaleY = this.stageHeight / originalHeight;
          const targetScale = Math.max(scaleX, scaleY);
          const bgSprite = new PIXI.Sprite(texture);
          bgSprite.scale.x = targetScale;
          bgSprite.scale.y = targetScale;
          bgSprite.anchor.set(0.5);
          bgSprite.position.y = this.stageHeight / 2;
          thisBgContainer.setBaseX(this.stageWidth / 2);
          thisBgContainer.setBaseY(this.stageHeight / 2);
          thisBgContainer.pivot.set(0, this.stageHeight / 2);
          thisBgContainer.addChild(bgSprite);
          void video.play().catch((error) => logger.warn('视频背景播放失败', error));
          this.notifyTargetReferenceBoxChanged(key);
          this.requestRender();
        })
        .catch((error) => logger.warn(`视频背景加载失败：${url}`, error));
    };

    /**
     * 加载器部分
     */
    this.loadStageAsset(bgUuid, setup);
  }

  /**
   * 添加立绘
   * @param key 立绘的标识，一般和立绘位置有关
   * @param url 立绘图片url
   * @param presetPosition
   */
  public addFigure(key: string, url: string, presetPosition: IFigurePosition = 'center') {
    // 准备用于存放这个立绘的 Container
    const thisFigureContainer = new WebGALPixiContainer();

    // 是否有相同 key 的立绘
    const setFigIndex = this.figureObjects.findIndex((e) => e.key === key);
    const isFigSet = setFigIndex >= 0;

    // 已经有一个这个 key 的立绘存在了
    if (isFigSet) {
      this.removeStageObjectByKey(key);
    }

    const metadata = this.getFigureMetadataByKey(key);
    if (metadata) {
      if (metadata.zIndex) {
        thisFigureContainer.zIndex = metadata.zIndex;
      }
      if (metadata.blendMode) {
        thisFigureContainer.blendMode = metadata.blendMode;
      }
    }
    // 挂载
    this.figureContainer.addChild(thisFigureContainer);
    const figureUuid = uuid();
    const sourceExt = this.getExtName(url);
    this.figureObjects.push({
      uuid: figureUuid,
      key: key,
      pixiContainer: thisFigureContainer,
      sourceUrl: url,
      sourceType: sourceExt === 'gif' ? 'gif' : 'img',
      sourceExt,
    });
    // 完成图片加载后执行的函数
    const setup = () => {
      // 对象已同步入表，资源就绪后直接挂载；动画由 commit 后的演出启动。
      const texture = this.assets.getReady<PIXI.Texture>({ url, kind: 'texture' });
      if (texture && this.getStageObjByUuid(figureUuid)) {
        const layout = stagePluginRegistry.computeFigureLayout({
          figureKind: sourceExt === 'gif' ? 'gif' : 'image',
          adapterId: '@webgal/texture',
          position: presetPosition,
          intrinsicWidth: texture.width,
          intrinsicHeight: texture.height,
          stageWidth: this.stageWidth,
          stageHeight: this.stageHeight,
        });
        const figureSprite = new PIXI.Sprite(texture);
        figureSprite.scale.x = layout.scaleX;
        figureSprite.scale.y = layout.scaleY;
        figureSprite.anchor.set(0.5);
        figureSprite.position.y = this.stageHeight / 2;
        thisFigureContainer.setBaseY(layout.baseY);
        thisFigureContainer.setBaseX(layout.baseX);
        thisFigureContainer.pivot.set(layout.pivotX, layout.pivotY);
        thisFigureContainer.addChild(figureSprite);
        if (texture.baseTexture.resource instanceof GifResource) texture.baseTexture.resource.play();
        this.notifyTargetReferenceBoxChanged(key);
        this.requestRender();
      }
    };

    this.loadStageAsset(figureUuid, setup);
  }

  // eslint-disable-next-line max-params
  public addCustomFigure(key: string, url: string, position: IFigurePosition, adapter: FigureRendererAdapter) {
    const thisFigureContainer = new WebGALPixiContainer();
    if (this.figureObjects.some((e) => e.key === key)) {
      this.removeStageObjectByKey(key);
    }
    const metadata = this.getFigureMetadataByKey(key);
    if (metadata?.zIndex !== undefined) thisFigureContainer.zIndex = metadata.zIndex;
    if (metadata?.blendMode !== undefined) thisFigureContainer.blendMode = metadata.blendMode;

    this.figureContainer.addChild(thisFigureContainer);
    const figureUuid = uuid();
    const ext = this.getExtName(url);
    const stageObj: IStageObject = {
      uuid: figureUuid,
      key,
      pixiContainer: thisFigureContainer,
      sourceUrl: url,
      sourceType: adapter.id,
      sourceExt: ext,
    };
    this.figureObjects.push(stageObj);

    const viewState = stageStateManager.getViewStageState();
    const motionEntry = viewState.live2dMotion.find((e) => e.target === key);
    const mountCtx: FigureMountContext = {
      key,
      uuid: figureUuid,
      url,
      ext,
      position,
      overrideBounds: motionEntry?.overrideBounds,
      container: thisFigureContainer,
      stageDimensions: { width: this.stageWidth, height: this.stageHeight },
      loadAsset: <T = unknown>(req: { url: string; kind: string }, onReady: (val: T) => void) => {
        this.loadStageAsset(
          figureUuid,
          () => {
            const val = this.assets.getReady<T>(req);
            if (val !== undefined && this.getStageObjByUuid(figureUuid)) onReady(val);
          },
          req,
        );
      },
      applyInitialLayout: (intrinsicSize, figureKind) => {
        const layout = stagePluginRegistry.computeFigureLayout({
          figureKind,
          adapterId: adapter.id,
          position,
          intrinsicWidth: intrinsicSize.width,
          intrinsicHeight: intrinsicSize.height,
          stageWidth: this.stageWidth,
          stageHeight: this.stageHeight,
          overrideBounds: motionEntry?.overrideBounds,
        });
        for (const child of thisFigureContainer.children) {
          child.scale.set(layout.scaleX, layout.scaleY);
          child.position.y = this.stageHeight / 2;
        }
        thisFigureContainer.setBaseX(layout.baseX);
        thisFigureContainer.setBaseY(layout.baseY);
        thisFigureContainer.pivot.set(layout.pivotX, layout.pivotY);
      },
      notifyReferenceBoxChanged: () => this.notifyTargetReferenceBoxChanged(key),
      getInitialLive2DState: () => {
        const latest = stageStateManager.getViewStageState();
        const mot = latest.live2dMotion.find((e) => e.target === key);
        const exp = latest.live2dExpression.find((e) => e.target === key);
        const blk = latest.live2dBlink.find((e) => e.target === key);
        const foc = latest.live2dFocus.find((e) => e.target === key);
        return {
          motion: mot?.motion,
          skin: mot?.skin,
          expression: exp?.expression,
          blink: blk?.blink ? { ...baseBlinkParam, ...blk.blink } : undefined,
          focus: foc?.focus ? { ...baseFocusParam, ...foc.focus } : undefined,
        };
      },
      requestRender: () => this.requestRender(),
    };

    Promise.resolve(adapter.mount(mountCtx))
      .then((handle) => {
        const current = this.getStageObjByUuid(figureUuid);
        if (!current) {
          handle.destroy?.();
          return;
        }
        current.handle = handle;
        current.sourceType = handle.sourceType || adapter.id;
        current.releaseInstance = () => handle.destroy?.();
        this.updateTickerStatus();
      })
      .catch((err) => logger.warn(`插件立绘适配器 "${adapter.id}" 挂载失败: ${url}`, err));
  }

  // eslint-disable-next-line max-params
  public addLive2dFigure(key: string, jsonPath: string, pos: IFigurePosition) {
    try {
      let stageWidth = this.stageWidth;
      let stageHeight = this.stageHeight;

      figureCash.push(jsonPath);

      const thisFigureContainer = new WebGALPixiContainer();

      const setFigIndex = this.figureObjects.findIndex((e) => e.key === key);
      if (setFigIndex >= 0) {
        this.removeStageObjectByKey(key);
      }

      const metadata = this.getFigureMetadataByKey(key);
      if (metadata) {
        if (metadata.zIndex !== undefined) {
          thisFigureContainer.zIndex = metadata.zIndex;
        }
        if (metadata.blendMode !== undefined) {
          thisFigureContainer.blendMode = metadata.blendMode;
        }
      }
      this.figureContainer.addChild(thisFigureContainer);
      const figureUuid = uuid();
      this.figureObjects.push({
        uuid: figureUuid,
        key: key,
        pixiContainer: thisFigureContainer,
        sourceUrl: jsonPath,
        sourceType: 'live2d',
        sourceExt: 'json',
      });
      // eslint-disable-next-line @typescript-eslint/no-this-alias
      const instance = this;

      const setup = () => {
        if (thisFigureContainer && this.getStageObjByUuid(figureUuid)) {
          return (async function () {
            await Live2D.ready;
            if (!Live2D.isAvailable || !instance.getStageObjByUuid(figureUuid)) return;
            let overrideBounds: [number, number, number, number] = [0, 0, 0, 0];
            const mot = stageStateManager.getViewStageState().live2dMotion.find((e) => e.target === key);
            if (mot?.overrideBounds) {
              overrideBounds = mot.overrideBounds;
            }
            const models = await Promise.all([
              Live2D.Live2DModel.from(jsonPath, {
                autoInteract: false,
                overWriteBounds: {
                  x0: overrideBounds[0],
                  y0: overrideBounds[1],
                  x1: overrideBounds[2],
                  y1: overrideBounds[3],
                },
              }),
            ]);

            models.forEach((model) => {
              if (!instance.getStageObjByUuid(figureUuid)) {
                model.destroy();
                return;
              }
              stageWidth = instance.stageWidth;
              stageHeight = instance.stageHeight;
              const layout = stagePluginRegistry.computeFigureLayout({
                figureKind: 'live2d',
                adapterId: '@webgal/live2d',
                position: pos,
                intrinsicWidth: model.width,
                intrinsicHeight: model.height,
                stageWidth,
                stageHeight,
                overrideBounds,
              });
              model.scale.x = layout.scaleX;
              model.scale.y = layout.scaleY;
              model.anchor.set(0.5);
              model.pivot.x += (overrideBounds[0] + overrideBounds[2]) * 0.5;
              model.pivot.y += (overrideBounds[1] + overrideBounds[3]) * 0.5;
              model.position.x = 0;
              model.position.y = stageHeight / 2;

              thisFigureContainer.setBaseY(layout.baseY);
              thisFigureContainer.setBaseX(layout.baseX);
              thisFigureContainer.pivot.set(0, stageHeight / 2);

              let animation_index = 0;
              let priority_number = 3;

              let motionToSet = '';
              const motionFromState = stageStateManager.getViewStageState().live2dMotion.find((e) => e.target === key);
              if (motionFromState) {
                motionToSet = motionFromState.motion;
              }
              instance.updateL2dMotionByKey(key, motionToSet);
              model.motion(motionToSet, animation_index, priority_number);

              let expressionToSet = '';
              const expressionFromState = stageStateManager
                .getViewStageState()
                .live2dExpression.find((e) => e.target === key);
              if (expressionFromState) {
                expressionToSet = expressionFromState.expression;
              }
              instance.updateL2dExpressionByKey(key, expressionToSet);
              model.expression(expressionToSet);

              let blinkToSet: BlinkParam = baseBlinkParam;
              const blinkFromState = stageStateManager.getViewStageState().live2dBlink.find((e) => e.target === key);
              if (blinkFromState) {
                blinkToSet = { ...blinkToSet, ...blinkFromState.blink };
              }
              instance.updateL2dBlinkByKey(key, blinkToSet);
              model.internalModel?.setBlinkParam(blinkToSet);

              let focusToSet: FocusParam = baseFocusParam;
              const focusFromState = stageStateManager.getViewStageState().live2dFocus.find((e) => e.target === key);
              if (focusFromState) {
                focusToSet = { ...focusToSet, ...focusFromState.focus };
              }
              instance.updateL2dFocusByKey(key, focusToSet);
              model.internalModel?.focusController?.focus(focusToSet.x, focusToSet.y, focusToSet.instant);

              Live2D.SoundManager.volume = 0;
              // 在每帧动作计算完毕、提交给 coreModel 之前重放受管口型值，防止动作覆盖嘴巴参数
              model.internalModel?.on?.('beforeModelUpdate', () => {
                const mouthVal = instance.managedMouthOpenY.get(key);
                if (mouthVal !== undefined) {
                  model.internalModel?.coreModel?.setParamFloat?.('PARAM_MOUTH_OPEN_Y', mouthVal);
                  model.internalModel?.coreModel?.setParameterValueById?.('ParamMouthOpenY', mouthVal);
                }
              });

              thisFigureContainer.addChild(model);
              stagePluginRegistry.notifyLive2DModelCreated(key, model);
              instance.notifyTargetReferenceBoxChanged(key);
              instance.requestRender();
            });
          })().catch((error) => logger.warn(`Live2D 加载失败：${jsonPath}`, error));
        }
      };

      this.loadStageAsset(figureUuid, setup);
    } catch (error) {
      console.error('Live2d Module err: ' + error);
    }
  }

  public changeModelMotionByKey(key: string, motion: string) {
    const target = this.figureObjects.find((e) => e.key === key && !e.isExiting);
    if (target?.handle?.setMotion) {
      target.handle.setMotion(motion);
      return;
    }
    if (target?.sourceType === 'live2d') {
      const figureRecordTarget = this.live2dFigureRecorder.find((e) => e.target === key);
      if (target && figureRecordTarget?.motion !== motion) {
        const container = target.pixiContainer;
        if (!container) return;
        const children = container.children;
        for (const model of children) {
          let category_name = motion;
          let animation_index = 0;
          let priority_number = 3; // @ts-ignore
          const internalModel = model?.internalModel ?? undefined;
          internalModel?.motionManager?.stopAllMotions?.();
          // @ts-ignore
          model.motion(category_name, animation_index, priority_number);
        }
        this.updateL2dMotionByKey(key, motion);
      }
    } else if (target?.sourceType === 'spine') {
      this.changeSpineAnimationByKey(key, motion);
    }
  }

  public changeSpineAnimationByKey(key: string, animation: string) {
    const target = this.figureObjects.find((e) => e.key === key && !e.isExiting);
    if (target?.sourceType !== 'spine') return;

    const container = target.pixiContainer;
    if (!container) return;
    const sprite = container.children[0] as PIXI.Container;
    if (sprite?.children?.[0]) {
      const spineObject = sprite.children[0];
      // @ts-ignore
      if (spineObject.state && spineObject.spineData) {
        // @ts-ignore
        const animationExists = spineObject.spineData.animations.find((anim: any) => anim.name === animation);
        let targetCurrentAnimation = target?.spineAnimation ?? '';
        if (animationExists && targetCurrentAnimation !== animation) {
          target!.spineAnimation = animation;
          // @ts-ignore
          spineObject.state.setAnimation(0, animation, false);
        }
      }
    }
  }

  public changeSpineSkinByKey(key: string, skin: string) {
    if (!skin) return;

    const target = this.figureObjects.find((e) => e.key === key && !e.isExiting);
    if (target?.handle?.setMotion) {
      const mot = stageStateManager.getViewStageState().live2dMotion.find((e) => e.target === key);
      target.handle.setMotion(mot?.motion ?? '', skin);
      return;
    }
    if (target?.sourceType !== 'spine') return;

    const container = target.pixiContainer;
    if (!container) return;
    const sprite = container.children[0] as PIXI.Container;
    if (sprite?.children?.[0]) {
      const spineObject = sprite.children[0];
      // @ts-ignore
      const skeleton = spineObject.skeleton;
      // @ts-ignore
      const skeletonData = skeleton?.data ?? spineObject.spineData;
      const skinObject =
        // @ts-ignore
        skeletonData?.findSkin?.(skin) ??
        // @ts-ignore
        skeletonData?.skins?.find((item: any) => item.name === skin);

      if (!skeleton || !skinObject) {
        logger.warn(`Spine skin not found: ${skin} on ${key}`);
        return;
      }

      try {
        // @ts-ignore
        if (typeof skeleton.setSkinByName === 'function') {
          // @ts-ignore
          skeleton.setSkinByName(skin);
        } else {
          // @ts-ignore
          skeleton.setSkin(skinObject);
        }
      } catch (error) {
        // @ts-ignore
        skeleton.setSkin?.(skinObject);
      }

      // @ts-ignore
      if (typeof skeleton.setSlotsToSetupPose === 'function') {
        // @ts-ignore
        skeleton.setSlotsToSetupPose();
      } else {
        // @ts-ignore
        skeleton.setupPoseSlots?.();
      }

      // @ts-ignore
      spineObject.state?.apply?.(skeleton);
      // @ts-ignore
      skeleton.updateWorldTransform?.();
    }
  }

  public changeModelExpressionByKey(key: string, expression: string) {
    const target = this.figureObjects.find((e) => e.key === key && !e.isExiting);
    if (target?.handle?.setExpression) {
      target.handle.setExpression(expression);
      return;
    }
    if (target?.sourceType !== 'live2d') return;
    const figureRecordTarget = this.live2dFigureRecorder.find((e) => e.target === key);
    if (target && figureRecordTarget?.expression !== expression) {
      const container = target.pixiContainer;
      if (!container) return;
      const children = container.children;
      for (const model of children) {
        // @ts-ignore
        model.expression(expression);
      }
      this.updateL2dExpressionByKey(key, expression);
    }
  }

  public changeModelBlinkByKey(key: string, blinkParam: BlinkParam) {
    const target = this.figureObjects.find((e) => e.key === key && !e.isExiting);
    if (target?.handle?.setBlink) {
      target.handle.setBlink(blinkParam);
      return;
    }
    if (target?.sourceType !== 'live2d') return;
    const figureRecordTarget = this.live2dFigureRecorder.find((e) => e.target === key);
    if (target && !isEqual(figureRecordTarget?.blink, blinkParam)) {
      const container = target.pixiContainer;
      if (!container) return;
      const children = container.children;
      let newBlinkParam: BlinkParam = { ...baseBlinkParam, ...blinkParam };
      if (figureRecordTarget?.blink) {
        newBlinkParam = { ...cloneDeep(figureRecordTarget.blink), ...blinkParam };
      }
      for (const model of children) {
        // @ts-ignore
        model?.internalModel?.setBlinkParam?.(newBlinkParam);
      }
      this.updateL2dBlinkByKey(key, newBlinkParam);
    }
  }

  public changeModelFocusByKey(key: string, focusParam: FocusParam) {
    const target = this.figureObjects.find((e) => e.key === key && !e.isExiting);
    if (target?.handle?.setFocus) {
      target.handle.setFocus(focusParam);
      return;
    }
    if (target?.sourceType !== 'live2d') return;
    const figureRecordTarget = this.live2dFigureRecorder.find((e) => e.target === key);
    if (target && !isEqual(figureRecordTarget?.focus, focusParam)) {
      const container = target.pixiContainer;
      if (!container) return;
      const children = container.children;
      let newFocusParam: FocusParam = { ...baseFocusParam, ...focusParam };
      if (figureRecordTarget?.focus) {
        newFocusParam = { ...cloneDeep(figureRecordTarget.focus), ...focusParam };
      }
      for (const model of children) {
        // @ts-ignore
        model?.internalModel?.focusController.focus(newFocusParam.x, newFocusParam.y, newFocusParam.instant);
      }
      this.updateL2dFocusByKey(key, newFocusParam);
    }
  }

  /**
   * 设置受管连续口型张合度（0..1）；传入 null 表示语音或模拟口型结束，归零并释放控制权给模型自身动作。
   */
  public setManagedMouthOpenY(key: string, openY: number | null) {
    const clamped = openY === null ? null : Math.max(0, Math.min(1, openY));
    if (clamped === null) {
      this.managedMouthOpenY.delete(key);
    } else {
      this.managedMouthOpenY.set(key, clamped);
    }
    const target = this.figureObjects.find((e) => e.key === key && !e.isExiting);
    if (target?.handle?.setMouthOpenY) {
      target.handle.setMouthOpenY(clamped);
      this.requestRender();
      return;
    }
    if (target && target.sourceType === 'live2d') {
      const writeVal = clamped ?? 0;
      const container = target.pixiContainer;
      if (!container) return;
      for (const model of container.children) {
        // @ts-ignore
        model?.internalModel?.coreModel?.setParamFloat?.('PARAM_MOUTH_OPEN_Y', writeVal);
        // @ts-ignore
        model?.internalModel?.coreModel?.setParameterValueById?.('ParamMouthOpenY', writeVal);
      }
      this.requestRender();
    }
  }

  public setModelMouthY(key: string, y: number) {
    if (y <= 0) {
      this.setManagedMouthOpenY(key, null);
      return;
    }
    const paramY = y < 50 ? 0 : Math.min(1, (y - 50) / 50);
    this.setManagedMouthOpenY(key, paramY);
  }

  public getStageObjByKey(key: string) {
    return [...this.figureObjects, ...this.backgroundObjects, this.mainStageObject].find((e) => e.key === key);
  }

  public queryTargetReferenceBox(target: string): QueryTargetReferenceBoxResult {
    return queryStageObjectReferenceBox(target, this.getStageObjByKey(target), {
      width: this.stageWidth,
      height: this.stageHeight,
    });
  }

  public waitForTargetReferenceBox(target: string, timeoutMs: number): Promise<void> {
    return new Promise((resolve) => {
      const existingWaiters = this.referenceBoxWaiters.get(target);
      const waiters = existingWaiters ?? new Set<() => void>();
      if (!existingWaiters) {
        this.referenceBoxWaiters.set(target, waiters);
      }

      let timeoutId = 0;
      const resolveAndCleanup = () => {
        window.clearTimeout(timeoutId);
        waiters.delete(resolveAndCleanup);
        if (waiters.size === 0) {
          this.referenceBoxWaiters.delete(target);
        }
        resolve();
      };

      timeoutId = window.setTimeout(resolveAndCleanup, timeoutMs);
      waiters.add(resolveAndCleanup);
    });
  }

  public getStageObjByUuid(objUuid: string) {
    return [...this.figureObjects, ...this.backgroundObjects, this.mainStageObject].find((e) => e.uuid === objUuid);
  }

  public getAllStageObj() {
    return [...this.figureObjects, ...this.backgroundObjects, this.mainStageObject];
  }

  public removeStageObjectByKey(key: string) {
    this.managedMouthOpenY.delete(key);
    const recordIndex = this.live2dFigureRecorder.findIndex((e) => e.target === key);
    if (recordIndex >= 0) {
      this.live2dFigureRecorder.splice(recordIndex, 1);
    }
    const indexFig = this.figureObjects.findIndex((e) => e.key === key);
    const indexBg = this.backgroundObjects.findIndex((e) => e.key === key);
    if (indexFig >= 0) {
      const bgSprite = this.figureObjects[indexFig];
      if (bgSprite.pixiContainer)
        for (const element of bgSprite.pixiContainer.children) {
          element.destroy({ children: true });
        }
      if (bgSprite.pixiContainer) {
        bgSprite.pixiContainer.destroy();
        this.figureContainer.removeChild(bgSprite.pixiContainer);
      }
      bgSprite.releaseInstance?.();
      this.assets.release(bgSprite.uuid);
      bgSprite.pixiContainer = null;
      this.figureObjects.splice(indexFig, 1);
      this.notifyTargetReferenceBoxChanged(key);
    }
    if (indexBg >= 0) {
      const bgSprite = this.backgroundObjects[indexBg];
      if (bgSprite.pixiContainer)
        for (const element of bgSprite.pixiContainer.children) {
          element.destroy({ children: true });
        }
      if (bgSprite.pixiContainer) {
        bgSprite.pixiContainer.destroy();
        this.backgroundContainer.removeChild(bgSprite.pixiContainer);
      }
      bgSprite.releaseInstance?.();
      this.assets.release(bgSprite.uuid);
      bgSprite.pixiContainer = null;
      this.backgroundObjects.splice(indexBg, 1);
      this.notifyTargetReferenceBoxChanged(key);
    }
  }

  public getExtName(url: string) {
    return (url.split(/[?#]/)[0].split('.').pop() ?? 'png').toLowerCase();
  }

  public getFigureMetadataByKey(key: string): IFigureMetadata | undefined {
    return stageStateManager.getViewStageState().figureMetaData[key];
  }

  public loadStageAsset(stageUuid: string, setup: () => void | Promise<void>, request?: ResourceRequest) {
    const object = this.getStageObjByUuid(stageUuid);
    if (!object) return;
    request ??= {
      url: object.sourceUrl,
      kind: object.sourceType === 'live2d' || object.sourceType === 'spine' ? object.sourceType : 'texture',
    };
    this.assets.retain(stageUuid, request);
    const pendingOwner = `${stageUuid}:pending:${uuid()}`;
    this.assets.retain(pendingOwner, request);
    const mount = () => (this.getStageObjByUuid(stageUuid) ? setup() : undefined);
    try {
      const operation =
        this.assets.getReady(request) !== undefined
          ? Promise.resolve(mount())
          : this.assets
              .ensureReady(request)
              .catch(() => this.assets.ensureReady(request!))
              .then(mount);
      void operation
        .catch((error) => logger.warn(`舞台资源加载失败：${request!.url}`, error))
        .finally(() => this.assets.release(pendingOwner));
    } catch (error) {
      this.assets.release(pendingOwner);
      logger.warn(`舞台资源挂载失败：${request.url}`, error);
    }
  }

  private updateL2dMotionByKey(target: string, motion: string) {
    const figureTargetIndex = this.live2dFigureRecorder.findIndex((e) => e.target === target);
    if (figureTargetIndex >= 0) {
      this.live2dFigureRecorder[figureTargetIndex].motion = motion;
    } else {
      this.live2dFigureRecorder.push({ target, motion, expression: '', blink: baseBlinkParam, focus: baseFocusParam });
    }
  }

  private updateL2dExpressionByKey(target: string, expression: string) {
    const figureTargetIndex = this.live2dFigureRecorder.findIndex((e) => e.target === target);
    if (figureTargetIndex >= 0) {
      this.live2dFigureRecorder[figureTargetIndex].expression = expression;
    } else {
      this.live2dFigureRecorder.push({ target, motion: '', expression, blink: baseBlinkParam, focus: baseFocusParam });
    }
  }

  private updateL2dBlinkByKey(target: string, blink: BlinkParam) {
    const figureTargetIndex = this.live2dFigureRecorder.findIndex((e) => e.target === target);
    if (figureTargetIndex >= 0) {
      this.live2dFigureRecorder[figureTargetIndex].blink = blink;
    } else {
      this.live2dFigureRecorder.push({ target, motion: '', expression: '', blink, focus: baseFocusParam });
    }
  }

  private updateL2dFocusByKey(target: string, focus: FocusParam) {
    const figureTargetIndex = this.live2dFigureRecorder.findIndex((e) => e.target === target);
    if (figureTargetIndex >= 0) {
      this.live2dFigureRecorder[figureTargetIndex].focus = focus;
    } else {
      this.live2dFigureRecorder.push({ target, motion: '', expression: '', blink: baseBlinkParam, focus });
    }
  }

  public notifyTargetReferenceBoxChanged(target: string): void {
    const waiters = this.referenceBoxWaiters.get(target);
    if (!waiters) {
      return;
    }

    for (const resolve of [...waiters]) {
      resolve();
    }
  }

  private lockStageObject(targetName: string) {
    this.lockTransformTarget.push(targetName);
  }

  private unlockStageObject(targetName: string) {
    const index = this.lockTransformTarget.findIndex((name) => name === targetName);
    if (index >= 0) this.lockTransformTarget.splice(index, 1);
  }

  private createReactiveList<T extends object>(array: T[]): T[] {
    return new Proxy(array, {
      // eslint-disable-next-line max-params
      set: (target, property, value, receiver) => {
        const result = Reflect.set(target, property, value, receiver);
        this.updateTickerStatus();
        return result;
      },
      deleteProperty: (target, property) => {
        const result = Reflect.deleteProperty(target, property);
        this.updateTickerStatus();
        return result;
      },
    });
  }

  private updateTickerStatus() {
    if (this.isTickerUpdatePending) return;
    this.isTickerUpdatePending = true;

    Promise.resolve().then(() => {
      this.isTickerUpdatePending = false;
      const app = this.currentApp;
      if (!app) return;

      const hasActiveAnimations = this.stageAnimations.length > 0;
      const allObjects = [...this.figureObjects, ...this.backgroundObjects];
      const hasDynamicObjects = allObjects.some(
        (obj) =>
          obj.sourceType === 'live2d' ||
          obj.sourceType === 'spine' ||
          obj.sourceType === 'video' ||
          obj.sourceType === 'gif' ||
          Boolean(obj.handle && obj.sourceType !== 'img'),
      );

      const shouldRun = hasActiveAnimations || hasDynamicObjects;

      if (shouldRun) {
        if (!app.ticker.started) {
          app.ticker.start();
          logger.debug('Ticker: STARTED');
        }
      } else {
        if (app.ticker.started) {
          app.ticker.stop();
          this.currentApp?.render();
          logger.debug('Ticker: STOPPED');
        } else {
          this.requestRender();
        }
      }
    });
  }
}
