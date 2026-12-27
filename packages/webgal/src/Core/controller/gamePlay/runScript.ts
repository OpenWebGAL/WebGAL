import { ISentence } from '@/Core/controller/scene/sceneInterface';
import { WebGAL } from '@/Core/WebGAL';
import { kernelCommandRegistry } from '@/Core/kernel/commandRegistry';

/**
 * 语句调用器：按字符串指令标识从 KernelCommandRegistry 查找并执行脚本执行器（支持插件指令与中间件），
 * 再交由 PerformController 管理演出生命周期。
 */
export const runScript = (script: ISentence) => {
  const perform = kernelCommandRegistry.executeCommand(script);
  WebGAL.gameplay.performController.arrangeNewPerform(perform, script);
};
