import { FC } from 'react';
import { audioAndUiRegistry } from '@/Core/kernel/audioUiRegistry';
import type { OverlaySlot } from '@/Core/kernel/extensionTypes';

export const PluginOverlayHost: FC<{ slot: OverlaySlot }> = ({ slot }) => {
  const items = audioAndUiRegistry.getOverlaysBySlot(slot);
  if (items.length === 0) return null;

  return (
    <>
      {items.map((item) => {
        const OverlayComponent = item.component;
        return (
          <div
            key={`${item.pluginId}::${item.id}`}
            data-webgal-overlay={`${item.pluginId}:${item.id}`}
            data-webgal-overlay-slot={slot}
            style={{
              position: 'absolute',
              inset: 0,
              pointerEvents: 'none',
              zIndex: item.zIndex,
            }}
          >
            <OverlayComponent pluginId={item.pluginId} />
          </div>
        );
      })}
    </>
  );
};
