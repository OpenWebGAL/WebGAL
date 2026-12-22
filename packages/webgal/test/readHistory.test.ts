import { expect, it, vi } from 'vitest';
import { ReadHistoryManager } from '../src/Core/Modules/readHistory';

const { history, setStage } = vi.hoisted(() => ({
  history: { 'start.txt': 'AQ==', 'shared.txt': 'AQ==' },
  setStage: vi.fn(),
}));
vi.mock('@/store/store', () => ({
  webgalStore: {
    getState: () => ({ userData: { readHistory: history } }),
    dispatch: ({ key, value }: { key: string; value: string }) => Object.assign(history, { [key]: value }),
  },
}));
vi.mock('@/store/userDataReducer', () => ({ setReadHistory: (entry: unknown) => entry }));
vi.mock('@/Core/controller/storage/storageController', () => ({ setStorage: vi.fn() }));
vi.mock('@/Core/Modules/stage/stageStateManager', () => ({ stageStateManager: { setStage } }));

it('isolates routes across reloads and preserves root scene history', () => {
  const currentScene = { sceneName: 'start.txt', sceneUrl: './game/scene/start.txt', sentenceList: [1] };
  const manager = { sceneData: { currentScene, currentSentenceId: 0 } };
  const read = () => new ReadHistoryManager(manager as ConstructorParameters<typeof ReadHistoryManager>[0]).checkIsRead();
  read();
  expect(setStage).toHaveBeenLastCalledWith('isRead', true);
  currentScene.sceneName = 'shared.txt';
  for (const route of ['A', 'B']) {
    currentScene.sceneUrl = './game/scene/' + route + '/shared.txt';
    read();
    expect(setStage).toHaveBeenLastCalledWith('isRead', false);
    read();
    expect(setStage).toHaveBeenLastCalledWith('isRead', true);
  }
  for (const variant of ['./game/scene/./A//shared.txt', 'game/scene/A\\shared.txt', './game/scene/A/sub/../shared.txt']) {
    currentScene.sceneUrl = variant;
    read();
    expect(setStage).toHaveBeenLastCalledWith('isRead', true);
  }
});
