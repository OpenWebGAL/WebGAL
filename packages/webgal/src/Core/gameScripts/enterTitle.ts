import { ISentence } from '@/Core/controller/scene/sceneInterface';
import { sceneFetcher } from '@/Core/controller/scene/sceneFetcher';
import { playBgm } from '@/Core/controller/stage/playBgm';
import { resetStage } from '@/Core/controller/stage/resetStage';
import { dumpToStorageFast } from '@/Core/controller/storage/storageController';
import { createNonePerform, IPerform } from '@/Core/Modules/perform/performInterface';
import { sceneParser } from '@/Core/parser/sceneParser';
import { assetSetter, fileType } from '@/Core/util/gameAssetsAccess/assetSetter';
import { getStringArgByKey } from '@/Core/util/getSentenceArg';
import { logger } from '@/Core/util/logger';
import { WebGAL } from '@/Core/WebGAL';
import { setGuiAsset, setVisibility } from '@/store/GUIReducer';
import { webgalStore } from '@/store/store';

export interface EnterTitleOptions {
  bg?: string;
  bgm?: string;
}

function resolveTitleAssetUrl(raw: string, type: fileType): string {
  if (/^(?:https?:)?\/\//i.test(raw) || raw.startsWith('data:') || raw.startsWith('./') || raw.startsWith('/')) {
    return raw;
  }
  return assetSetter(raw, type);
}

/**
 * 退出启动引导态或序章舞台并进入主界面，保留玩家已有的快速存档与全部常规存档记录不动。
 */
export function performEnterTitle(options: EnterTitleOptions = {}): void {
  const dispatch = webgalStore.dispatch;

  if (options.bg) {
    dispatch(setGuiAsset({ asset: 'titleBg', value: resolveTitleAssetUrl(options.bg, fileType.background) }));
  }
  if (options.bgm) {
    dispatch(setGuiAsset({ asset: 'titleBgm', value: resolveTitleAssetUrl(options.bgm, fileType.bgm) }));
  }

  // 先标记退出启动引导态并打开标题页，避免后续舞台重置提交触发快速存档覆盖
  dispatch(setVisibility({ component: 'isBooting', visibility: false }));
  dispatch(setVisibility({ component: 'showTitle', visibility: true }));

  resetStage(true);
  dumpToStorageFast();

  const { titleBgm } = webgalStore.getState().GUI;
  playBgm(titleBgm);

  const startSceneUrl = assetSetter('start.txt', fileType.scene);
  sceneFetcher(startSceneUrl)
    .then((rawScene) => {
      WebGAL.sceneManager.resetScene();
      WebGAL.sceneManager.sceneData.currentScene = sceneParser(rawScene, 'start.txt', startSceneUrl);
      WebGAL.sceneManager.settledScenes.add(startSceneUrl);
      WebGAL.flowchartManager.waitForCurrentSceneDialog();
    })
    .catch((err) => {
      logger.warn('进入标题页后预载 start.txt 失败', err);
    });
}

/**
 * enterTitle 指令：重置当前开屏或序章舞台并打开主界面，支持 -bg 与 -bgm 动态覆盖本次会话的主界面资源。
 */
export const enterTitle = (sentence: ISentence): IPerform => {
  const bg = getStringArgByKey(sentence, 'bg');
  const bgm = getStringArgByKey(sentence, 'bgm');
  performEnterTitle({
    bg: bg || undefined,
    bgm: bgm || undefined,
  });
  return createNonePerform();
};
