import { registerScreenVariantInRegistry } from '@/screens/screenRegistry';
import type { CustomScreenModule, UiScreenId } from '@/screens/contracts';
import {
  defaultSimulatedVocalDriver,
  defaultVocalLipSyncDriver,
  defaultWordCjkTokenizer,
  graphemeTokenizer,
} from './builtInDrivers';
import type {
  OverlayRegistration,
  OverlaySlot,
  SimulatedVocalDriver,
  TextTokenizer,
  VocalLipSyncDriver,
} from './extensionTypes';
import { kernelEvents } from './kernelEvents';

export interface StoredOverlay extends OverlayRegistration {
  readonly pluginId: string;
}

export const BUILT_IN_TOKENIZERS = Object.freeze({
  wordCjk: defaultWordCjkTokenizer,
  grapheme: graphemeTokenizer,
});

class AudioAndUiPluginRegistry {
  public vocalLipSyncDriver: VocalLipSyncDriver = defaultVocalLipSyncDriver;
  public simulatedVocalDriver: SimulatedVocalDriver = defaultSimulatedVocalDriver;
  public tokenize: TextTokenizer = defaultWordCjkTokenizer;
  private readonly overlays: StoredOverlay[] = [];
  private readonly waitingListeners = new Set<() => void>();
  private isWaiting = true;

  public registerOverlay(pluginId: string, registration: OverlayRegistration): void {
    this.overlays.push({ ...registration, pluginId });
    this.overlays.sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0));
  }

  public getOverlaysBySlot(slot: OverlaySlot): readonly StoredOverlay[] {
    return this.overlays.filter((item) => item.slot === slot);
  }

  public registerScreenVariant(screen: UiScreenId, variantId: string, mod: CustomScreenModule): void {
    registerScreenVariantInRegistry(screen, variantId, mod);
  }

  public updateWaitingState(nextWaiting: boolean): void {
    if (this.isWaiting === nextWaiting) return;
    this.isWaiting = nextWaiting;
    this.waitingListeners.forEach((cb) => cb());
    kernelEvents.emit('stage:waiting-change', { isWaiting: nextWaiting });
  }

  public getIsWaiting = (): boolean => this.isWaiting;

  public subscribeWaiting = (listener: () => void): (() => void) => {
    this.waitingListeners.add(listener);
    return () => {
      this.waitingListeners.delete(listener);
    };
  };
}

export const audioAndUiRegistry = new AudioAndUiPluginRegistry();
