import { io } from "socket.io-client";

const URL = import.meta.env.DEV ? "http://localhost:3002" : "/";
export const socket = io(URL, {
  autoConnect: true,
  transports: ["websocket"],
  reconnection: true,
  reconnectionAttempts: Infinity,
  reconnectionDelay: 1000,
  reconnectionDelayMax: 8000,
});
