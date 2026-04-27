import { io, Socket } from 'socket.io-client';
import { Message, Room } from './types';

class SocketService {
  public socket: Socket | null = null;
  private nodeId: string | null = null;

  public async connect(nodeId: string, user: { id: string; username: string }) {
    this.nodeId = nodeId;
    this.socket = io('/');
    
    return new Promise((resolve) => {
      this.socket?.on('connect', () => {
        this.socket?.emit('join_node', { nodeId, user });
        resolve(true);
      });
    });
  }

  public disconnect() {
    this.socket?.disconnect();
    this.socket = null;
    this.nodeId = null;
  }

  public sendMessage(roomId: string, userId: string, username: string, text: string) {
    this.socket?.emit('send_message', { roomId, userId, username, text });
  }

  public createRoom(roomName: string) {
    this.socket?.emit('create_room', { roomName });
  }

  public onMessage(callback: (msg: Message) => void) {
    this.socket?.on('message', callback);
  }

  public onHistory(callback: (msgs: Message[]) => void) {
    this.socket?.on('history', callback);
  }

  public onRoomCreated(callback: (room: Room) => void) {
    this.socket?.on('room_created', callback);
  }

  public onNodeShutdown(callback: (data: { nodeId: string }) => void) {
    this.socket?.on('node_shutdown', callback);
  }

  public onRateLimit(callback: () => void) {
      this.socket?.on('rate_limit_exceeded', callback);
  }
}

export const socketService = new SocketService();
