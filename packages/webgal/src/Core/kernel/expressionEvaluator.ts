import expression from 'angular-expressions';
import get from 'lodash/get';
import { logger } from '@/Core/util/logger';
import { stageStateManager } from '@/Core/Modules/stage/stageStateManager';
import { WebGAL } from '@/Core/WebGAL';
import { webgalStore } from '@/store/store';
import type { ExpressionPureFunction } from './extensionTypes';

const FORBIDDEN_IDENTIFIER_REGEX = /\b(?:constructor|__proto__|prototype)\b/;
const STRICT_NUMBER_LITERAL = /^[+-]?(?:(?:0|[1-9]\d*)(?:\.\d+)?|\.\d+)$/;

const compiledCache = new Map<string, (scope: Record<string, unknown>) => unknown>();
const customFunctions = new Map<string, ExpressionPureFunction>();

const hasOwn = (obj: object, key: string) => Object.prototype.hasOwnProperty.call(obj, key);

/**
 * 基于 IStageState.prngSeed 的确定性 Mulberry32 伪随机数发生器，使随机分支在回溯后可复现。
 */
export function nextDeterministicRandom(min?: number, max?: number, floating?: boolean): number {
  const calcState = stageStateManager.getCalculationStageState();
  const currentSeed = ((calcState.prngSeed ?? 0x9e3779b9) + 0x6d2b79f5) | 0;
  stageStateManager.setStage('prngSeed', currentSeed);

  let t = Math.imul(currentSeed ^ (currentSeed >>> 15), 1 | currentSeed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  const unit = ((t ^ (t >>> 14)) >>> 0) / 4294967296;

  if (min === undefined && max === undefined) {
    return unit;
  }
  const lower = max === undefined ? 0 : Number(min);
  const upper = max === undefined ? Number(min) : Number(max);
  if (floating || !Number.isInteger(lower) || !Number.isInteger(upper)) {
    return lower + unit * (upper - lower);
  }
  return Math.floor(lower + unit * (upper - lower + 1));
}

export function registerExpressionFunction(name: string, fn: ExpressionPureFunction): void {
  customFunctions.set(name, fn);
}

export function lookupVariableInChain(key: string): unknown {
  const locals = WebGAL.sceneManager.sceneData.currentLocals;
  const stage = stageStateManager.getCalculationStageState();
  const userData = webgalStore.getState().userData;

  if (hasOwn(locals, key)) return locals[key];
  if (hasOwn(stage.GameVar, key)) return stage.GameVar[key];
  if (hasOwn(userData.globalGameVar, key)) return userData.globalGameVar[key];
  if (key === '$stage') return stage;
  if (key === '$userData') return userData;
  if (key.startsWith('$')) {
    return get({ stage, userData }, key.slice(1), undefined);
  }
  return undefined;
}

function createReadonlyEvaluationScope(): Record<string, unknown> {
  return new Proxy(Object.create(null), {
    has: (_target, prop) => typeof prop === 'string' && prop !== '__proto__' && prop !== 'constructor',
    get: (_target, prop) => {
      if (typeof prop !== 'string' || prop === '__proto__' || prop === 'constructor' || prop === 'prototype') {
        return undefined;
      }
      if (prop === 'random') {
        return (...args: [number?, number?, boolean?]) => nextDeterministicRandom(args[0], args[1], args[2]);
      }
      const pluginFn = customFunctions.get(prop);
      if (pluginFn) return pluginFn;
      return lookupVariableInChain(prop);
    },
    set: () => false,
  });
}

function compileCached(rawExpr: string): ((scope: Record<string, unknown>) => unknown) | null {
  if (FORBIDDEN_IDENTIFIER_REGEX.test(rawExpr)) {
    logger.error('表达式包含受限属性访问，已拦截求值:', rawExpr);
    return null;
  }
  const normalized = rawExpr.replace(/\$(stage|userData)\b/g, '$$$1');
  let fn = compiledCache.get(normalized);
  if (!fn) {
    try {
      fn = expression.compile(normalized);
      if (compiledCache.size > 2048) compiledCache.clear();
      compiledCache.set(normalized, fn);
    } catch (error) {
      logger.error(`表达式编译失败: ${rawExpr}`, error);
      return null;
    }
  }
  return fn;
}

/**
 * 在只读 Proxy 作用域沙箱中求值条件表达式（用于 -when 参数与分支条件）。
 * 变量值全程以内存中的原生 JS 值参与比较，不拼接引号源码，杜绝引号逃逸与表达式注入。
 */
export function evaluateConditionExpression(whenValue: string | undefined): boolean {
  if (whenValue === undefined || whenValue.trim() === '') {
    return true;
  }
  const fn = compileCached(whenValue);
  if (!fn) return false;
  try {
    return Boolean(fn(createReadonlyEvaluationScope()));
  } catch (error) {
    logger.warn(`条件表达式求值异常，按 false 处理: ${whenValue}`, error);
    return false;
  }
}

/**
 * 求值 setVar 右值表达式：支持字面量、变量引用、算术/比较/逻辑运算以及内置与插件纯函数调用。
 */
export function evaluateValueExpression(rawValueExp: string): string | number | boolean {
  const trimmed = rawValueExp.trim();
  if (trimmed === '') return '';
  if (trimmed === 'true') return true;
  if (trimmed === 'false') return false;
  if (STRICT_NUMBER_LITERAL.test(trimmed)) return Number(trimmed);

  // 单纯标识符读取：若变量已定义则取变量值，未定义则保留原字符串字面量（兼容 setVar:name=Alice; 裸字符串写法）
  if (/^[a-zA-Z_$][\w$.]*$/.test(trimmed)) {
    const val = lookupVariableInChain(trimmed);
    if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
      return val;
    }
    return trimmed;
  }

  // 双引号或单引号显式包裹的纯字符串字面量，若无运算符直接交给沙箱解码
  const fn = compileCached(trimmed);
  if (!fn) return trimmed;
  try {
    const evaluated = fn(createReadonlyEvaluationScope());
    if (typeof evaluated === 'string' || typeof evaluated === 'number' || typeof evaluated === 'boolean') {
      return evaluated;
    }
    return evaluated === undefined || evaluated === null ? '' : String(evaluated);
  } catch (error) {
    logger.warn(`赋值表达式求值失败，回退原字符串: ${trimmed}`, error);
    return trimmed;
  }
}
