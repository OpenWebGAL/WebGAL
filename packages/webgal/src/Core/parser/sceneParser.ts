import { assetSetter, fileType } from '@/Core/util/gameAssetsAccess/assetSetter';
import { normalizeSceneUrl } from '@/Core/util/gameAssetsAccess/sceneUrl';
import { assetsPrefetcher } from '@/Core/util/prefetcher/assetsPrefetcher';
import SceneParser from 'webgal-parser';
import { commandType, IScene, ISentence } from '../controller/scene/sceneInterface';
import { logger } from '../util/logger';
import { bgm } from '@/Core/gameScripts/bgm';
import { callSceneScript } from '@/Core/gameScripts/callSceneScript';
import { changeBg } from '@/Core/gameScripts/changeBg';
import { changeFigure } from '@/Core/gameScripts/changeFigure';
import { changeFigureDiff } from '@/Core/gameScripts/changeFigureDiff';
import { character } from '@/Core/gameScripts/character';
import { changeSceneScript } from '@/Core/gameScripts/changeSceneScript';
import { choose } from '@/Core/gameScripts/choose';
import { comment } from '@/Core/gameScripts/comment';
import { filmMode } from '@/Core/gameScripts/filmMode';
import { getUserInput } from '@/Core/gameScripts/getUserInput';
import { intro } from '@/Core/gameScripts/intro';
import { label } from '@/Core/gameScripts/label';
import { miniAvatar } from '@/Core/gameScripts/miniAvatar';
import { pixi } from '@/Core/gameScripts/pixi';
import { playEffect } from '@/Core/gameScripts/playEffect';
import { playVideo } from '@/Core/gameScripts/playVideo';
import { setAnimation } from '@/Core/gameScripts/setAnimation';
import { setComplexAnimation } from '@/Core/gameScripts/setComplexAnimation';
import { setFilter } from '@/Core/gameScripts/setFilter';
import { setTempAnimation, parseTempAnimation } from '@/Core/gameScripts/setTempAnimation';
import { setTextbox } from '@/Core/gameScripts/setTextbox';
import { setTransform } from '@/Core/gameScripts/setTransform';
import { setTransition } from '@/Core/gameScripts/setTransition';
import { unlockBgm } from '@/Core/gameScripts/unlockBgm';
import { unlockCg } from '@/Core/gameScripts/unlockCg';
import { callSteam } from '@/Core/gameScripts/callSteam';
import { returnScript } from '@/Core/gameScripts/returnScript';
import { end } from '../gameScripts/end';
import { enterTitle } from '../gameScripts/enterTitle';
import { jumpLabel } from '../gameScripts/jumpLabel';
import { pixiInit } from '../gameScripts/pixi/pixiInit';
import { say } from '../gameScripts/say';
import { createSayPerform } from '../gameScripts/say/createSayPerform';
import { setVar } from '../gameScripts/setVar';
import { showVars } from '../gameScripts/showVars';
import { defineScripts, IConfigInterface, ScriptConfig, ScriptFunction, scriptRegistry } from './utils';
import { applyStyle } from '@/Core/gameScripts/applyStyle';
import { wait } from '@/Core/gameScripts/wait';
import { isRelativeAnimation } from '@/Core/Modules/animationFunctions';
import { stageStateManager } from '@/Core/Modules/stage/stageStateManager';
import { getBooleanArgByKey, getSentenceArgByKey } from '@/Core/util/getSentenceArg';
import { characterResource, ResourceRequest, stageResource } from '@/Core/controller/stage/pixi/assets/resourceTypes';
import { parseCharacterTarget } from '@/Core/character/characterTemplate';
import { WEBGAL_NONE } from '@/Core/constants';
import { kernelCommandRegistry } from '@/Core/kernel/commandRegistry';

const FIGURE_TEXTURE_ARGS = ['mouthOpen', 'mouthClose', 'mouthHalfOpen', 'eyesOpen', 'eyesClose'];

function prefetchFigureSentence(sentence: ISentence): ResourceRequest[] {
  const requests: ResourceRequest[] = [];
  if (sentence.content && sentence.content !== 'none' && !sentence.content.includes('{')) {
    requests.push(stageResource(sentence.content));
  }
  for (const arg of sentence.args) {
    if (
      FIGURE_TEXTURE_ARGS.includes(arg.key) &&
      typeof arg.value === 'string' &&
      arg.value &&
      !arg.value.includes('{')
    ) {
      requests.push({ url: assetSetter(arg.value, fileType.figure), kind: 'texture' });
    }
  }
  return requests;
}

function prefetchBgSentence(sentence: ISentence): ResourceRequest[] {
  if (sentence.content && sentence.content !== 'none' && !sentence.content.includes('{')) {
    return [stageResource(sentence.content)];
  }
  return [];
}

function prefetchCharacterSentence(sentence: ISentence): ResourceRequest[] {
  const content = sentence.content;
  const rawComponents = getSentenceArgByKey(sentence, 'components');
  if (
    !content ||
    content === WEBGAL_NONE ||
    content.includes('{') ||
    getBooleanArgByKey(sentence, 'clear') ||
    (typeof rawComponents === 'string' && rawComponents.includes('{'))
  ) {
    return [];
  }
  const target = parseCharacterTarget(content, rawComponents);
  return target ? [characterResource(target.name, target)] : [];
}

export const SCRIPT_TAG_MAP = defineScripts({
  say: ScriptConfig(commandType.say, say, {
    savesBacklog: true,
    restorePerform: ({ sentence }) => {
      if (stageStateManager.getCalculationStageState().isDialogNotend === undefined) {
        stageStateManager.setStage('isDialogNotend', getBooleanArgByKey(sentence, 'notend') ?? false);
      }
      return createSayPerform(sentence);
    },
  }),
  changeBg: ScriptConfig(commandType.changeBg, changeBg, { prefetchPixi: prefetchBgSentence }),
  changeFigure: ScriptConfig(commandType.changeFigure, changeFigure, { prefetchPixi: prefetchFigureSentence }),
  changeFigureDiff: ScriptConfig(commandType.changeFigureDiff, changeFigureDiff, {
    prefetchPixi: prefetchFigureSentence,
  }),
  character: ScriptConfig(commandType.character, character, { prefetchPixi: prefetchCharacterSentence }),
  bgm: ScriptConfig(commandType.bgm, bgm, { next: true }),
  playVideo: ScriptConfig(commandType.video, playVideo),
  pixiPerform: ScriptConfig(commandType.pixi, pixi, { next: true }),
  pixiInit: ScriptConfig(commandType.pixiInit, pixiInit, { next: true }),
  intro: ScriptConfig(commandType.intro, intro),
  miniAvatar: ScriptConfig(commandType.miniAvatar, miniAvatar, { next: true }),
  changeScene: ScriptConfig(commandType.changeScene, changeSceneScript),
  choose: ScriptConfig(commandType.choose, choose),
  end: ScriptConfig(commandType.end, end),
  enterTitle: ScriptConfig(commandType.enterTitle, enterTitle, {
    args: [
      { key: 'bg', type: 'asset', assetKind: 'background' },
      { key: 'bgm', type: 'asset', assetKind: 'bgm' },
    ],
    parserHooks: {
      parseContent: (raw, ctx) => (ctx.hasColon ? raw : ''),
    },
  }),
  setComplexAnimation: ScriptConfig(commandType.setComplexAnimation, setComplexAnimation),
  setFilter: ScriptConfig(commandType.setFilter, setFilter),
  label: ScriptConfig(commandType.label, label, { next: true }),
  jumpLabel: ScriptConfig(commandType.jumpLabel, jumpLabel),
  setVar: ScriptConfig(commandType.setVar, setVar, { next: true }),
  callScene: ScriptConfig(commandType.callScene, callSceneScript),
  showVars: ScriptConfig(commandType.showVars, showVars),
  unlockCg: ScriptConfig(commandType.unlockCg, unlockCg, { next: true }),
  unlockBgm: ScriptConfig(commandType.unlockBgm, unlockBgm, { next: true }),
  filmMode: ScriptConfig(commandType.filmMode, filmMode, { next: true }),
  setTextbox: ScriptConfig(commandType.setTextbox, setTextbox),
  setAnimation: ScriptConfig(commandType.setAnimation, setAnimation, {
    restorePerform: ({ sentence }) =>
      isRelativeAnimation(sentence.content)
        ? {
            performName: WEBGAL_NONE,
            duration: 0,
            isHoldOn: false,
            stopFunction: () => {},
            blockingNext: () => false,
            blockingAuto: () => true,
          }
        : setAnimation(sentence),
  }),
  playEffect: ScriptConfig(commandType.playEffect, playEffect, { next: true }),
  setTempAnimation: ScriptConfig(commandType.setTempAnimation, setTempAnimation, {
    restorePerform: ({ sentence }) =>
      parseTempAnimation(sentence).relative
        ? {
            performName: WEBGAL_NONE,
            duration: 0,
            isHoldOn: false,
            stopFunction: () => {},
            blockingNext: () => false,
            blockingAuto: () => true,
          }
        : setTempAnimation(sentence),
  }),
  __comment: ScriptConfig(commandType.comment, comment, { next: true }),
  setTransform: ScriptConfig(commandType.setTransform, setTransform),
  setTransition: ScriptConfig(commandType.setTransition, setTransition, { next: true }),
  getUserInput: ScriptConfig(commandType.getUserInput, getUserInput),
  applyStyle: ScriptConfig(commandType.applyStyle, applyStyle, { next: true }),
  wait: ScriptConfig(commandType.wait, wait),
  callSteam: ScriptConfig(commandType.callSteam, callSteam, { next: true }),
  return: ScriptConfig(commandType.return, returnScript),
});

export const SCRIPT_CONFIG: IConfigInterface[] = Object.values(SCRIPT_TAG_MAP);

export const ADD_NEXT_ARG_LIST = SCRIPT_CONFIG.filter((config) => config.next).map((config) => config.scriptType);

export const WebgalParser = new SceneParser(assetsPrefetcher, assetSetter, ADD_NEXT_ARG_LIST, SCRIPT_CONFIG);
kernelCommandRegistry.bindParser(WebgalParser);

export const sceneParser = (rawScene: string, sceneName: string, sceneUrl: string): IScene => {
  const normalizedSceneUrl = normalizeSceneUrl(sceneUrl);
  const parsedScene = WebgalParser.parse(rawScene, sceneName, normalizedSceneUrl);
  logger.info(`解析场景：${sceneName}，数据为：`, parsedScene);
  return parsedScene;
};

export { scriptRegistry, type ScriptFunction };
