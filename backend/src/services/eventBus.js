import { EventEmitter } from 'node:events';

export const domainEvents = new EventEmitter();
domainEvents.setMaxListeners(30);

export function emitDomainEvent(eventName, payload) {
  domainEvents.emit(eventName, payload);
}
