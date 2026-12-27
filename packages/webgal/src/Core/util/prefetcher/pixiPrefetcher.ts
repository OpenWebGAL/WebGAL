import { IScene } from '@/Core/controller/scene/sceneInterface';
import { ResourceRequest } from '@/Core/controller/stage/pixi/assets/resourceTypes';
import { kernelCommandRegistry } from '@/Core/kernel/commandRegistry';

/** 只预测路径已确定的舞台资源（同时收集内置与插件自定义指令注册的预热请求）。 */
export function getPixiPrefetchRequests(scene: IScene, start: number, lookahead: number): ResourceRequest[] {
  const requests: ResourceRequest[] = [];
  for (const sentence of scene.sentenceList.slice(start, start + lookahead + 1)) {
    requests.push(...kernelCommandRegistry.collectPixiPrefetchRequests(sentence));
  }
  return requests;
}
