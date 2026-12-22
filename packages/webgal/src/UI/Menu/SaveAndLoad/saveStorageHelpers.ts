import localforage from 'localforage';
import { WebGAL } from '@/Core/WebGAL';
import { logger } from '@/Core/util/logger';
import { webgalStore } from '@/store/store';
import { saveActions, ISavesData } from '@/store/savesReducer';
import { ISaveData, IUserData } from '@/store/userDataInterface';
import { getFastSaveFromStorage } from '@/Core/controller/storage/savesController';

export interface ExportGameData {
  userData: IUserData;
  saves: ISavesData;
}

function getSavePrefix(): string {
  return `${WebGAL.gameKey}-saves`;
}

function parseSaveIndexFromKey(key: string, prefix: string): number | null {
  if (!key.startsWith(prefix)) return null;
  const suffix = key.slice(prefix.length);
  if (!/^\d+$/.test(suffix)) return null;
  const index = Number(suffix);
  return Number.isSafeInteger(index) ? index : null;
}

/**
 * 动态扫描本地存储中全部以 `${gameKey}-saves` 开头的数字存档序号，摆脱 0..200 限制
 */
export async function listSaveSlotIndicesFromStorage(): Promise<number[]> {
  const prefix = getSavePrefix();
  const keys = await localforage.keys();
  const indices: number[] = [];
  for (const key of keys) {
    const idx = parseSaveIndexFromKey(key, prefix);
    if (idx !== null) indices.push(idx);
  }
  indices.sort((a, b) => a - b);
  return indices;
}

export async function getMaxSaveSlotIndexFromStorage(): Promise<number> {
  const indices = await listSaveSlotIndicesFromStorage();
  return indices.length > 0 ? indices[indices.length - 1] : 0;
}

export async function loadAllSavesFromStorage(): Promise<void> {
  const prefix = getSavePrefix();
  const indices = await listSaveSlotIndicesFromStorage();
  await Promise.all([
    getFastSaveFromStorage(),
    ...indices.map(async (index) => {
      const save = await localforage.getItem<ISaveData>(`${prefix}${index}`);
      webgalStore.dispatch(saveActions.saveGame({ index, saveData: save as ISaveData }));
      logger.info(`存档${index}读取自本地存储`);
    }),
  ]);
}

export async function clearAllSavesFromStorage(): Promise<void> {
  const prefix = getSavePrefix();
  const indices = await listSaveSlotIndicesFromStorage();
  await Promise.all(
    [...indices.map((i) => `${prefix}${i}`), `${prefix}-fast`].map((key) => localforage.removeItem(key)),
  );
  webgalStore.dispatch(saveActions.resetSaves());
}

export async function persistImportedSavesToStorage({ userData, saves }: ExportGameData): Promise<void> {
  const gameKey = WebGAL.gameKey;
  const prefix = getSavePrefix();
  const updates = new Map<string, ISaveData | IUserData | null>();
  saves.saveData.forEach((save, index) => {
    if (save) updates.set(`${prefix}${index}`, save);
  });
  updates.set(`${prefix}-fast`, saves.quickSaveData);
  for (const index of await listSaveSlotIndicesFromStorage()) {
    const key = `${prefix}${index}`;
    if (!updates.has(key)) updates.set(key, null);
  }
  updates.set(gameKey, userData);

  // localForage 没有跨键事务。串行写入，失败时按相反顺序恢复已修改的键。
  const undo: Array<() => Promise<unknown>> = [];
  try {
    for (const [key, value] of updates) {
      const previous = await localforage.getItem(key);
      await writeOrRemove(key, value);
      undo.push(() => writeOrRemove(key, previous));
    }
  } catch (error) {
    for (const restore of undo.reverse()) {
      await restore().catch((err) => logger.error('恢复原存档失败', err));
    }
    throw error;
  }
}

function writeOrRemove(key: string, value: unknown) {
  return value == null ? localforage.removeItem(key) : localforage.setItem(key, value);
}
