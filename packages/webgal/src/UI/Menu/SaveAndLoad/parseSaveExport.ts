import type { ISaveData } from '@/store/userDataInterface';
import type { ExportGameData } from './saveStorageHelpers';

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isSave(value: unknown): value is ISaveData {
  if (!isRecord(value)) return false;
  const { nowStageState, sceneData, backlog } = value;
  return (
    isRecord(nowStageState) &&
    typeof nowStageState.showName === 'string' &&
    typeof nowStageState.showText === 'string' &&
    Array.isArray(nowStageState.PerformList) &&
    isRecord(sceneData) &&
    typeof sceneData.sceneUrl === 'string' &&
    typeof sceneData.sceneName === 'string' &&
    Number.isInteger(sceneData.currentSentenceId) &&
    Array.isArray(sceneData.sceneStack) &&
    Array.isArray(backlog) &&
    backlog.every((entry) => isRecord(entry?.currentStageState) && isRecord(entry?.saveScene))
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
