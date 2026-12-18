import { io } from 'socket.io-client';
import { env } from '../config/env';

let socketInstance = null;

export function connectSocket(token) {
  if (!token) return null;

  if (socketInstance) {
    if (socketInstance.auth?.token === token && socketInstance.connected) {
      return socketInstance;
    }
    socketInstance.disconnect();
    socketInstance = null;
  }

  socketInstance = io(env.SOCKET_URL, {
    auth: { token },
    withCredentials: true,
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 1500,
  });

  return socketInstance;
}

export function disconnectSocket() {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }
}

export function getSocket() {
  return socketInstance;
}
