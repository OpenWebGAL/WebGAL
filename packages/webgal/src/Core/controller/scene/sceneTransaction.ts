import cloneDeep from 'lodash/cloneDeep';
import { normalizeLegacyCommandId, type IScene } from '@/Core/controller/scene/sceneInterface';
import { sceneFetcher } from '@/Core/controller/scene/sceneFetcher';
import { sceneParser } from '@/Core/parser/sceneParser';
import { stopAllPerform } from '@/Core/controller/gamePlay/stopAllPerform';
import type { IStageState } from '@/Core/Modules/stage/stageInterface';
import type { IBacklogItem } from '@/Core/Modules/backlog';
import type { ISceneEntry } from '@/Core/Modules/scene';
import { WebGAL } from '@/Core/WebGAL';
import { kernelEvents } from '@/Core/kernel/kernelEvents';
import { logger } from '@/Core/util/logger';

/**
 * 将历史旧存档（4.7.x 及更早版本）PerformList 中持久化的数字枚举指令编号一次性迁移为字符串 CommandId。
 */
export function normalizeSavedStageState(rawState: IStageState): IStageState {
  const normalized = cloneDeep(rawState);
  normalized.characterFigures ??= [];
  normalized.pluginState ??= {};
  if (Array.isArray(normalized.PerformList)) {
    for (const item of normalized.PerformList) {
      if (item?.script && typeof (item.script.command as unknown) === 'number') {
        item.script.command = normalizeLegacyCommandId(item.script.command as unknown as number);
      }
    }
  }
  return normalized;
}

export function normalizeSavedBacklog(items: readonly IBacklogItem[]): IBacklogItem[] {
  return items.map((entry) => ({
    saveScene: cloneDeep(entry.saveScene),
    currentStageState: normalizeSavedStageState(entry.currentStageState),
  }));
}

export interface SceneCheckoutRequest {
  sceneName: string;
  sceneUrl: string;
  sentenceId: number;
  sceneStack: ISceneEntry[];
  currentLocals?: IStageState['GameVar'];
  refetchScene?: boolean;
  onAtomicApply: () => void;
}

/**
 * 异步场景切换事务控制器：
 * 使用单调递增的 transitionEpoch 与 lockSceneWrite 屏障，防止剧本异步拉取期间用户点击或连续读档引发新行号跑旧剧本的竞态。
 */
class SceneTransitionController {
  private epoch = 0;

  public async checkout(req: SceneCheckoutRequest): Promise<boolean> {
    const myEpoch = ++this.epoch;
    WebGAL.sceneManager.lockSceneWrite = true;
    kernelEvents.emit('scene:before-transition', {
      targetSceneUrl: req.sceneUrl,
      targetSentenceId: req.sentenceId,
    });

    // 立即停止旧场景仍在播放的演出，防止异步拉取期间残留定时器修改舞台
    stopAllPerform();

    try {
      let targetScene: IScene | null = null;
      const shouldFetch =
        req.refetchScene !== false || WebGAL.sceneManager.sceneData.currentScene.sceneUrl !== req.sceneUrl;

      if (shouldFetch && req.sceneUrl) {
        const rawScene = await sceneFetcher(req.sceneUrl);
        if (myEpoch !== this.epoch) {
          return false;
        }
        targetScene = sceneParser(rawScene, req.sceneName, req.sceneUrl);
      }

      if (myEpoch !== this.epoch) {
        return false;
      }

      // 原子化对齐场景树、行号、调用栈与舞台状态
      if (targetScene) {
        WebGAL.sceneManager.sceneData.currentScene = targetScene;
        WebGAL.sceneManager.settledScenes.add(targetScene.sceneUrl);
      }
      WebGAL.sceneManager.sceneData.currentSentenceId = req.sentenceId;
      WebGAL.sceneManager.sceneData.sceneStack = cloneDeep(req.sceneStack);
      WebGAL.sceneManager.sceneData.currentLocals = cloneDeep(req.currentLocals ?? {});

      req.onAtomicApply();
      kernelEvents.emit('scene:after-transition', {
        sceneName: WebGAL.sceneManager.sceneData.currentScene.sceneName,
        sentenceId: req.sentenceId,
      });
      return true;
    } catch (error) {
      logger.error(`切换场景事务失败: ${req.sceneUrl}`, error);
      return false;
    } finally {
      if (myEpoch === this.epoch) {
        WebGAL.sceneManager.lockSceneWrite = false;
      }
    }
  }
}

export const sceneTransitionController = new SceneTransitionController();
