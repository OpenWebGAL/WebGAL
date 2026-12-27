import axios from 'axios';
import { __INFO } from '@/config/info';
import { sceneFetcher } from './controller/scene/sceneFetcher';
import PixiStage from '@/Core/controller/stage/pixi/PixiController';
import { syncPixiStageState } from '@/Core/controller/stage/pixi/syncPixiStageState';
import { autoFastSaveGame } from './controller/storage/fastSaveLoad';
import { setStorage } from './controller/storage/storageController';
import { kernelEvents } from '@/Core/kernel/kernelEvents';
import { pluginManager } from '@/Core/kernel/pluginManager';
import { viewportController } from '@/Core/kernel/viewportController';
import { stageStateManager } from '@/Core/Modules/stage/stageStateManager';
import { sceneParser } from './parser/sceneParser';
import { bindExtraFunc } from '@/Core/util/coreInitialFunction/bindExtraFunc';
import { applyLandingImage } from './util/coreInitialFunction/applyLandingImage';
import { loadConfigAndStorage } from './util/coreInitialFunction/infoFetcher';
import { loadTemplate } from '@/Core/util/coreInitialFunction/templateLoader';
import { assetSetter, fileType } from './util/gameAssetsAccess/assetSetter';
import { normalizeSceneUrl } from './util/gameAssetsAccess/sceneUrl';
import { logger } from './util/logger';
import { startPreviewSyncRuntime } from '@/Core/util/syncWithEditor/previewSyncRuntime';
import { WebGAL } from '@/Core/WebGAL';
import { setVisibility } from '@/store/GUIReducer';
import { webgalStore } from '@/store/store';

export const isIOS = (typeof window !== 'undefined' && window.__WEBGAL_DEVICE_INFO__?.isIOS) ?? false;

let bootstrapPromise: Promise<void> | null = null;

/**
 * 探测可选启动脚本（如 game/scene/boot.txt）：
 * 缺失返回 404 或 SPA 静态服务回退 index.html 时均视为未提供启动脚本。
 */
async function probeBootScene(sceneUrl: string): Promise<string | null> {
  const normalizedUrl = normalizeSceneUrl(sceneUrl);
  try {
    const res = await axios.get<string>(normalizedUrl, {
      responseType: 'text',
      transformResponse: [(data) => data],
    });
    if (res.status < 200 || res.status >= 300 || typeof res.data !== 'string') {
      return null;
    }
    const contentType = String(res.headers?.['content-type'] ?? '').toLowerCase();
    if (contentType.includes('text/html') || /^\s*(?:<!doctype\s+html|<html)\b/i.test(res.data)) {
      return null;
    }
    return res.data;
  } catch {
    return null;
  }
}

export const initializeScript = (mountApp?: () => void): Promise<void> => {
  if (bootstrapPromise) return bootstrapPromise;

  bootstrapPromise = (async () => {
    logger.info(`WebGAL v${__INFO.version}`);
    logger.info('Github: https://github.com/OpenWebGAL/WebGAL ');
    logger.info('Made with ❤ by OpenWebGAL');

    if (typeof window !== 'undefined' && isIOS && window.innerWidth <= window.innerHeight) {
      alert(
        `iOS 用户请横屏后刷新页面，以获得最佳体验
| Please rotate to landscape and refresh the page on iOS for the best experience
| iOS ユーザーは横画面にしてからページを再読み込みしてください`,
      );
    }

    loadStyle('./game/userStyleSheet.css');

    // 第一步：读取并解析 config.txt 与本地 IndexedDB userData，应用落地页与 Game_key（不实例化舞台与 UI）
    let declaredPluginIds: string[] = [];
    let bootSceneName = 'boot.txt';
    try {
      const loaded = await loadConfigAndStorage('./game/config.txt');
      declaredPluginIds = loaded.declaredPluginIds;
      bootSceneName = loaded.bootSceneName;
    } catch (err) {
      logger.warn('获取游戏配置失败，使用默认落地页提示', err);
      applyLandingImage('');
    }

    // 第二步：按配置顺序加载插件，允许直接替换/包裹内置模块并单向注册指令、渲染器、滤镜与界面
    await pluginManager.bootstrapPlugins(declaredPluginIds);
    setStorage();

    // 第三步：按插件定型后的最终模块启动视口接管、创建 PixiStage、加载 UI 模板与动画表，随后挂载 React <App />
    viewportController.mount();
    const pixiStage = new PixiStage(viewportController.dimensions);
    WebGAL.gameplay.pixiStage = pixiStage;
    viewportController.bindStageResizeCallback((dims) => {
      pixiStage.resizeStage(dims.width, dims.height);
    });

    stageStateManager.setCommitHandler((stageState, options) => {
      syncPixiStageState(stageState, options);
      kernelEvents.emit('stage:commit', { stageState, options });
      if (options.notifyReact && !webgalStore.getState().GUI.isBooting) {
        autoFastSaveGame();
      }
    });

    await Promise.all([loadTemplate(), getUserAnimation()]);
    mountApp?.();

    // 第四步：探测启动脚本（boot.txt / Boot_scene），决定进入启动引导态或常规 Game_Logo + <Title /> 流程
    const bootSceneUrl = assetSetter(bootSceneName, fileType.scene);
    const rawBootScene = await probeBootScene(bootSceneUrl);
    if (rawBootScene !== null) {
      const dispatch = webgalStore.dispatch;
      dispatch(setVisibility({ component: 'isBooting', visibility: true }));
      dispatch(setVisibility({ component: 'isShowLogo', visibility: false }));
      dispatch(setVisibility({ component: 'showTitle', visibility: false }));
      WebGAL.sceneManager.sceneData.currentScene = sceneParser(rawBootScene, bootSceneName, bootSceneUrl);
      WebGAL.sceneManager.sceneData.currentSentenceId = 0;
      WebGAL.sceneManager.settledScenes.add(bootSceneUrl);
    } else {
      const startSceneUrl = assetSetter('start.txt', fileType.scene);
      const rawStartScene = await sceneFetcher(startSceneUrl).catch((err) => {
        logger.warn('拉取 start.txt 失败', err);
        return '';
      });
      if (rawStartScene !== '') {
        WebGAL.sceneManager.sceneData.currentScene = sceneParser(rawStartScene, 'start.txt', startSceneUrl);
        WebGAL.sceneManager.settledScenes.add(startSceneUrl);
        WebGAL.flowchartManager.waitForCurrentSceneDialog();
      }
    }

    bindExtraFunc();
    startPreviewSyncRuntime();
    await pluginManager.notifyReady();

    (window as unknown as { renderPromiseResolve?: () => void }).renderPromiseResolve?.();
  })();

  return bootstrapPromise;
};

function loadStyle(url: string) {
  if (typeof document === 'undefined' || !document.head) return;
  const link = document.createElement('link');
  link.type = 'text/css';
  link.rel = 'stylesheet';
  link.href = url;
  document.head.appendChild(link);
}

async function getUserAnimation(): Promise<void> {
  try {
    const res = await axios.get<string[]>('./game/animation/animationTable.json');
    const animations = Array.isArray(res.data) ? res.data : [];
    await Promise.all(
      animations.map(async (animationName) => {
        try {
          const animRes = await axios.get(`./game/animation/${animationName}.json`);
          if (animRes.data) {
            WebGAL.animationManager.addAnimation(animationName, animRes.data);
          }
        } catch {
          logger.warn(`加载自定义动画 ${animationName} 失败`);
        }
      }),
    );
  } catch {
    logger.debug('未检测到 animationTable.json 或加载跳过');
  }
}
