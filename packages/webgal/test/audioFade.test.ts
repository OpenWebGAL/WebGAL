import { afterEach, expect, it, vi } from 'vitest';
import { AudioContainer } from '../src/Stage/AudioContainer/AudioContainer';

const { options, bgm, commit } = vi.hoisted(() => ({
  options: { volumeMain: 100, bgmVolume: 100, vocalVolume: 100 },
  bgm: { src: 'tone.wav', enter: -1000, volume: 100 },
  commit: vi.fn(),
}));
vi.mock('react', () => ({ useEffect: (effect: () => void) => effect(), useState: () => [0, vi.fn()] }));
vi.mock('react-redux', () => ({
  useSelector: (select: Function) => select({ GUI: { showTitle: false }, userData: { optionData: options } }),
}));
vi.mock('@/hooks/useStageState', () => ({
  useStageState: () => ({ bgm, uiSe: '', vocalVolume: 100 }),
}));
vi.mock('@/Core/util/logger', () => ({ logger: { debug: vi.fn() } }));
vi.mock('@/Core/Modules/stage/stageStateManager', () => ({ stageStateManager: { setStageAndCommit: commit } }));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  commit.mockClear();
});

it.each([
  [0, 100, -1000],
  [100, 0, -1000],
  [100, 100, -1000],
  [0, 100, 1000],
  [100, 100, 1000],
])('handles main %i, music %i, fade %i', (main, music, enter) => {
  vi.useFakeTimers();
  const audio = { volume: 0 };
  vi.stubGlobal('document', { getElementById: (id: string) => id === 'currentBgm' ? audio : null });
  options.volumeMain = main;
  options.bgmVolume = music;
  bgm.enter = enter;
  AudioContainer();
  vi.advanceTimersByTime(1500);
  if (enter < 0) {
    expect(commit).toHaveBeenCalledWith('bgm', { src: '', enter: 0, volume: 100 });
    expect(audio.volume).toBe(0);
  } else {
    expect(commit).not.toHaveBeenCalled();
    expect(audio.volume).toBe(main * music / 10000);
  }
});
