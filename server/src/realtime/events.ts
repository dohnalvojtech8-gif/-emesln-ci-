import { EventEmitter } from 'node:events';

/**
 * Vnitřní sběrnice událostí. Obchodní logika modulů sem publikuje změny
 * a vrstva Socket.IO je rozesílá oprávněným uživatelům.
 */
export interface RealtimeEvent {
  type: string;
  /** Komu událost doručit: 'household' = všem členům, jinak seznam ID uživatelů. */
  audience: 'household' | string[];
  payload: unknown;
}

export const bus = new EventEmitter();
bus.setMaxListeners(50);

export function publish(event: RealtimeEvent): void {
  bus.emit('event', event);
}
