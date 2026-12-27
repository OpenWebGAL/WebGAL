import { ISceneEntry } from './runtimeInterface';
import { fileType } from './assets';

/**
 * 内置指令字符串标识表：以脚本关键字本身作为全链路唯一标识，彻底消除数字枚举的顺序耦合。
 */
export const BUILTIN_COMMANDS = {
  say: 'say',
  changeBg: 'changeBg',
  changeFigure: 'changeFigure',
  bgm: 'bgm',
  video: 'playVideo',
  pixi: 'pixiPerform',
  pixiInit: 'pixiInit',
  intro: 'intro',
  miniAvatar: 'miniAvatar',
  changeScene: 'changeScene',
  choose: 'choose',
  end: 'end',
  setComplexAnimation: 'setComplexAnimation',
  setFilter: 'setFilter',
  label: 'label',
  jumpLabel: 'jumpLabel',
  chooseLabel: 'chooseLabel',
  setVar: 'setVar',
  if: 'if',
  callScene: 'callScene',
  showVars: 'showVars',
  unlockCg: 'unlockCg',
  unlockBgm: 'unlockBgm',
  filmMode: 'filmMode',
  setTextbox: 'setTextbox',
  setAnimation: 'setAnimation',
  playEffect: 'playEffect',
  setTempAnimation: 'setTempAnimation',
  comment: '__comment',
  setTransform: 'setTransform',
  setTransition: 'setTransition',
  getUserInput: 'getUserInput',
  applyStyle: 'applyStyle',
  wait: 'wait',
  callSteam: 'callSteam',
  return: 'return',
  changeFigureDiff: 'changeFigureDiff',
  character: 'character',
  enterTitle: 'enterTitle',
} as const;

export type BuiltInCommandId =
  (typeof BUILTIN_COMMANDS)[keyof typeof BUILTIN_COMMANDS];

/**
 * 开放指令标识：既保留内置指令字面量联合提示，又接纳任意插件注册的字符串指令（如 "mygo.camera"）。
 */
export type CommandId = BuiltInCommandId | (string & {});

/** 兼容存量代码按 `commandType.say` 值访问及按 `command: commandType` 标注类型 */
export const commandType = BUILTIN_COMMANDS;
export type commandType = CommandId;

/**
 * 4.7.x 及更早版本的历史数字枚举顺序表，仅用于反序列化旧存档 PerformList 时一次性迁移为字符串标识。
 */
const LEGACY_NUMERIC_COMMANDS: readonly BuiltInCommandId[] = [
  BUILTIN_COMMANDS.say,
  BUILTIN_COMMANDS.changeBg,
  BUILTIN_COMMANDS.changeFigure,
  BUILTIN_COMMANDS.bgm,
  BUILTIN_COMMANDS.video,
  BUILTIN_COMMANDS.pixi,
  BUILTIN_COMMANDS.pixiInit,
  BUILTIN_COMMANDS.intro,
  BUILTIN_COMMANDS.miniAvatar,
  BUILTIN_COMMANDS.changeScene,
  BUILTIN_COMMANDS.choose,
  BUILTIN_COMMANDS.end,
  BUILTIN_COMMANDS.setComplexAnimation,
  BUILTIN_COMMANDS.setFilter,
  BUILTIN_COMMANDS.label,
  BUILTIN_COMMANDS.jumpLabel,
  BUILTIN_COMMANDS.chooseLabel,
  BUILTIN_COMMANDS.setVar,
  BUILTIN_COMMANDS.if,
  BUILTIN_COMMANDS.callScene,
  BUILTIN_COMMANDS.showVars,
  BUILTIN_COMMANDS.unlockCg,
  BUILTIN_COMMANDS.unlockBgm,
  BUILTIN_COMMANDS.filmMode,
  BUILTIN_COMMANDS.setTextbox,
  BUILTIN_COMMANDS.setAnimation,
  BUILTIN_COMMANDS.playEffect,
  BUILTIN_COMMANDS.setTempAnimation,
  BUILTIN_COMMANDS.comment,
  BUILTIN_COMMANDS.setTransform,
  BUILTIN_COMMANDS.setTransition,
  BUILTIN_COMMANDS.getUserInput,
  BUILTIN_COMMANDS.applyStyle,
  BUILTIN_COMMANDS.wait,
  BUILTIN_COMMANDS.callSteam,
  BUILTIN_COMMANDS.return,
  BUILTIN_COMMANDS.changeFigureDiff,
  BUILTIN_COMMANDS.character,
];

export function normalizeLegacyCommandId(raw: CommandId | number): CommandId {
  if (typeof raw === 'number') {
    return LEGACY_NUMERIC_COMMANDS[raw] ?? BUILTIN_COMMANDS.say;
  }
  return raw;
}

export interface arg {
  key: string;
  value: string | boolean | number;
}

export interface IAsset {
  name: string;
  type: fileType;
  url: string;
  lineNumber: number;
}

export interface ISentence {
  command: CommandId;
  commandRaw: string;
  content: string;
  args: Array<arg>;
  sentenceAssets: Array<IAsset>;
  subScene: Array<string>;
  inlineComment: string;
  /**
   * 本语句在原始场景文件中占据的行范围（0-based，含首尾）。
   * 单行语句 startLine === endLine；多行语句 endLine 指向最后一条续行。
   */
  startLine: number;
  endLine: number;
  /** 本条是多行语句被折叠掉的续行占位，仅用于补齐行数，不应展示给用户 */
  isLineBreakHolder: boolean;
}

export interface IScene {
  sceneName: string;
  sceneUrl: string;
  sentenceList: Array<ISentence>;
  assetsList: Array<IAsset>;
  subSceneList: Array<string>;
}

export interface ISceneData {
  currentSentenceId: number;
  sceneStack: Array<ISceneEntry>;
  currentScene: IScene;
}

export interface parsedCommand {
  type: CommandId;
  additionalArgs: Array<arg>;
}
