import * as PIXI from 'pixi.js';
import { __INFO } from '@/config/info';
import { Live2D } from '@/Core/WebGAL';
import { assetSetter, fileType } from '@/Core/util/gameAssetsAccess/assetSetter';
import type { GameAssetKind, WebgalPlugin, WebgalPluginSdk } from '@/Core/kernel/types';

declare global {
  interface Window {
    __WEBGAL_PLUGIN_SDK__?: Readonly<WebgalPluginSdk>;
  }
  // eslint-disable-next-line no-var
  var __WEBGAL_PLUGIN_SDK__: Readonly<WebgalPluginSdk> | undefined;
}

const ASSET_KIND_MAP: Record<GameAssetKind, fileType> = {
  background: fileType.background,
  bgm: fileType.bgm,
  figure: fileType.figure,
  scene: fileType.scene,
  tex: fileType.tex,
  vocal: fileType.vocal,
  video: fileType.video,
};

export function resolvePluginAssetUrl(pluginId: string, relativePath: string): string {
  if (/^(?:https?:)?\/\//i.test(relativePath) || relativePath.startsWith('data:')) {
    return relativePath;
  }
  const cleanPath = relativePath.replace(/^[./]+/, '');
  const base = typeof document !== 'undefined' && document.baseURI ? document.baseURI : '';
  const rel = `./game/plugins/${pluginId}/${cleanPath}`;
  if (!base) return rel;
  try {
    return new URL(rel, base).href;
  } catch {
    return rel;
  }
}

export function createWebgalPluginSdk(): Readonly<WebgalPluginSdk> {
  return Object.freeze({
    sdkVersion: '1.0.0' as const,
    engineVersion: __INFO.version,
    pixi: PIXI,
    getLive2DDisplay: () => (Live2D.isAvailable && Live2D.Live2DModel ? { Live2DModel: Live2D.Live2DModel } : null),
    resolvePluginAssetUrl,
    resolveGameAssetUrl: (fileName: string, assetKind: GameAssetKind) =>
      assetSetter(fileName, ASSET_KIND_MAP[assetKind]),
    definePlugin: (plugin: WebgalPlugin) => plugin,
  });
}

export function installGlobalPluginSdk(): Readonly<WebgalPluginSdk> {
  if (typeof window === 'undefined') {
    return createWebgalPluginSdk();
  }
  if (window.__WEBGAL_PLUGIN_SDK__) {
    return window.__WEBGAL_PLUGIN_SDK__;
  }
  const sdk = createWebgalPluginSdk();
  Object.defineProperty(window, '__WEBGAL_PLUGIN_SDK__', {
    value: sdk,
    writable: false,
    configurable: false,
    enumerable: true,
  });
  return sdk;
}
