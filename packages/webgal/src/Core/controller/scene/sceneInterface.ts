import { fileType } from '@/Core/util/gameAssetsAccess/assetSetter';
import { ISceneEntry } from '@/Core/Modules/scene';
import { IGameVar } from '@/Core/Modules/stage/stageInterface';
import { BUILTIN_COMMANDS, BuiltInCommandId, CommandId, commandType, normalizeLegacyCommandId } from 'webgal-parser';

export { BUILTIN_COMMANDS, commandType, normalizeLegacyCommandId };
export type { BuiltInCommandId, CommandId };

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
  startLine?: number;
  endLine?: number;
  /** 本条是多行语句被折叠掉的续行占位，仅用于补齐行数，不是一条可停靠的语句 */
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
  currentLocals: IGameVar;
}

export interface parsedCommand {
  type: CommandId;
  additionalArgs: Array<arg>;
}
