import { Message, Room, NodeStatus } from '../types';
import _ from 'lodash';

export class ChatNode {
  public id: string;
  public status: 'online' | 'offline' = 'online';
  public messages: Message[] = [];
  public rooms: Map<string, Room> = new Map();
  public connectedClients: Set<string> = new Set(); // userIds
  public peers: string[] = []; // IDs of other nodes it knows about

  private seenMessages: Set<string> = new Set();

  constructor(id: string) {
    this.id = id;
  }

  public setPeers(peers: string[]) {
    this.peers = peers;
  }

  public handleClientMessage(msg: Message, onFlood: (msg: Message, fromNodeId: string) => void) {
    if (this.status !== 'online') return;
    
    if (this.seenMessages.has(msg.id)) return;
    this.seenMessages.add(msg.id);
    this.messages.push(msg);

    // Flood to peers
    onFlood(msg, this.id);
  }

  public handlePeerMessage(msg: Message, fromNodeId: string, onFlood: (msg: Message, fromNodeId: string) => void) {
    if (this.status !== 'online') return;

    if (this.seenMessages.has(msg.id)) return;
    this.seenMessages.add(msg.id);
    this.messages.push(msg);

    // Flood to other peers (mesh)
    onFlood(msg, this.id);
  }

  public getStatus(): NodeStatus {
    return {
      id: this.id,
      status: this.status,
      connectedPeers: this.status === 'online' ? this.peers : [],
      messageCount: this.messages.length,
      userCount: this.connectedClients.size
    };
  }

  // Anti-entropy: Request missing messages from another node
  public syncFrom(otherNodeMessages: Message[]) {
    otherNodeMessages.forEach(msg => {
      if (!this.seenMessages.has(msg.id)) {
        this.seenMessages.add(msg.id);
        this.messages.push(msg);
      }
    });
    // Sort by timestamp
    this.messages = _.sortBy(this.messages, ['timestamp']);
  }
}

export class ConsistentHasher {
  private nodes: string[];

  constructor(nodes: string[]) {
    this.nodes = nodes;
  }

  public getNodeForRoom(roomName: string): string {
    // Simple hashing for 3 nodes
    let hash = 0;
    for (let i = 0; i < roomName.length; i++) {
      hash = (hash << 5) - hash + roomName.charCodeAt(i);
      hash |= 0; // Convert to 32bit integer
    }
    const index = Math.abs(hash) % this.nodes.length;
    return this.nodes[index];
  }
}
