import { sceneFetcher } from './sceneFetcher';
import { sceneParser } from '../../parser/sceneParser';
import { logger } from '../../util/logger';
import { continueSentence } from '@/Core/controller/gamePlay/nextSentence';
import { clearPrefetchLinks } from '@/Core/util/prefetcher/assetsPrefetcher';
import { normalizeSceneUrl } from '@/Core/util/gameAssetsAccess/sceneUrl';
import { setVisibility } from '@/store/GUIReducer';
import { webgalStore } from '@/store/store';
import { WebGAL } from '@/Core/WebGAL';

/**
 * 切换场景
 * @param sceneUrl 场景路径
 * @param sceneName 场景名称
 */
export const changeScene = (sceneUrl: string, sceneName: string) => {
  if (WebGAL.sceneManager.lockSceneWrite) {
    return;
  }
  WebGAL.sceneManager.lockSceneWrite = true;
  const isFastPreviewSceneWrite = WebGAL.gameplay.isFastPreview;
  let shouldAutoNext = false;
  const normalizedSceneUrl = normalizeSceneUrl(sceneUrl);
  // 场景写入到运行时
  const sceneWritePromise = sceneFetcher(normalizedSceneUrl)
    .then((rawScene) => {
      if (webgalStore.getState().GUI.isBooting) {
        webgalStore.dispatch(setVisibility({ component: 'isBooting', visibility: false }));
      }
      WebGAL.sceneManager.sceneData.currentScene = sceneParser(rawScene, sceneName, normalizedSceneUrl);
      WebGAL.sceneManager.sceneData.currentSentenceId = 0;
      clearPrefetchLinks();
      WebGAL.sceneManager.settledScenes.add(normalizedSceneUrl); // 放入已加载场景列表，避免递归加载相同场景
      WebGAL.flowchartManager.waitForCurrentSceneDialog();
      logger.debug('现在切换场景，切换后的结果：', WebGAL.sceneManager.sceneData);
      shouldAutoNext = !isFastPreviewSceneWrite;
    })
    .catch((e) => {
      logger.error('场景调用错误', e);
    })
    .finally(() => {
      WebGAL.sceneManager.lockSceneWrite = false;
      if (WebGAL.sceneManager.sceneWritePromise === sceneWritePromise) {
        WebGAL.sceneManager.sceneWritePromise = null;
      }
      if (shouldAutoNext) {
        // 场景写入完成后的第一句推进是内核流程，不应触发用户 next 语义。
        continueSentence();
      }
    });
  WebGAL.sceneManager.sceneWritePromise = sceneWritePromise;
};
