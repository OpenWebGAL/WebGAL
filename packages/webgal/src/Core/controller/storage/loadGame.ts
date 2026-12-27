import { ISaveData } from '@/store/userDataInterface';
import { logger } from '../../util/logger';
import { webgalStore } from '@/store/store';
import { setVisibility } from '@/store/GUIReducer';
import { restorePerform } from './jumpFromBacklog';
import { WebGAL } from '@/Core/WebGAL';
import { stageStateManager } from '@/Core/Modules/stage/stageStateManager';
import {
  normalizeSavedBacklog,
  normalizeSavedStageState,
  sceneTransitionController,
} from '@/Core/controller/scene/sceneTransaction';

export const loadGame = (index: number) => {
  const userDataState = webgalStore.getState().saveData;
  const loadFile: ISaveData = userDataState.saveData[index];
  logger.debug('读取的存档数据', loadFile);
  loadGameFromStageData(loadFile);
};

export function loadGameFromStageData(stageData: ISaveData) {
  if (!stageData) {
    logger.info('暂无存档');
    return;
  }
  const loadFile = stageData;
  const dispatch = webgalStore.dispatch;

  void sceneTransitionController.checkout({
    sceneName: loadFile.sceneData.sceneName,
    sceneUrl: loadFile.sceneData.sceneUrl,
    sentenceId: loadFile.sceneData.currentSentenceId,
    sceneStack: loadFile.sceneData.sceneStack,
    currentLocals: loadFile.sceneData.currentLocals,
    refetchScene: true,
    onAtomicApply: () => {
      const normalizedBacklog = normalizeSavedBacklog(loadFile.backlog ?? []);
      const backlogList = WebGAL.backlogManager.getBacklog();
      backlogList.splice(0, backlogList.length, ...normalizedBacklog);

      const newStageState = normalizeSavedStageState(loadFile.nowStageState);
      newStageState.isRead = true;
      stageStateManager.replaceCalculationStageState(newStageState);

      restorePerform(true);

      dispatch(setVisibility({ component: 'isBooting', visibility: false }));
      dispatch(setVisibility({ component: 'showTitle', visibility: false }));
      dispatch(setVisibility({ component: 'showMenuPanel', visibility: false }));
    },
  });
}
