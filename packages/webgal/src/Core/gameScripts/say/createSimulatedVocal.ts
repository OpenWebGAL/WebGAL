import { stageStateManager } from '@/Core/Modules/stage/stageStateManager';
import { WebGAL } from '@/Core/WebGAL';
import { audioAndUiRegistry } from '@/Core/kernel/audioUiRegistry';
import type { LipSyncTarget } from '@/Core/kernel/extensionTypes';

export function buildLipSyncTarget(pos: string, rawKey: string): LipSyncTarget {
  const key = rawKey || `fig-${pos}`;
  const state = stageStateManager.getCalculationStageState();
  const associatedAnimation = state.figureAssociatedAnimation.find((item) => item.targetId === key);
  return {
    key,
    position: pos,
    associatedAnimation,
    setMouthOpenY: (openY) => {
      WebGAL.gameplay.pixiStage?.setManagedMouthOpenY(key, openY);
    },
    setMouthTextureState: (mouthState) => {
      if (associatedAnimation) {
        WebGAL.gameplay.pixiStage?.performMouthSyncAnimation(key, associatedAnimation, mouthState, pos);
      }
    },
  };
}

/** 模拟嘴型只负责启动和停止，不决定对话时长；默认执行内置驱动，插件可直接替换 ctx.audio.simulatedVocalDriver。 */
export function createSimulatedVocal(pos: string, key: string) {
  const target = buildLipSyncTarget(pos, key);
  const session = audioAndUiRegistry.simulatedVocalDriver(target);
  let stopped = false;
  return {
    start: () => {
      stopped = false;
      session.start(target);
    },
    stop: () => {
      if (stopped) return;
      stopped = true;
      session.stop();
    },
  };
}
