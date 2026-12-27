import {
  commandType,
  IAsset,
  IScene,
  ISentence,
} from './interface/sceneInterface';
import { fileType } from './interface/assets';
import { ConfigMap } from './config/scriptConfig';
import {
  isLineBreakPlaceholder,
  sceneTextPreProcess,
} from './sceneTextPreProcessor';
import { parseRawSceneChunked } from './grammar/scriptGrammar';
import { CommandRegistry } from './registry/commandRegistry';
import { lowerSentence } from './semantic/lowerSentence';

/**
 * 场景解析器（基于 Chevrotain 词法/语法分析与可扩展指令注册表）
 */
export const sceneParser = (
  rawScene: string,
  sceneName: string,
  sceneUrl: string,
  assetsPrefetcher: ((assetList: Array<IAsset>) => void) | undefined,
  assetSetter: (fileName: string, assetType: fileType) => string,
  ADD_NEXT_ARG_LIST: commandType[],
  SCRIPT_CONFIG_INPUT: ConfigMap | CommandRegistry,
): IScene => {
  // 没有预取回调时不需要场景级资源列表，连同每条语句的资源扫描一起跳过
  const collectAssets = assetsPrefetcher !== undefined;
  const registry =
    SCRIPT_CONFIG_INPUT instanceof CommandRegistry
      ? SCRIPT_CONFIG_INPUT
      : new CommandRegistry(SCRIPT_CONFIG_INPUT, ADD_NEXT_ARG_LIST);

  // 预处理把多行语句折叠进首行并用占位行补齐行数，保证「语句 index == 文件行号」
  const preprocessed = sceneTextPreProcess(rawScene);

  let assetsList: Array<IAsset> = [];
  const subSceneList: Array<string> = [];
  const sentenceList: Array<ISentence> = [];
  let headIndex = -1;

  parseRawSceneChunked(preprocessed, (node) => {
    const sentence = lowerSentence(node, registry, assetSetter, collectAssets);
    const index = sentenceList.length;

    const isPlaceholder =
      !node.hasColon &&
      node.head === '' &&
      node.hasComment &&
      isLineBreakPlaceholder(';' + node.comment);

    if (isPlaceholder) {
      sentence.isLineBreakHolder = true;
      if (headIndex >= 0) {
        sentenceList[headIndex].endLine = index;
      }
    } else {
      headIndex = index;
    }

    sentenceList.push(sentence);

    if (!collectAssets) {
      return;
    }
    // 就地追加，保证资源累积维持 O(n) 线性复杂度
    for (const asset of sentence.sentenceAssets) {
      assetsList.push(asset);
    }
    for (const subScene of sentence.subScene) {
      subSceneList.push(subScene);
    }
  });

  if (collectAssets) {
    assetsList = deduplicateAssets(assetsList);
    assetsPrefetcher(assetsList);
  }

  return {
    sceneName,
    sceneUrl,
    sentenceList,
    assetsList,
    subSceneList,
  };
};

const deduplicateAssets = (assetsList: IAsset[]): IAsset[] => {
  const seenAssets = new Set<string>();
  return assetsList.filter((asset) => {
    if (!asset || typeof asset.url !== 'string' || asset.url === '') {
      return false;
    }
    const assetKey = `${asset.type}:${asset.url}`;
    if (seenAssets.has(assetKey)) {
      return false;
    }
    seenAssets.add(assetKey);
    return true;
  });
};
