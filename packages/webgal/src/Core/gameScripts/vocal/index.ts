import { ISentence } from '@/Core/controller/scene/sceneInterface';
import { logger } from '@/Core/util/logger';
import { getFigurePositionFromArgs, getNumberArgByKey, getStringArgByKey } from '@/Core/util/getSentenceArg';
import { audioContextWrapper, ensureAudioContextReady } from '@/Core/gameScripts/vocal/vocalAnimation';
import { WebGAL } from '@/Core/WebGAL';
import { stageStateManager } from '@/Core/Modules/stage/stageStateManager';
import { audioAndUiRegistry } from '@/Core/kernel/audioUiRegistry';
import type { VocalLipSyncSession } from '@/Core/kernel/extensionTypes';
import { buildLipSyncTarget } from '@/Core/gameScripts/say/createSimulatedVocal';

/**
 * 播放一段语音，并交由当前挂载的 vocalLipSyncDriver 驱动立绘口型。
 */
export const playVocal = (sentence: ISentence) => {
  logger.debug('play vocal');
  const performInitName = 'vocal-play';

  const url = getStringArgByKey(sentence, 'vocal') ?? '';
  let volume = getNumberArgByKey(sentence, 'volume') ?? 100;
  volume = Math.max(0, Math.min(volume, 100));

  const currentStageState = stageStateManager.getCalculationStageState();
  let pos = getFigurePositionFromArgs(sentence) || 'center';
  let key = getStringArgByKey(sentence, 'figureId') ?? '';
  const freeFigure = currentStageState.freeFigure;

  WebGAL.gameplay.performController.unmountPerform('vocal-play', true);

  stageStateManager.setStage('playVocal', url);
  stageStateManager.setStage('vocal', url);
  stageStateManager.setStage('vocalVolume', volume);

  let isOver = false;
  let startTimer: ReturnType<typeof setTimeout> | undefined;
  let activeSession: VocalLipSyncSession | null = null;

  const finishPerform = (error?: unknown) => {
    if (error) {
      logger.warn('Vocal play was blocked by browser autoplay policy or audio activation state.', error);
    }
    isOver = true;
    WebGAL.gameplay.performController.unmountPerform(performInitName);
  };

  return {
    performName: performInitName,
    duration: 1000 * 60 * 60,
    isHoldOn: false,
    skipNextCollect: true,
    startFunction: () => {
      startTimer = setTimeout(async () => {
        if (isOver) return;
        let VocalControl = document.getElementById('currentVocal') as HTMLAudioElement | null;
        if (VocalControl === null) {
          finishPerform();
          return;
        }
        key = key ? key : `fig-${pos}`;
        const foundFigure = freeFigure.find((figure) => figure.key === key);
        if (foundFigure) {
          pos = foundFigure.basePosition;
        }

        const target = buildLipSyncTarget(pos, key);
        const session = audioAndUiRegistry.vocalLipSyncDriver(target);
        if (session) {
          const isAudioContextReady = await ensureAudioContextReady();
          if (isOver) return;
          VocalControl = document.getElementById('currentVocal') as HTMLAudioElement | null;
          if (VocalControl === null) {
            finishPerform();
            return;
          }
          if (isAudioContextReady && audioContextWrapper.audioContext) {
            activeSession = session;
            activeSession.start(VocalControl, audioContextWrapper.audioContext, target);
          } else {
            logger.warn('AudioContext is not ready, skip lip-sync analyzer for this vocal.');
          }
        }

        VocalControl.currentTime = 0;
        VocalControl.play().catch(finishPerform);
        VocalControl.onended = () => {
          finishPerform();
        };
      }, 1);
    },
    stopFunction: () => {
      isOver = true;
      if (startTimer) {
        clearTimeout(startTimer);
        startTimer = undefined;
      }
      if (activeSession) {
        activeSession.stop();
        activeSession = null;
      }
      const VocalControl = document.getElementById('currentVocal') as HTMLMediaElement | null;
      if (VocalControl) {
        VocalControl.pause();
        VocalControl.onended = null;
      }
    },
    blockingNext: () => false,
    blockingAuto: () => !isOver,
  };
};
