import { logger } from '../../util/logger';
import { IStageState } from '@/Core/Modules/stage/stageInterface';
import { webgalStore } from '@/store/store';
import { setVisibility } from '@/store/GUIReducer';
import { runScript } from '@/Core/controller/gamePlay/runScript';
import cloneDeep from 'lodash/cloneDeep';
import { WebGAL } from '@/Core/WebGAL';
import { stageStateManager } from '@/Core/Modules/stage/stageStateManager';
import { kernelCommandRegistry } from '@/Core/kernel/commandRegistry';
import { normalizeSavedStageState, sceneTransitionController } from '@/Core/controller/scene/sceneTransaction';

/**
 * 恢复演出：按 KernelCommandRegistry 中每条指令注册的 restoreStrategy 决定重跑、跳过还是自定义重建。
 */
export const restorePerform = (skipAnimation = false) => {
  const stageState = stageStateManager.getCalculationStageState();
  const performToRestore = cloneDeep(stageState.PerformList);
  stageStateManager.removeAllPerform();
  WebGAL.gameplay.performController.beginCollectingPerforms();
  try {
    performToRestore.forEach((e) => {
      if (kernelCommandRegistry.shouldSkipOnRestore(e.script)) {
        return;
      }
      const restorePerformFn = kernelCommandRegistry.getRestorePerform(e.script);
      if (restorePerformFn) {
        const ctx = kernelCommandRegistry.createExecutionContext(e.script, '@webgal/restore');
        const rebuilt = restorePerformFn(ctx);
        if (rebuilt) {
          WebGAL.gameplay.performController.arrangeNewPerform(rebuilt, e.script);
        }
        return;
      }
      runScript(e.script);
    });
  } finally {
    WebGAL.gameplay.performController.endCollectingPerforms();
  }
  stageStateManager.commit({ applyPixiEffects: false, skipAnimation });
  WebGAL.gameplay.performController.commitPendingPerforms();
  stageStateManager.applyCommittedPixiEffects();
};

/**
 * 从 backlog 跳转至一个先前的状态（经由异步场景切换事务保证剧本与行号原子就位）。
 */
export const jumpFromBacklog = (index: number, refetchScene = true) => {
  const dispatch = webgalStore.dispatch;
  const backlogFile = WebGAL.backlogManager.getBacklog()[index];
  if (!backlogFile) return;
  logger.debug('读取的backlog数据', backlogFile);

  void sceneTransitionController.checkout({
    sceneName: backlogFile.saveScene.sceneName,
    sceneUrl: backlogFile.saveScene.sceneUrl,
    sentenceId: backlogFile.saveScene.currentSentenceId,
    sceneStack: backlogFile.saveScene.sceneStack,
    currentLocals: backlogFile.saveScene.currentLocals,
    refetchScene,
    onAtomicApply: () => {
      for (let i = WebGAL.backlogManager.getBacklog().length - 1; i > index; i--) {
        WebGAL.backlogManager.getBacklog().pop();
      }
      WebGAL.backlogManager.isSaveBacklogNext = true;

      const newStageState: IStageState = normalizeSavedStageState(backlogFile.currentStageState);
      newStageState.isRead = true;

      stageStateManager.replaceCalculationStageState(newStageState);
      restorePerform();

      dispatch(setVisibility({ component: 'showBacklog', visibility: false }));
      dispatch(setVisibility({ component: 'showTextBox', visibility: true }));
      WebGAL.gameplay.pixiStage?.requestRender();
    },
  });
};
