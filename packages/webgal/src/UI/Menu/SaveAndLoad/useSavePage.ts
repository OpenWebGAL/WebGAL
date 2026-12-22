import { useCallback, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { setStorage } from '@/Core/controller/storage/storageController';
import { RootState } from '@/store/store';
import { setSlPage } from '@/store/userDataReducer';

export function useSavePage(mock: boolean) {
  const dispatch = useDispatch();
  const slPage = useSelector((state: RootState) => state.userData.optionData.slPage);
  const slSlot = useSelector((state: RootState) => state.userData.optionData.slSlot);
  const [previewPage, setPreviewPage] = useState(1);

  const onSelectPage = useCallback(
    (page: number, slot?: number) => {
      if (mock) return setPreviewPage(page);
      dispatch(setSlPage({ page, slot }));
      setStorage();
    },
    [dispatch, mock],
  );

  return { slPage: mock ? previewPage : slPage, slSlot: mock ? undefined : slSlot, onSelectPage };
}
