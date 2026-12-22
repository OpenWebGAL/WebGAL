import type { ISaveData } from '@/store/userDataInterface';
import type { ExportGameData } from './saveStorageHelpers';

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isStage(stage: unknown) {
  if (!isRecord(stage)) return false;
  const segments = stage.currentDialogSegments;
  return (
    typeof stage.showName === 'string' &&
    typeof stage.showText === 'string' &&
    (segments === undefined || (Array.isArray(segments) && segments.every((s) => typeof s === 'string'))) &&
    Array.isArray(stage.PerformList) &&
    stage.PerformList.every((item) => Array.isArray(item?.script?.args))
  );
}

function isScene(scene: unknown) {
  return (
    isRecord(scene) &&
    typeof scene.sceneUrl === 'string' &&
    typeof scene.sceneName === 'string' &&
    Number.isInteger(scene.currentSentenceId) &&
    Array.isArray(scene.sceneStack)
  );
}

function isSave(value: unknown): value is ISaveData {
  return (
    isRecord(value) &&
    typeof value.previewImage === 'string' &&
    typeof value.saveTime === 'string' &&
    isStage(value.nowStageState) &&
    isScene(value.sceneData) &&
    Array.isArray(value.backlog) &&
    value.backlog.every((entry) => isStage(entry?.currentStageState) && isScene(entry?.saveScene))
  );
}

export function parseSaveExport(raw: string): ExportGameData {
  const data = JSON.parse(raw) as ExportGameData;
  const { userData, saves } = data ?? {};
  // 稀疏存档数组导出成 JSON 后，空槽位是 null。缺失或损坏的数组不能当成空存档。
  if (
    !isRecord(userData?.optionData) ||
    !isRecord(userData?.globalGameVar) ||
    !Array.isArray(saves?.saveData) ||
    !saves.saveData.every((slot) => slot === null || isSave(slot)) ||
    (saves.quickSaveData != null && !isSave(saves.quickSaveData))
  ) {
    throw new Error('Invalid save data structure');
  }
  saves.quickSaveData ??= null;
  return data;
}
