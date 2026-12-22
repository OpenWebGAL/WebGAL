import { useEffect, useState } from 'react';
import { useSelector } from 'react-redux';
import { RootState } from '@/store/store';
import { useFontFamily } from '@/hooks/useFontFamily';
import { getTextLineHeight, getTextLineLimit, useTextAnimationDuration, useTextDelay } from '@/hooks/useTextOptions';
import { getTextSize } from '@/UI/getTextSize';
import { useStageState } from '@/hooks/useStageState';
import { countNewDialogTokens } from '@/sdk/richTextRenderer';
import { getDialogSegments } from '@/Core/Modules/stage/dialogText';
import { stageStateManager } from '@/Core/Modules/stage/stageStateManager';
import { WebGAL } from '@/Core/WebGAL';
import { ScreenSlotRenderer } from '@/screens/ScreenSlotRenderer';
import { useUiCommonProps } from '@/screens/stage/shared';
import { getMockTextBoxSample, useActiveUiScreen, useUiMockDataEnabled } from '@/sdk/mockData';

export const TextBox = () => {
  const stageState = useStageState();
  const userDataState = useSelector((state: RootState) => state.userData);
  const textDelay = useTextDelay(userDataState.optionData.textSpeed);
  const textDuration = useTextAnimationDuration(userDataState.optionData.textSpeed);
  let size = getTextSize(userDataState.optionData.textSize) + '%';
  const font = useFontFamily();
  const isRead = stageState.isRead;
  const isText = stageState.showText !== '' || stageState.showName !== '';
  let textSizeState = userDataState.optionData.textSize;
  if (isText && stageState.showTextSize !== -1) {
    size = getTextSize(stageState.showTextSize) + '%';
    textSizeState = stageState.showTextSize;
  }
  const lineLimit = getTextLineLimit(textSizeState, userDataState.globalGameVar.Max_line);
  const dialogSegments = getDialogSegments(stageState);
  const isHasName = stageState.showName !== '';
  const currentDialogKey = stageState.currentDialogKey;
  const miniAvatar = stageState.miniAvatar;
  const textboxOpacity = userDataState.optionData.textboxOpacity;

  const mockDataEnabled = useUiMockDataEnabled();
  const activeUiScreen = useActiveUiScreen();
  const uiCommon = useUiCommonProps();
  const [settled, setSettled] = useState({ key: '', segments: '', signal: 0 });

  useEffect(() => {
    // 结算和换句可能在同一批渲染中发生，按事件触发时已提交的对话记录终态。
    const onSettle = () => {
      const dialog = stageStateManager.getViewStageState();
      const key = dialog.currentDialogKey;
      const segments = getDialogSegments(dialog).join('\0');
      setSettled((prev) => ({ key, segments, signal: prev.signal + 1 }));
    };
    WebGAL.events.textSettle.on(onSettle);
    return () => {
      WebGAL.events.textSettle.off(onSettle);
    };
  }, []);

  const lineHeight = getTextLineHeight(textSizeState, userDataState.globalGameVar.Line_height);
  const fontSizePercent = Number.parseFloat(size) || getTextSize(textSizeState);
  const mockSample = mockDataEnabled ? getMockTextBoxSample() : null;
  const isTextboxPreview = activeUiScreen === 'textbox';
  // concat 沿用对话 key，新增分段仍需播放打字机动画。
  const isSettled = settled.key === currentDialogKey && settled.segments === dialogSegments.join('\0');

  return (
    <ScreenSlotRenderer
      screen="textbox"
      screenProps={{
        visible: isTextboxPreview || Boolean(mockSample) || isText,
        isHasName: Boolean(mockSample) || isTextboxPreview || isHasName,
        showName: mockSample ? mockSample.showName : stageState.showName,
        dialogSegments: mockSample ? mockSample.dialogSegments : dialogSegments,
        currentDialogKey: mockSample ? mockSample.currentDialogKey : currentDialogKey,
        isRead: mockSample ? false : isRead,
        isPreview: isTextboxPreview,
        miniAvatarUrl: miniAvatar,
        fontFamily: font,
        fontSizePercent,
        lineHeight,
        lineLimit,
        textDelayMs: textDelay,
        textDurationMs: textDuration,
        textRevealEndMs:
          !mockSample && stageState.isDialogNotend
            ? countNewDialogTokens(dialogSegments, lineLimit) * textDelay
            : undefined,
        textboxOpacity,
        isDialogNotend: mockSample ? false : Boolean(stageState.isDialogNotend),
        settledSignal: !mockSample && isSettled ? settled.signal : 0,
        ...uiCommon,
      }}
    />
  );
};
