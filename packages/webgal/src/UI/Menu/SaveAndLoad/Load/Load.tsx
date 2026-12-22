import { FC, useCallback, useEffect, useMemo, useState } from 'react';
import { useSelector } from 'react-redux';
import { loadGame } from '@/Core/controller/storage/loadGame';
import { getSavesFromStorage } from '@/Core/controller/storage/savesController';
import useSoundEffect from '@/hooks/useSoundEffect';
import { MENU_BUILTIN_SCREENS } from '@/screens/menu';
import { SaveSlotData } from '@/screens/contracts';
import { registerBuiltInScreens } from '@/screens/screenRegistry';
import { ScreenSlotRenderer } from '@/screens/ScreenSlotRenderer';
import { useUiCommonProps } from '@/screens/stage/shared';
import { getMockSaveSlots, useUiMockDataEnabled } from '@/sdk/mockData';
import { RootState } from '@/store/store';
import { useSavePage } from '../useSavePage';
import { getMaxSaveSlotIndexFromStorage } from '@/UI/Menu/SaveAndLoad/saveStorageHelpers';

registerBuiltInScreens(MENU_BUILTIN_SCREENS);

export interface LoadConnectorProps {
  visible?: boolean;
}

export const Load: FC<LoadConnectorProps> = ({ visible = true }) => {
  const { playSeClick } = useSoundEffect();
  const saveDataState = useSelector((state: RootState) => state.saveData);
  const mockDataEnabled = useUiMockDataEnabled();
  const uiCommon = useUiCommonProps();
  const [loadedRange, setLoadedRange] = useState({ start: 1, end: 12 });

  const { slPage, slSlot, onSelectPage } = useSavePage(mockDataEnabled);

  useEffect(() => {
    if (!visible || mockDataEnabled) return;
    void getMaxSaveSlotIndexFromStorage().then((maxIdx) => {
      if (maxIdx > 0) {
        void getSavesFromStorage(maxIdx, maxIdx);
      }
    });
  }, [visible, mockDataEnabled]);

  const handleLoadRange = useCallback(
    (rangeStart: number, rangeEnd: number) => {
      setLoadedRange((prev) =>
        prev.start === rangeStart && prev.end === rangeEnd ? prev : { start: rangeStart, end: rangeEnd },
      );
      if (!mockDataEnabled) {
        void getSavesFromStorage(rangeStart, rangeEnd);
      }
    },
    [mockDataEnabled],
  );

  const handleSlotAction = useCallback(
    (index: number, page = slPage) => {
      if (mockDataEnabled) return;
      onSelectPage(page, index);
      loadGame(index);
      playSeClick();
    },
    [mockDataEnabled, slPage, onSelectPage, playSeClick],
  );

  const savesByIndex = useMemo(() => {
    if (mockDataEnabled) {
      return getMockSaveSlots(loadedRange.start, loadedRange.end);
    }
    const map: Record<number, SaveSlotData | null | undefined> = {};
    for (const [key, item] of Object.entries(saveDataState.saveData)) {
      const idx = Number(key);
      if (Number.isInteger(idx) && idx >= 0) {
        map[idx] = item;
      }
    }
    return map;
  }, [mockDataEnabled, loadedRange.start, loadedRange.end, saveDataState.saveData]);

  return (
    <ScreenSlotRenderer
      screen="load"
      screenProps={{
        visible,
        slPage,
        slSlot,
        savesByIndex,
        onSelectPage,
        onLoadRange: handleLoadRange,
        onSlotAction: handleSlotAction,
        ...uiCommon,
      }}
    />
  );
};
