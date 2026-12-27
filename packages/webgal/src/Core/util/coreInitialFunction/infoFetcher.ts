import axios from 'axios';
import { initKey } from '@/Core/controller/storage/fastSaveLoad';
import { getFastSaveFromStorage, getSavesFromStorage } from '@/Core/controller/storage/savesController';
import { getStorageAsync, setStorage } from '@/Core/controller/storage/storageController';
import { configAndOptionsRegistry } from '@/Core/kernel/configAndOptionsRegistry';
import { IGameVar } from '@/Core/Modules/stage/stageInterface';
import { WebgalParser } from '@/Core/parser/sceneParser';
import { assetSetter, fileType } from '@/Core/util/gameAssetsAccess/assetSetter';
import { logger } from '@/Core/util/logger';
import { Live2D, WebGAL } from '@/Core/WebGAL';
import { setEnableAppreciationMode, setGuiAsset, setLogoImage } from '@/store/GUIReducer';
import { webgalStore } from '@/store/store';
import { setGlobalVar, setUserData } from '@/store/userDataReducer';
import { applyLandingImage } from './applyLandingImage';

export interface LoadedConfigResult {
  gameVar: IGameVar;
  declaredPluginIds: string[];
  bootSceneName: string;
}

export async function loadConfigAndStorage(url: string): Promise<LoadedConfigResult> {
  const response = await axios.get<string>(url);
  const parsedConfig = WebgalParser.parseConfig(String(response.data ?? ''));
  logger.info('获取到游戏信息', parsedConfig);

  const landingItem = parsedConfig.find((item) => item.command === 'Landing_img');
  applyLandingImage(landingItem?.args?.[0]);

  const keyItem = parsedConfig.find((item) => item.command === 'Game_key');
  WebGAL.gameKey = (keyItem?.args?.[0] as string) ?? '';
  initKey();

  const hasStoredCache = await getStorageAsync();
  configAndOptionsRegistry.setHasStoredUserCache(hasStoredCache);
  getFastSaveFromStorage();
  getSavesFromStorage(0, 0);

  const dispatch = webgalStore.dispatch;
  const gameVar = configAndOptionsRegistry.parseGameConfig(parsedConfig);

  for (const [key, value] of Object.entries(gameVar)) {
    dispatch(setGlobalVar({ key, value: Array.isArray(value) ? value.join('|') : value }));
  }

  if (typeof gameVar.Title_img === 'string' && gameVar.Title_img !== '') {
    dispatch(setGuiAsset({ asset: 'titleBg', value: assetSetter(gameVar.Title_img, fileType.background) }));
  }
  if (typeof gameVar.Title_bgm === 'string' && gameVar.Title_bgm !== '') {
    dispatch(setGuiAsset({ asset: 'titleBgm', value: assetSetter(gameVar.Title_bgm, fileType.bgm) }));
  }
  if (typeof gameVar.Game_Logo === 'string' && gameVar.Game_Logo !== '') {
    const logoUrlList = gameVar.Game_Logo.split('|')
      .map((item) => item.trim())
      .filter(Boolean)
      .map((item) => assetSetter(item, fileType.background));
    dispatch(setLogoImage(logoUrlList));
  }
  if (gameVar.Enable_Appreciation !== undefined) {
    dispatch(setEnableAppreciationMode(Boolean(gameVar.Enable_Appreciation)));
  }
  if (gameVar.Legacy_Expression_Blend_Mode !== undefined) {
    Live2D.legacyExpressionBlendMode = gameVar.Legacy_Expression_Blend_Mode === true;
  }
  if (typeof gameVar.Steam_AppID === 'string' && gameVar.Steam_AppID !== '') {
    WebGAL.steam.initialize(gameVar.Steam_AppID);
  }
  if (typeof gameVar.Cubism_Memory_Reserved_Size_MB === 'number' && gameVar.Cubism_Memory_Reserved_Size_MB >= 1) {
    Live2D.CubismMemoryReservedSize = gameVar.Cubism_Memory_Reserved_Size_MB;
  }
  if (typeof gameVar.Game_name === 'string') {
    WebGAL.gameName = gameVar.Game_name;
    if (typeof document !== 'undefined') {
      document.title = gameVar.Game_name;
    }
  }

  WebGAL.gameConfig = gameVar;
  dispatch(setUserData({ key: 'gameConfigInit', value: gameVar }));
  WebGAL.events.gameInfoLoaded.emit(gameVar);
  await WebGAL.flowchartManager.init(WebGAL.gameKey, gameVar.Enable_flowchart === true);
  setStorage();

  const pluginsItem = parsedConfig.find((item) => item.command === 'Plugins');
  const declaredPluginIds = (pluginsItem?.args ?? []).map((id) => id.trim()).filter(Boolean);

  const rawBootScene = typeof gameVar.Boot_scene === 'string' ? gameVar.Boot_scene.trim() : '';
  const bootSceneName = rawBootScene && rawBootScene !== 'none' ? rawBootScene : 'boot.txt';

  return { gameVar, declaredPluginIds, bootSceneName };
}

export const infoFetcher = async (url: string): Promise<IGameVar> => {
  try {
    const { gameVar } = await loadConfigAndStorage(url);
    (window as unknown as { renderPromiseResolve?: () => void }).renderPromiseResolve?.();
    return gameVar;
  } catch (error) {
    logger.warn('获取游戏配置失败，使用默认落地页提示', error);
    applyLandingImage('');
    throw error;
  }
};
