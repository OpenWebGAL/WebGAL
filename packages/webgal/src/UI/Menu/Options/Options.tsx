import { FC, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useDispatch, useSelector } from 'react-redux';
import { __INFO } from '@/config/info';
import languages, { language } from '@/config/language';
import { getStorage, setStorage } from '@/Core/controller/storage/storageController';
import useFullScreen from '@/hooks/useFullScreen';
import useLanguage, { getLanguageName } from '@/hooks/useLanguage';
import useSoundEffect from '@/hooks/useSoundEffect';
import { useStageState } from '@/hooks/useStageState';
import { getTextLineHeight } from '@/hooks/useTextOptions';
import useTrans from '@/hooks/useTrans';
import { MENU_BUILTIN_SCREENS } from '@/screens/menu';
import { registerBuiltInScreens } from '@/screens/screenRegistry';
import { ScreenSlotRenderer } from '@/screens/ScreenSlotRenderer';
import { useUiCommonProps } from '@/screens/stage/shared';
import { useUiMockDataEnabled } from '@/sdk/mockData';
import { RootState } from '@/store/store';
import { initState, setOptionData } from '@/store/userDataReducer';
import {
  exportSavesToJsonFile,
  importSavesFromFile,
  requestResetAllDialog,
  requestResetOptionsDialog,
  requestResetSavesDialog,
} from '@/UI/Menu/Options/System/System';

registerBuiltInScreens(MENU_BUILTIN_SCREENS);

export interface OptionsConnectorProps {
  visible?: boolean;
}

export const Options: FC<OptionsConnectorProps> = ({ visible = true }) => {
  const { playSeDialogOpen } = useSoundEffect();
  const dispatch = useDispatch();
  const savedOptions = useSelector((state: RootState) => state.userData.optionData);
  const mock = useUiMockDataEnabled();
  const [preview, setPreview] = useState(savedOptions);
  const optionData = mock ? preview : savedOptions;
  const { i18n } = useTranslation();
  const lineHeight = useSelector((state: RootState) => state.userData.globalGameVar.Line_height);
  const fontOptions = useSelector((state: RootState) => state.GUI.fontOptions);
  const stageState = useStageState();
  const previewBgUrl = stageState.bgName;
  const setLanguage = useLanguage();
  const {
    isSupported: isFullscreenSupported,
    isFullScreen: isFullscreen,
    enter: enterFullscreen,
    exit: exitFullscreen,
  } = useFullScreen();
  const uiCommon = useUiCommonProps();
  const tSystemOptions = useTrans('menu.options.pages.system.options.');

  useEffect(() => {
    if (mock) setPreview(savedOptions);
    else if (visible) getStorage();
  }, [mock, visible]);

  const languageOptions = useMemo(
    () =>
      Object.keys(languages).map((key) => ({
        value: language[key as keyof typeof language] as number,
        label: languages[key],
      })),
    [],
  );

  return (
    <ScreenSlotRenderer
      screen="options"
      screenProps={{
        visible,
        optionData,
        fontOptions,
        languageOptions,
        isFullscreenSupported,
        isFullscreen,
        previewBgUrl,
        previewLineHeight: getTextLineHeight(optionData.textSize, lineHeight),
        version: __INFO.version,
        ...uiCommon,
        t: mock ? i18n.getFixedT(getLanguageName(preview.language)) : uiCommon.t,
        onChangeOption: (key, value) => {
          if (mock) return setPreview((prev) => ({ ...prev, [key]: value }));
          dispatch(setOptionData({ key, value }));
          setStorage();
        },
        onChangeLanguage: (lang) => {
          if (mock) return setPreview((prev) => ({ ...prev, language: lang }));
          setLanguage(lang as language);
        },
        onToggleFullscreen: (enable) => (enable ? enterFullscreen() : exitFullscreen()),
        onResetSaves: () => !mock && requestResetSavesDialog(tSystemOptions, playSeDialogOpen),
        onResetOptions: () =>
          mock ? setPreview(initState.optionData) : requestResetOptionsDialog(tSystemOptions, playSeDialogOpen),
        onResetAll: () =>
          mock ? setPreview(initState.optionData) : requestResetAllDialog(tSystemOptions, playSeDialogOpen),
        onExportSaves: () => !mock && void exportSavesToJsonFile(),
        onImportSaves: (file) => !mock && importSavesFromFile(file, tSystemOptions, playSeDialogOpen),
      }}
    />
  );
};
