import {
  audioContextWrapper,
  getAudioLevel,
  performBlinkAnimation,
  performMouthAnimation,
  resetMaxAudioLevel,
  updateThresholds,
} from '@/Core/gameScripts/vocal/vocalAnimation';
import type { LipSyncTarget, SimulatedVocalDriver, TextTokenizer, VocalLipSyncDriver } from './extensionTypes';

const CJK_REGEX = /[\u4e00-\u9fa5]|[\u0800-\u4e00]|[\uac00-\ud7ff]/;
const PUNCTUATION_REGEX = /[!-\/:-@\[-`{-~\u2000-\u206F\u3000-\u303F\uff00-\uffef]/;

function isCjk(ch: string): boolean {
  return CJK_REGEX.test(ch);
}

export const graphemeTokenizer: TextTokenizer = (sentence, { replaceSpaceWithNbsp }) => {
  if (!sentence) return [''];
  const segs: string[] =
    typeof Intl !== 'undefined' && 'Segmenter' in Intl
      ? Array.from(
          new (Intl as any).Segmenter(undefined, { granularity: 'grapheme' }).segment(sentence),
          (s: any) => s.segment,
        )
      : Array.from(sentence);
  return segs.map((ch) => (replaceSpaceWithNbsp && ch === ' ' ? '\u00a0' : ch));
};

export const defaultWordCjkTokenizer: TextTokenizer = (sentence, { replaceSpaceWithNbsp }) => {
  if (!sentence) return [''];
  const words: string[] = [];
  let word = '';
  let cjkFlag = isCjk(sentence[0]);

  for (const ch of sentence) {
    if (ch === ' ' || ch === '\u00a0') {
      if (word) {
        words.push(word);
        word = '';
      }
      words.push(replaceSpaceWithNbsp ? '\u00a0' : ch);
      cjkFlag = false;
      continue;
    }
    if (isCjk(ch) && !PUNCTUATION_REGEX.test(ch)) {
      if (!cjkFlag && word) {
        words.push(word);
        word = '';
      }
      words.push(ch);
      cjkFlag = true;
      continue;
    }
    if (PUNCTUATION_REGEX.test(ch)) {
      if (word) {
        words.push(word + ch);
        word = '';
      } else if (words.length > 0) {
        words[words.length - 1] += ch;
      } else {
        words.push(ch);
      }
      continue;
    }
    if (cjkFlag && word) {
      words.push(word);
      word = '';
    }
    word += ch;
    cjkFlag = false;
  }

  if (word) words.push(word);
  return words;
};

export const defaultVocalLipSyncDriver: VocalLipSyncDriver = (target: LipSyncTarget) => {
  const animationItem = target.associatedAnimation;
  if (!animationItem) {
    return null;
  }
  let stopped = false;
  let blinkEndTimer: ReturnType<typeof setTimeout> | undefined;

  return {
    start(audioElement, audioContext) {
      stopped = false;
      resetMaxAudioLevel();
      if (!audioContextWrapper.analyser) {
        audioContextWrapper.analyser = audioContext.createAnalyser();
        audioContextWrapper.analyser.fftSize = 256;
      }
      const bufferLength = audioContextWrapper.analyser.frequencyBinCount;
      audioContextWrapper.dataArray = new Uint8Array(bufferLength);

      if (!audioContextWrapper.source || audioContextWrapper.source.mediaElement !== audioElement) {
        if (audioContextWrapper.source) {
          audioContextWrapper.source.disconnect();
        }
        audioContextWrapper.source = audioContext.createMediaElementSource(audioElement);
        audioContextWrapper.source.connect(audioContextWrapper.analyser);
      }
      audioContextWrapper.analyser.connect(audioContext.destination);

      clearInterval(audioContextWrapper.audioLevelInterval);
      audioContextWrapper.audioLevelInterval = setInterval(() => {
        if (stopped) {
          clearInterval(audioContextWrapper.audioLevelInterval);
          audioContextWrapper.audioLevelInterval = undefined;
          return;
        }
        const audioLevel = getAudioLevel(audioContextWrapper.analyser!, audioContextWrapper.dataArray!, bufferLength);
        const { OPEN_THRESHOLD, HALF_OPEN_THRESHOLD } = updateThresholds(audioLevel);
        performMouthAnimation({
          audioLevel,
          OPEN_THRESHOLD,
          HALF_OPEN_THRESHOLD,
          currentMouthValue: 0,
          lerpSpeed: 1,
          key: target.key,
          animationItem,
          pos: target.position,
        });
      }, 50);

      performBlinkAnimation({
        key: target.key,
        animationItem,
        pos: target.position,
        animationEndTime: Date.now() + 10000,
      });
      blinkEndTimer = setTimeout(() => {
        clearTimeout(audioContextWrapper.blinkTimerID);
        audioContextWrapper.blinkTimerID = undefined;
      }, 10000);
    },
    stop() {
      stopped = true;
      if (blinkEndTimer) {
        clearTimeout(blinkEndTimer);
        blinkEndTimer = undefined;
      }
      clearInterval(audioContextWrapper.audioLevelInterval);
      audioContextWrapper.audioLevelInterval = undefined;
      clearTimeout(audioContextWrapper.blinkTimerID);
      audioContextWrapper.blinkTimerID = undefined;
      performMouthAnimation({
        audioLevel: 0,
        OPEN_THRESHOLD: 1,
        HALF_OPEN_THRESHOLD: 1,
        currentMouthValue: 0,
        lerpSpeed: 1,
        key: target.key,
        animationItem,
        pos: target.position,
      });
      target.setMouthOpenY(null);
    },
  };
};

export const defaultSimulatedVocalDriver: SimulatedVocalDriver = (target: LipSyncTarget) => {
  let timeout: ReturnType<typeof setTimeout> | null = null;
  let audioLevel = 80;

  const update = (end = false) => {
    let nextAudioLevel = audioLevel + (Math.random() * 60 - 30);
    if (Math.abs(nextAudioLevel - audioLevel) < 5) {
      nextAudioLevel = audioLevel + Math.sign(nextAudioLevel - audioLevel) * 5;
    }
    audioLevel = end ? 0 : Math.max(15, Math.min(nextAudioLevel, 100));
    performMouthAnimation({
      audioLevel,
      OPEN_THRESHOLD: 50,
      HALF_OPEN_THRESHOLD: 25,
      currentMouthValue: 0,
      lerpSpeed: 1,
      key: target.key,
      animationItem: target.associatedAnimation,
      pos: target.position,
    });
    if (!end) {
      timeout = setTimeout(update, 50);
    }
  };

  return {
    start() {
      update();
    },
    stop() {
      if (timeout !== null) {
        clearTimeout(timeout);
        timeout = null;
      }
      update(true);
      target.setMouthOpenY(null);
    },
  };
};
