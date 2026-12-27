import type { KernelEventApi, KernelEventMap } from './types';

type EventHandler<T> = (payload: T) => void;

class KernelEventBus implements KernelEventApi {
  private readonly handlers = new Map<keyof KernelEventMap, Set<EventHandler<any>>>();

  public on<K extends keyof KernelEventMap>(event: K, handler: EventHandler<KernelEventMap[K]>): () => void {
    const set = this.handlers.get(event) ?? new Set<EventHandler<any>>();
    set.add(handler);
    this.handlers.set(event, set);
    return () => {
      set.delete(handler);
      if (set.size === 0) {
        this.handlers.delete(event);
      }
    };
  }

  public emit<K extends keyof KernelEventMap>(event: K, payload: KernelEventMap[K]): void {
    const set = this.handlers.get(event);
    if (!set) return;
    for (const handler of [...set]) {
      handler(payload);
    }
  }
}

export const kernelEvents = new KernelEventBus();
