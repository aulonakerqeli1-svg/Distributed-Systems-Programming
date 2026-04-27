import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { ChatNode, ConsistentHasher } from './src/lib/mesh';
import { Message, Room, NodeStatus, SystemState } from './src/types';

async function startServer() {
  const app = express();
  const httpServer = createServer(app);
  const io = new Server(httpServer, {
    cors: { origin: '*' }
  });

  const PORT = 3000;

  // Initialize 3 virtual nodes
  const nodes = [
    new ChatNode('Node-A'),
    new ChatNode('Node-B'),
    new ChatNode('Node-C')
  ];

  // Set peers
  nodes[0].setPeers(['Node-B', 'Node-C']);
  nodes[1].setPeers(['Node-A', 'Node-C']);
  nodes[2].setPeers(['Node-A', 'Node-B']);

  const nodeMap = new Map<string, ChatNode>();
  nodes.forEach(n => nodeMap.set(n.id, n));

  const hasher = new ConsistentHasher(['Node-A', 'Node-B', 'Node-C']);
  
  let partitions: [string, string][] = [];
  const rooms: Room[] = [];
  let roundRobinIndex = 0;

  // Helper to check if two nodes are partitioned
  const isPartitioned = (n1: string, n2: string) => {
    return partitions.some(p => 
      (p[0] === n1 && p[1] === n2) || (p[0] === n2 && p[1] === n1)
    );
  };

  // Flood function
  const flood = (msg: Message, fromNodeId: string) => {
    const fromNode = nodeMap.get(fromNodeId);
    if (!fromNode || fromNode.status === 'offline') return;

    console.log(`[FLOOD] ${fromNodeId} propagating message ${msg.id.slice(0,8)}`);

    nodes.forEach(targetNode => {
      if (targetNode.id === fromNodeId) return;
      if (targetNode.status === 'offline') return;
      if (isPartitioned(fromNodeId, targetNode.id)) {
         console.log(`[PARTITION] Blocking flood from ${fromNodeId} to ${targetNode.id}`);
         return;
      }

      targetNode.handlePeerMessage(msg, fromNodeId, (m, f) => {
          // Recursive flood - the handlePeerMessage already prevents duplicates
          flood(m, targetNode.id);
      });

      // Broadcast to clients connected to this target node
      io.to(targetNode.id).emit('message', msg);
    });
  };

  // API Routes
  app.get('/api/node-assignment', (req, res) => {
    // Round robin assignment to available nodes
    const onlineNodes = nodes.filter(n => n.status === 'online');
    if (onlineNodes.length === 0) {
      return res.status(503).json({ error: 'No available nodes' });
    }
    const node = onlineNodes[roundRobinIndex % onlineNodes.length];
    roundRobinIndex++;
    res.json({ nodeId: node.id });
  });

  app.get('/api/system-state', (req, res) => {
    const state: SystemState = {
      nodes: nodes.map(n => n.getStatus()),
      rooms: rooms,
      partitions: partitions
    };
    res.json(state);
  });

  app.post('/api/control/kill/:nodeId', (req, res) => {
    const node = nodeMap.get(req.params.nodeId);
    if (node) {
      node.status = 'offline';
      console.log(`[SYSTEM] Node ${node.id} is now OFFLINE`);
      // Notify clients to reconnect
      io.to(node.id).emit('node_shutdown', { nodeId: node.id });
      res.json({ success: true });
    } else res.status(404).json({ error: 'Node not found' });
  });

  app.post('/api/control/revive/:nodeId', (req, res) => {
    const node = nodeMap.get(req.params.nodeId);
    if (node) {
      node.status = 'online';
      console.log(`[SYSTEM] Node ${node.id} is now ONLINE`);
      
      // Anti-entropy: Sync from first available online neighbor
      const neighbor = nodes.find(n => n.id !== node.id && n.status === 'online' && !isPartitioned(n.id, node.id));
      if (neighbor) {
        console.log(`[SYNC] Node ${node.id} syncing from ${neighbor.id}`);
        node.syncFrom(neighbor.messages);
      }

      res.json({ success: true });
    } else res.status(404).json({ error: 'Node not found' });
  });

  app.post('/api/control/partition', express.json(), (req, res) => {
    const { nodeA, nodeB } = req.body;
    partitions.push([nodeA, nodeB]);
    console.log(`[PARTITION] Created between ${nodeA} and ${nodeB}`);
    res.json({ success: true });
  });

  app.post('/api/control/heal', (req, res) => {
    partitions = [];
    console.log(`[SYSTEM] All partitions healed. Performing global sync.`);
    
    // Global anti-entropy sync after heal
    nodes.forEach(n => {
      if (n.status === 'online') {
        nodes.forEach(other => {
          if (other.id !== n.id && other.status === 'online') {
            n.syncFrom(other.messages);
          }
        });
      }
    });

    res.json({ success: true });
  });

  app.post('/api/control/stress-test', express.json(), (req, res) => {
    const { roomId, count } = req.body;
    const room = rooms.find(r => r.id === roomId);
    if (!room) return res.status(404).json({ error: 'Room not found' });

    console.log(`[STRESS] Starting stress test: ${count} messages to room ${room.name}`);
    
    let sent = 0;
    const interval = setInterval(() => {
        if (sent >= count) {
            clearInterval(interval);
            return;
        }
        const msg: Message = {
            id: `STRESS-${Math.random().toString(36).substring(7)}`,
            roomId: room.id,
            userId: 'SYSTEM',
            username: 'BOT-STRESS',
            text: `Stress message ${sent + 1}/${count} from mesh load balancer`,
            timestamp: Date.now(),
            originNodeId: 'Node-A'
        };
        nodes[0].handleClientMessage(msg, flood);
        io.emit('message', msg);
        sent++;
    }, 50); // 20 msgs/sec to hit rate limit thresholds for nodes if they had per-node global limits, but here we have per-user.

    res.json({ success: true });
  });

  // Socket.io connection
  io.on('connection', (socket) => {
    let assignedNodeId: string | null = null;
    let userId: string | null = null;
    let rateLimitCounter = 0;
    
    // Reset rate limit every second
    const rlInterval = setInterval(() => {
        rateLimitCounter = 0;
    }, 1000);

    socket.on('join_node', ({ nodeId, user }) => {
      const node = nodeMap.get(nodeId);
      if (!node || node.status === 'offline') {
        socket.emit('error', 'Node unavailable');
        return;
      }
      assignedNodeId = nodeId;
      userId = user.id;
      node.connectedClients.add(user.id);
      socket.join(nodeId);
      console.log(`[CLIENT] User ${user.username} connected to ${nodeId}`);
      
      // Send history for the rooms this node is responsible for (or all history for simplicity in mesh)
      socket.emit('history', node.messages);
    });

    socket.on('create_room', ({ roomName }) => {
      const responsibleNodeId = hasher.getNodeForRoom(roomName);
      const room: Room = {
        id: Math.random().toString(36).substring(7),
        name: roomName,
        responsibleNodeId: responsibleNodeId,
        members: []
      };
      rooms.push(room);
      io.emit('room_created', room);
    });

    socket.on('send_message', (msgData: Omit<Message, 'id' | 'timestamp' | 'originNodeId'>) => {
      if (!assignedNodeId || !userId) return;
      const node = nodeMap.get(assignedNodeId);
      if (!node || node.status === 'offline') return;

      // Rate limiting: 20 msgs/sec
      rateLimitCounter++;
      if (rateLimitCounter > 20) {
          socket.emit('rate_limit_exceeded');
          return;
      }

      const msg: Message = {
        ...msgData,
        id: Math.random().toString(36).substring(2, 9),
        timestamp: Date.now(),
        originNodeId: assignedNodeId
      };

      node.handleClientMessage(msg, flood);
      
      // Immediate response to clients on the same node
      io.to(assignedNodeId).emit('message', msg);
    });

    socket.on('disconnect', () => {
      clearInterval(rlInterval);
      if (assignedNodeId && userId) {
        nodeMap.get(assignedNodeId)?.connectedClients.delete(userId);
      }
    });
  });

  // Vite middleware
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
