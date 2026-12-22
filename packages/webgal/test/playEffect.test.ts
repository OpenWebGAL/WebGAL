import { afterEach, expect, it, onTestFinished, vi } from 'vitest';
import type { ISentence } from '../src/Core/controller/scene/sceneInterface';
import { playEffect } from '../src/Core/gameScripts/playEffect';
import { webgalStore } from '../src/store/store';
import { setOptionData } from '../src/store/userDataReducer';

vi.mock('@/Core/WebGAL', () => ({ WebGAL: { gameplay: { performController: { unmountPerform: vi.fn() } } } }));
vi.mock('@/Core/util/logger', () => ({ logger: { debug: vi.fn(), error: vi.fn() } }));

function setVolume(key: 'volumeMain' | 'seVolume', value: number) {
  webgalStore.dispatch(setOptionData({ key, value }));
}

function startEffect(id: string, volume: number, play = vi.fn(async () => {})) {
  const audio = Object.assign(new EventTarget(), {
    volume: 1,
    play,
    pause: vi.fn(),
    remove: vi.fn(),
  });
  vi.stubGlobal('document', { createElement: () => audio });
  const args: ISentence['args'] = [{ key: 'volume', value: volume }];
  if (id) args.push({ key: 'id', value: id });
  const effect = playEffect({ content: 'tone.wav', args } as ISentence);
  effect.startFunction?.();
  onTestFinished(effect.stopFunction);
  return { audio, effect };
}

afterEach(() => {
  vi.unstubAllGlobals();
  setVolume('volumeMain', 100);
  setVolume('seVolume', 100);
});

it.each(['', 'longSE'])('播放中的音效响应主音量和音效音量变化（id=%s）', (id) => {
  const { audio } = startEffect(id, 50);
  expect(audio.volume).toBe(0.5);
  setVolume('volumeMain', 0);
  expect(audio.volume).toBe(0);
  setVolume('volumeMain', 80);
  expect(audio.volume).toBeCloseTo(0.4);
  setVolume('seVolume', 0);
  expect(audio.volume).toBe(0);
  setVolume('seVolume', 50);
  expect(audio.volume).toBeCloseTo(0.2);
  expect(audio.play).toHaveBeenCalledTimes(1);
});

it('静音启动的音效恢复各自的脚本音量，停止后不再响应', () => {
  setVolume('seVolume', 0);
  const rain = startEffect('rain', 40);
  const wind = startEffect('wind', 80);
  expect(rain.audio.volume).toBe(0);
  setVolume('seVolume', 50);
  expect(rain.audio.volume).toBeCloseTo(0.2);
  expect(wind.audio.volume).toBeCloseTo(0.4);
  rain.effect.stopFunction();
  setVolume('volumeMain', 0);
  expect(rain.audio.volume).toBeCloseTo(0.2);
  expect(wind.audio.volume).toBe(0);
});

it('循环音效加载失败后不再响应音量变化', () => {
  const { audio } = startEffect('rain', 50);
  audio.dispatchEvent(new Event('error'));
  setVolume('volumeMain', 0);
  expect(audio.volume).toBe(0.5);
});

it('浏览器拒绝播放后不再响应音量变化', async () => {
  const play = vi.fn(async () => {}).mockRejectedValue(new Error('播放被拒绝'));
  const { audio } = startEffect('rain', 50, play);
  await Promise.resolve();
  setVolume('volumeMain', 0);
  expect(audio.volume).toBe(0.5);
});
