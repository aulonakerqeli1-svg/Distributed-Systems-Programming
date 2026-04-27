/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface Message {
  id: string;
  roomId: string;
  userId: string;
  username: string;
  text: string;
  timestamp: number;
  originNodeId: string;
}

export interface Room {
  id: string;
  name: string;
  responsibleNodeId: string;
  members: string[]; // user IDs
}

export interface NodeStatus {
  id: string;
  status: 'online' | 'offline';
  connectedPeers: string[];
  messageCount: number;
  userCount: number;
}

export interface SystemState {
  nodes: NodeStatus[];
  rooms: Room[];
  partitions: [string, string][]; // Pairs of nodes that cannot talk
}
