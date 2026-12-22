import axios from 'axios';
import { normalizeSceneUrl } from '@/Core/util/gameAssetsAccess/sceneUrl';

/**
 * 原始场景文件获取函数
 * @param sceneUrl 场景文件路径
 */
export const sceneFetcher = (sceneUrl: string) => {
  const normalizedSceneUrl = normalizeSceneUrl(sceneUrl);
  return new Promise<string>((resolve, reject) => {
    let scenePath = '';
    try {
      scenePath = normalizedSceneUrl ? new URL(normalizedSceneUrl, window.location.href).pathname : '';
    } catch {
      scenePath = '';
    }
    if (!scenePath.endsWith('.txt')) {
      reject('Scene file must be a txt file');
      return;
    }
    axios
      .get(normalizedSceneUrl)
      .then((response) => {
        const rawScene: string = response.data.toString();
        resolve(rawScene);
      })
      .catch((e) => {
        reject(e);
      });
  });
};
