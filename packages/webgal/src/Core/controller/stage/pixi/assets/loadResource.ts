import { Texture } from 'pixi.js';
import { stagePluginRegistry } from '@/Core/kernel/stageRegistry';
import { Assets, decodeData } from './assetParsers';
import { LoadDependency, PreparedResource, ResourceRequest } from './resourceTypes';

export async function loadResource(request: ResourceRequest, dependency: LoadDependency): Promise<PreparedResource> {
  const customDesc = stagePluginRegistry.getResourceKind(request.kind);
  if (customDesc) {
    const loaded = await Assets.loader.load({ src: request.url, data: { webgalKind: customDesc.decodeAs } });
    const rawValue = loaded instanceof Texture ? loaded : decodeData(loaded, customDesc.decodeAs);
    if (customDesc.prepare) {
      const prepared = await customDesc.prepare(rawValue, request.url, dependency);
      const prevDispose = prepared.dispose;
      return {
        ...prepared,
        dispose: async () => {
          await prevDispose?.();
          await Assets.loader.unload(request.url);
        },
      };
    }
    return {
      value: rawValue,
      textures: rawValue instanceof Texture ? [rawValue] : [],
      dispose: () => Assets.loader.unload(request.url),
    };
  }

  if (request.kind === 'live2d') {
    const { loadLive2dResources } = await import('./live2dAssets');
    return loadLive2dResources(request.url, dependency);
  }
  if (request.kind === 'spine') {
    const { loadSpineResources } = await import('./spineAssets');
    return loadSpineResources(request.url, dependency);
  }
  if (request.kind === 'character') {
    const { loadCharacterResources } = await import('./characterAssets');
    return loadCharacterResources(request.url, { preset: request.preset, components: request.components }, dependency);
  }
  // 直接使用 loader：AssetManager 已按 kind + URL 管理条目，不需要 Resolver 的别名表。
  const loaded = await Assets.loader.load({ src: request.url, data: { webgalKind: request.kind } });
  const value = loaded instanceof Texture ? loaded : decodeData(loaded, request.kind);
  return {
    value,
    textures: value instanceof Texture ? [value] : [],
    dispose: () => Assets.loader.unload(request.url),
  };
}
