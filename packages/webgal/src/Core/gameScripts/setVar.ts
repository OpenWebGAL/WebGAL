import { ISentence } from '@/Core/controller/scene/sceneInterface';
import { createNonePerform, IPerform } from '@/Core/Modules/perform/performInterface';
import { webgalStore } from '@/store/store';
import { logger } from '@/Core/util/logger';
import { setScriptManagedGlobalVar } from '@/store/userDataReducer';
import { ISetGameVar } from '@/Core/Modules/stage/stageInterface';
import { dumpToStorageFast } from '@/Core/controller/storage/storageController';
import { getBooleanArgByKey } from '../util/getSentenceArg';
import { stageStateManager } from '@/Core/Modules/stage/stageStateManager';
import { WebGAL } from '@/Core/WebGAL';
import { evaluateValueExpression, lookupVariableInChain } from '@/Core/kernel/expressionEvaluator';

export type VarScope = 'local' | 'stage' | 'global';

interface ISetGameVarFromExpressionPayload {
  key: string;
  value: string;
  scope?: VarScope;
  persistGlobal?: boolean;
}

export const setGameVar = (payload: ISetGameVar, scope: VarScope = 'stage') => {
  if (scope === 'global') {
    webgalStore.dispatch(setScriptManagedGlobalVar(payload));
  } else if (scope === 'local') {
    WebGAL.sceneManager.sceneData.currentLocals[payload.key] = payload.value;
  } else {
    stageStateManager.setStageVar(payload);
  }
};

const resolveVarScope = (sentence: ISentence): VarScope => {
  const isGlobal = getBooleanArgByKey(sentence, 'global') ?? false;
  const isLocal = getBooleanArgByKey(sentence, 'local') ?? false;
  if (isGlobal) {
    if (isLocal) {
      logger.warn('setVar 同时使用了 -global 和 -local，按 -global 处理', sentence.content);
    }
    return 'global';
  }
  return isLocal ? 'local' : 'stage';
};

export const setGameVarFromExpression = ({
  key,
  value,
  scope = 'stage',
  persistGlobal = true,
}: ISetGameVarFromExpressionPayload) => {
  const normalizedKey = key.trim();
  if (!normalizedKey) {
    return;
  }
  setGameVar({ key: normalizedKey, value: resolveSetVarValue(value) }, scope);
  if (scope === 'global') {
    logger.debug('设置全局变量：', {
      key: normalizedKey,
      value: webgalStore.getState().userData.globalGameVar[normalizedKey],
    });
    if (persistGlobal) {
      dumpToStorageFast();
    }
  } else if (scope === 'local') {
    logger.debug('设置局部变量：', {
      key: normalizedKey,
      value: WebGAL.sceneManager.sceneData.currentLocals[normalizedKey],
    });
  } else {
    logger.debug('设置变量：', {
      key: normalizedKey,
      value: stageStateManager.getCalculationStageState().GameVar[normalizedKey],
    });
  }
};

export const setVar = (sentence: ISentence): IPerform => {
  const scope = resolveVarScope(sentence);
  // 仅按首个等号拆分左值与右值表达式，保留右值中的 == / != / >= / <= 比较运算符
  const eqIndex = sentence.content.indexOf('=');
  if (eqIndex > 0) {
    const key = sentence.content.slice(0, eqIndex).trim();
    const valExp = sentence.content.slice(eqIndex + 1).trim();
    setGameVarFromExpression({ key, value: valExp, scope });
  }
  return createNonePerform();
};

export function resolveSetVarValue(valExp: string): string | boolean | number {
  return evaluateValueExpression(valExp);
}

export function getValueFromState(key: string): any {
  return lookupVariableInChain(key);
}

export function getValueFromStateElseKey(key: string, useKeyNameAsReturn = false, quoteString = false) {
  const valueFromState = getValueFromState(key);
  if (valueFromState === null || valueFromState === undefined) {
    logger.warn('valueFromState result null, key = ' + key);
    if (useKeyNameAsReturn) {
      return key;
    }
    return `{${key}}`;
  }
  if (quoteString && typeof valueFromState === 'string') {
    return `"${valueFromState.replaceAll('"', '\\"')}"`;
  }
  return valueFromState;
}
