/**
 * 已读历史记录
 */

import { webgalStore } from '@/store/store';
import { SceneManager } from './scene';
import { setReadHistory } from '@/store/userDataReducer';
import { setStorage } from '../controller/storage/storageController';
import { stageStateManager } from '@/Core/Modules/stage/stageStateManager';
import { getNormalizedScenePath } from '@/Core/util/gameAssetsAccess/sceneUrl';

let debugTextReadMode: boolean | null = null;

export function setDebugTextReadMode(isRead: boolean | null) {
  debugTextReadMode = isRead;
  if (isRead !== null) {
    stageStateManager.setStageAndCommit('isRead', isRead);
  }
}

export class ReadHistoryManager {
  private history: Map<string, Uint8Array> = new Map();

  private load: boolean = false;

  private readonly sceneManager: SceneManager;

  public constructor(sceneManager: SceneManager) {
    this.sceneManager = sceneManager;
  }

  private loadReadHistory() {
    const readHistory = webgalStore.getState().userData.readHistory;

    Object.entries(readHistory).forEach(([key, value]) => {
      try {
        const uint8 = Uint8Array.from(Buffer.from(value, 'base64'));
        this.history.set(key, uint8);
      } catch {
        // 浏览器环境下没有 Buffer 时的兜底逻辑
        const binary = atob(value);
        const uint8 = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          uint8[i] = binary.charCodeAt(i);
        }
        this.history.set(key, uint8);
      }
    });

    this.load = true;
  }

  private checkLoad() {
    if (!this.load) {
      this.loadReadHistory();
    }
  }

  private saveReadHistory(key: string) {
    const bitset = this.history.get(key)!;

    try {
      const base64 = Buffer.from(bitset).toString('base64');
      webgalStore.dispatch(
        setReadHistory({
          key,
          value: base64,
        }),
      );
    } catch {
      // 浏览器环境下没有 Buffer 时的兜底逻辑
      let binary = '';
      const len = bitset.length;
      for (let i = 0; i < len; i++) {
        binary += String.fromCharCode(bitset[i]);
      }
      const base64 = btoa(binary);
      webgalStore.dispatch(
        setReadHistory({
          key,
          value: base64,
        }),
      );
    }
    setStorage();
  }

  private addReadHistory(key: string) {
    const index = this.sceneManager.sceneData.currentSentenceId;

    if (!this.history.has(key)) {
      const length = this.sceneManager.sceneData.currentScene.sentenceList.length;
      this.history.set(key, new Uint8Array(Math.ceil(length / 8)));
    }
    let bitset = this.history.get(key)!;

    // 处理因剧本更新可能导致的 index 溢出问题
    const requiredIndex = index >> 3;
    if (requiredIndex >= bitset.length) {
      const length = this.sceneManager.sceneData.currentScene.sentenceList.length;
      const newBitset = new Uint8Array(Math.ceil(length / 8));
      newBitset.set(bitset);
      bitset = newBitset;
      this.history.set(key, bitset);
    }

    bitset[requiredIndex] |= 1 << (index & 7);

    this.saveReadHistory(key);
  }

  public checkIsRead() {
    this.checkLoad();

    const { sceneUrl, sceneName } = this.sceneManager.sceneData.currentScene;
    // 保留根目录场景的旧键，避免不同目录下的同名场景共享已读记录。
    const key = getNormalizedScenePath(sceneUrl) || sceneName;
    const index = this.sceneManager.sceneData.currentSentenceId;

    let isRead = false;
    if (this.history.has(key)) {
      const bitset = this.history.get(key)!;
      isRead = (bitset[index >> 3] & (1 << (index & 7))) !== 0;
    }
    stageStateManager.setStage('isRead', debugTextReadMode ?? isRead);
    if (!isRead) {
      this.addReadHistory(key);
    }
  }
}
