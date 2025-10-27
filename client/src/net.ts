import { io, Socket } from "socket.io-client";
export type RemoteState = { id: string; pos: number[]; rot: number[] };

let socket: Socket | null = null;
export const getSocket = () => {
  if (!socket) socket = io("/", { transports: ["websocket"] }); // vite 프록시 덕분에 /
  return socket;
};
