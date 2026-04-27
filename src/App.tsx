/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Users, 
  MessageSquare, 
  Settings, 
  Wifi, 
  WifiOff, 
  ShieldAlert, 
  Activity,
  Terminal,
  Server,
  Zap,
  LogOut,
  Hash,
  Send
} from 'lucide-react';
import { socketService } from './socketService';
import { Message, Room, SystemState, NodeStatus } from './types';

// Mock User
const generateUser = (name: string) => ({
  id: Math.random().toString(36).substring(7),
  username: name
});

export default function App() {
  const [user, setUser] = useState<{ id: string; username: string } | null>(null);
  const [nodeId, setNodeId] = useState<string | null>(null);
  const [systemState, setSystemState] = useState<SystemState | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [activeRoom, setActiveRoom] = useState<Room | null>(null);
  const [roomName, setRoomName] = useState('');
  const [message, setMessage] = useState('');
  const [logs, setLogs] = useState<string[]>([]);
  const [isConnecting, setIsConnecting] = useState(false);
  const [reconnectCounter, setReconnectCounter] = useState(0);

  const scrollRef = useRef<HTMLDivElement>(null);

  const addLog = (msg: string) => {
    setLogs(prev => [msg, ...prev].slice(0, 50));
  };

  useEffect(() => {
    const fetchState = async () => {
      try {
        const res = await fetch('/api/system-state');
        const data = await res.json();
        setSystemState(data);
      } catch (e) {
        console.error('Failed to fetch state');
      }
    };
    fetchState();
    const interval = setInterval(fetchState, 2000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleLogin = async (username: string) => {
    setIsConnecting(true);
    const newUser = generateUser(username);
    setUser(newUser);

    try {
      const res = await fetch('/api/node-assignment');
      const { nodeId: assignedNodeId } = await res.json();
      setNodeId(assignedNodeId);
      
      await socketService.connect(assignedNodeId, newUser);
      addLog(`Connected to Mesh via ${assignedNodeId}`);

      socketService.onMessage((msg) => {
        setMessages(prev => {
          if (prev.some(m => m.id === msg.id)) return prev;
          return [...prev, msg];
        });
        addLog(`Received message from ${msg.originNodeId}`);
      });

      socketService.onHistory((msgs) => {
        setMessages(msgs);
        addLog(`Synced history (${msgs.length} messages)`);
      });

      socketService.onNodeShutdown(() => {
          handleRebalance();
      });

      socketService.onRateLimit(() => {
          addLog('RATE LIMIT: Max 20 msgs/sec exceeded!');
      });

    } catch (e) {
      console.error(e);
      addLog('Mesh unavailable');
    } finally {
      setIsConnecting(false);
    }
  };

  const handleRebalance = async () => {
      if (!user) return;
      addLog(`Current node shut down. Reconnecting...`);
      socketService.disconnect();
      setReconnectCounter(prev => prev + 1);
  };

  useEffect(() => {
      if (reconnectCounter > 0 && user) {
          handleLogin(user.username);
      }
  }, [reconnectCounter]);

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim() || !activeRoom || !user) return;

    socketService.sendMessage(activeRoom.id, user.id, user.username, message);
    setMessage('');
  };

  const handleCreateRoom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomName.trim()) return;
    socketService.createRoom(roomName);
    setRoomName('');
    addLog(`Creating room: ${roomName}`);
  };

  const controlNode = async (id: string, action: 'kill' | 'revive') => {
    await fetch(`/api/control/${action}/${id}`, { method: 'POST' });
    addLog(`Action: ${action} on ${id}`);
  };

  const partitionNodes = async (n1: string, n2: string) => {
    await fetch('/api/control/partition', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ nodeA: n1, nodeB: n2 })
    });
    addLog(`Network Partition: ${n1} <|> ${n2}`);
  };

  const healAll = async () => {
    await fetch('/api/control/heal', { method: 'POST' });
    addLog('Network Healed. Global Anti-entropy triggered.');
  };

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-brand-bg p-6">
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-md bg-brand-surface border border-brand-border rounded-2xl p-10 shadow-sm"
        >
          <div className="flex flex-col items-center mb-10">
            <div className="w-16 h-16 bg-brand-primary rounded-xl flex items-center justify-center mb-6 shadow-sm">
              <Zap className="text-white w-8 h-8 fill-current" />
            </div>
            <h1 className="text-2xl font-bold text-brand-text mb-2">MeshMonitor v1.0.4</h1>
            <p className="text-brand-text-muted text-center text-sm font-medium">Distributed Systems Decentralized Lab</p>
          </div>
          
          <form onSubmit={(e) => { e.preventDefault(); const name = (e.target as any).username.value; if(name) handleLogin(name); }} className="space-y-6">
            <div>
              <label className="block text-xs font-bold text-brand-text-muted uppercase tracking-widest mb-2 ml-1">Identity Provider</label>
              <input 
                name="username"
                type="text" 
                placeholder="Enter username..."
                required
                className="w-full bg-brand-bg border border-brand-border rounded-xl px-4 py-3.5 text-brand-text placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-brand-primary/20 transition-all font-medium"
              />
            </div>
            <button 
              disabled={isConnecting}
              className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold py-4 rounded-xl transition-all shadow-sm flex items-center justify-center gap-2 uppercase tracking-widest text-xs"
            >
              {isConnecting ? (
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>Establish Uplink <Send className="w-4 h-4" /></>
              )}
            </button>
          </form>

          <div className="mt-10 pt-8 border-t border-brand-border text-center">
            <p className="text-[10px] text-brand-text-muted uppercase tracking-[0.2em] font-bold">Node Mesh Ready</p>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="flex h-screen bg-brand-bg text-brand-text overflow-hidden font-sans">
      {/* Sidebar: Navigation & Rooms */}
      <aside className="w-72 bg-brand-surface border-r border-brand-border flex flex-col shadow-sm">
        <div className="p-6 border-b border-brand-border">
          <div className="flex items-center gap-3 mb-8">
            <div className="w-10 h-10 bg-slate-900 rounded-lg flex items-center justify-center">
              <Server className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="font-bold text-sm tracking-tight">MeshTopology</h2>
              <div className="flex items-center gap-1.5 text-[10px] text-green-600 font-bold uppercase tracking-wider">
                <span className="w-1.5 h-1.5 bg-green-500 rounded-full" />
                Active: {nodeId}
              </div>
            </div>
          </div>

          <form onSubmit={handleCreateRoom} className="space-y-4">
            <h3 className="text-[10px] font-bold text-brand-text-muted uppercase tracking-[0.1em]">Network Resources</h3>
            <div className="relative">
              <input 
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                placeholder="New room tag..."
                className="w-full bg-slate-50 border border-brand-border rounded-lg py-2.5 pl-3 pr-8 text-xs focus:ring-1 focus:ring-brand-primary focus:outline-none placeholder-slate-400 font-medium"
              />
              <button className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-brand-primary">
                <MessageSquare className="w-4 h-4" />
              </button>
            </div>
          </form>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-1.5">
          <div className="text-[10px] font-bold text-brand-text-muted uppercase tracking-widest px-3 mb-3">Allocated Rooms</div>
          {systemState?.rooms.map(room => (
            <button
              key={room.id}
              onClick={() => setActiveRoom(room)}
              className={`w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl text-sm transition-all border ${
                activeRoom?.id === room.id 
                  ? 'bg-brand-info-bg border-brand-primary/20 text-brand-info-text font-bold' 
                  : 'bg-transparent border-transparent text-slate-500 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <Hash className="w-4 h-4 opacity-70" />
                {room.name}
              </div>
              <div className="px-2 py-0.5 bg-white border border-brand-border rounded-md text-[9px] font-bold text-slate-400 uppercase tracking-tighter">
                S{room.responsibleNodeId.split('-')[1]}
              </div>
            </button>
          ))}
        </div>

        <div className="p-5 border-t border-brand-border bg-slate-50/50">
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 rounded-xl bg-slate-200 flex items-center justify-center font-bold text-slate-600 text-sm border-2 border-white shadow-sm">
              {user.username.charAt(0).toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold truncate text-slate-900">{user.username}</p>
              <p className="text-[10px] text-slate-500 font-medium uppercase tracking-wider">UID: {user.id.slice(0, 6)}</p>
            </div>
            <button onClick={() => window.location.reload()} className="p-2 text-slate-400 hover:text-red-500 transition-colors">
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 bg-brand-bg">
        {/* Header Stats Bar */}
        <header className="h-[72px] px-8 border-b border-brand-border flex items-center justify-between bg-brand-surface shadow-sm z-10">
          <div>
            <h1 className="font-bold text-lg leading-none mb-1">MeshMonitor Dashboard</h1>
            <p className="text-[10px] font-bold text-brand-text-muted uppercase tracking-widest">Distributed Systems - Assignment 5</p>
          </div>
          
          <div className="flex items-center gap-8">
            <div className="border-l-3 border-slate-300 pl-4">
              <div className="text-xl font-bold text-slate-800 leading-none">{systemState?.nodes.reduce((acc, n) => acc + n.userCount, 0) || 0}</div>
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Users</div>
            </div>
            <div className="border-l-3 border-slate-300 pl-4">
              <div className="text-xl font-bold text-slate-800 leading-none">{systemState?.rooms.length || 0}</div>
              <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Rooms</div>
            </div>
            <div className="border-l-3 border-brand-primary pl-4">
              <div className="text-xl font-bold text-brand-primary leading-none">0ms</div>
              <div className="text-[10px] font-bold text-brand-primary/60 uppercase tracking-wider">Latency</div>
            </div>
          </div>
        </header>

        <div className="flex-1 flex flex-col min-w-0">
          {activeRoom ? (
            <>
              <div className="h-20 px-8 flex items-center justify-between bg-brand-bg border-b border-brand-border/50">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-white border border-brand-border rounded-xl flex items-center justify-center shadow-sm">
                      <Hash className="w-6 h-6 text-brand-primary" />
                  </div>
                  <div>
                    <h3 className="font-bold text-xl tracking-tight">{activeRoom.name}</h3>
                    <p className="text-xs text-brand-text-muted font-medium">History anchored on <span className="font-bold text-slate-700">{activeRoom.responsibleNodeId}</span> (Consistent Hashing)</p>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-2 px-4 py-1.5 bg-brand-success-bg text-brand-success-text rounded-full text-[10px] font-bold uppercase tracking-wider border border-green-200">
                    <Wifi className="w-3.5 h-3.5" /> High Fidelity
                  </div>
                </div>
              </div>

              <div ref={scrollRef} className="flex-1 overflow-y-auto px-8 py-8 space-y-6">
                <AnimatePresence mode="popLayout">
                  {messages.filter(m => m.roomId === activeRoom.id).map((msg) => (
                    <motion.div
                      key={msg.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`flex flex-col ${msg.userId === user.id ? 'items-end' : 'items-start'}`}
                    >
                      <div className="flex items-center gap-2.5 mb-1.5 px-1">
                        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-tight">{msg.username}</span>
                        <span className="text-[9px] text-slate-400 font-medium">{new Date(msg.timestamp).toLocaleTimeString()}</span>
                      </div>
                      <div className={`max-w-[75%] px-5 py-3.5 rounded-2xl shadow-sm border ${
                        msg.userId === user.id 
                          ? 'bg-slate-900 border-slate-900 text-white rounded-tr-none' 
                          : 'bg-white border-brand-border text-slate-800 rounded-tl-none'
                      }`}>
                        <p className="text-sm leading-relaxed whitespace-pre-wrap font-medium">{msg.text}</p>
                        <div className={`mt-2.5 pt-2 border-t flex items-center gap-2 text-[9px] font-bold uppercase tracking-widest ${
                            msg.userId === user.id ? 'border-white/10 text-white/50 justify-end' : 'border-slate-100 text-slate-400'
                        }`}>
                           <Zap className="w-2.5 h-2.5" /> Routed via {msg.originNodeId}
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>

              <div className="p-8 border-t border-brand-border bg-white">
                <form onSubmit={handleSendMessage} className="flex gap-4 max-w-5xl mx-auto">
                  <input 
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder={`Broadcast meaningful data to #${activeRoom.name}...`}
                    className="flex-1 bg-slate-50 border border-brand-border rounded-xl px-5 py-4 text-sm focus:ring-2 focus:ring-brand-primary/20 focus:outline-none transition-all placeholder-slate-400 font-medium"
                  />
                  <button 
                    type="submit"
                    className="px-8 bg-brand-primary hover:bg-blue-600 text-white rounded-xl font-bold flex items-center gap-3 transition-all shadow-sm uppercase tracking-widest text-xs"
                  >
                    Broadcast <Send className="w-4 h-4" />
                  </button>
                </form>
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-12 text-center bg-white/50 backdrop-blur-sm">
              <div className="w-24 h-24 bg-brand-bg border border-brand-border rounded-[2.5rem] flex items-center justify-center mb-8 shadow-sm text-slate-300">
                <Activity className="w-12 h-12" />
              </div>
              <h3 className="text-2xl font-bold text-slate-900 mb-3 tracking-tight">Mesh Network Operational</h3>
              <p className="text-slate-500 max-w-sm mb-12 font-medium leading-relaxed">System healthy. Select a synchronized room to begin multi-node message flooding across the cluster.</p>
              
              <div className="grid grid-cols-3 gap-6 w-full max-w-3xl">
                  <div className="p-6 bg-white border border-brand-border rounded-2xl shadow-sm text-center">
                      <div className="w-10 h-10 bg-slate-50 rounded-xl flex items-center justify-center mx-auto mb-4 border border-brand-border">
                          <Activity className="w-5 h-5 text-brand-primary" />
                      </div>
                      <h4 className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 mb-2">Hashing</h4>
                      <p className="text-xs text-slate-600 font-medium leading-relaxed">Consistent key distribution via SHA-256 simulation.</p>
                  </div>
                  <div className="p-6 bg-white border border-brand-border rounded-2xl shadow-sm text-center">
                      <div className="w-10 h-10 bg-slate-50 rounded-xl flex items-center justify-center mx-auto mb-4 border border-brand-border">
                          <ShieldAlert className="w-5 h-5 text-orange-400" />
                      </div>
                      <h4 className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 mb-2">Partition</h4>
                      <p className="text-xs text-slate-600 font-medium leading-relaxed">Manual network isolate & eventual consistency.</p>
                  </div>
                  <div className="p-6 bg-white border border-brand-border rounded-2xl shadow-sm text-center">
                      <div className="w-10 h-10 bg-slate-50 rounded-xl flex items-center justify-center mx-auto mb-4 border border-brand-border">
                          <Zap className="w-5 h-5 text-yellow-400" />
                      </div>
                      <h4 className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-400 mb-2">Flooding</h4>
                      <p className="text-xs text-slate-600 font-medium leading-relaxed">Proprietary multi-path de-duplication layer.</p>
                  </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right Sidebar: System Control */}
      <div className="w-80 bg-brand-surface border-l border-brand-border flex flex-col shadow-sm">
        <div className="p-6 border-b border-brand-border">
          <h4 className="text-[11px] font-bold text-slate-400 uppercase tracking-[0.2em] mb-6">Cluster Management</h4>
          <div className="space-y-4">
            {systemState?.nodes.map(node => (
              <div key={node.id} className="p-4 bg-brand-bg rounded-xl border border-brand-border hover:border-slate-300 transition-colors">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2.5">
                    <div className={`w-2 h-2 rounded-full ${node.status === 'online' ? 'bg-green-500' : 'bg-red-500'}`} />
                    <span className="text-xs font-bold text-slate-700">{node.id}</span>
                  </div>
                  <div className={`px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-tight ${
                    node.status === 'online' ? 'bg-brand-success-bg text-brand-success-text' : 'bg-brand-error-bg text-brand-error-text'
                  }`}>
                    {node.status}
                  </div>
                </div>
                
                <div className="flex items-center justify-between mb-4 px-1">
                   <div className="text-center">
                       <p className="text-[14px] font-bold text-slate-800 leading-none">{node.userCount}</p>
                       <p className="text-[8px] font-bold text-slate-400 uppercase mt-1">Users</p>
                   </div>
                   <div className="w-px h-6 bg-slate-200" />
                   <div className="text-center">
                       <p className="text-[14px] font-bold text-slate-800 leading-none">{node.messageCount}</p>
                       <p className="text-[8px] font-bold text-slate-400 uppercase mt-1">Msgs</p>
                   </div>
                </div>

                <button 
                  onClick={() => controlNode(node.id, node.status === 'online' ? 'kill' : 'revive')}
                  className={`w-full py-2 rounded-lg text-[10px] font-bold transition-all uppercase tracking-widest ${
                    node.status === 'online' 
                      ? 'bg-slate-100 text-slate-600 hover:bg-brand-error-bg hover:text-brand-error-text border border-slate-200' 
                      : 'bg-brand-primary text-white hover:bg-blue-600'
                  }`}
                >
                  {node.status === 'online' ? 'Terminate Node' : 'Restore Link'}
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="p-6 border-b border-brand-border bg-slate-50/30">
          <h4 className="text-[11px] font-bold text-slate-400 uppercase tracking-[0.2em] mb-4">Partition simulation</h4>
          <div className="space-y-3">
              <div className="p-3 bg-white border border-brand-border rounded-lg">
                  <p className="text-[10px] font-bold text-slate-700 mb-1">Consistent Hashing Pool</p>
                  <p className="text-[9px] text-slate-400 mb-3">SHA-256 Distribution Map</p>
                  <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden flex shadow-inner">
                      <div className="h-full bg-brand-primary transition-all duration-1000" style={{ width: '33%' }} />
                      <div className="h-full bg-green-400 transition-all duration-1000" style={{ width: '33%' }} />
                      <div className="h-full bg-yellow-400 transition-all duration-1000" style={{ width: '34%' }} />
                  </div>
              </div>
              <button 
                onClick={() => partitionNodes('Node-A', 'Node-C')}
                className="w-full py-2.5 bg-white text-slate-600 border border-brand-border rounded-lg text-[10px] font-bold uppercase tracking-widest hover:bg-brand-error-bg hover:text-brand-error-text hover:border-brand-error-text/30 transition-all flex items-center justify-center gap-2"
              >
                <WifiOff className="w-3.5 h-3.5" /> Isolate Node C
              </button>
              <button 
                onClick={healAll}
                className="w-full py-2.5 bg-slate-900 text-white rounded-lg text-[10px] font-bold uppercase tracking-widest hover:bg-slate-800 transition-all flex items-center justify-center gap-2"
              >
                <Activity className="w-3.5 h-3.5" /> Repair Network
              </button>
          </div>
        </div>

        <div className="p-6 border-b border-brand-border">
          <h4 className="text-[11px] font-bold text-slate-400 uppercase tracking-[0.2em] mb-4">Load Testing</h4>
          <button 
            onClick={async () => {
              if(!activeRoom) return addLog('Select a room first!');
              await fetch('/api/control/stress-test', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ roomId: activeRoom.id, count: 50 })
              });
              addLog(`Stress Test: 50 messages to #${activeRoom.name}`);
            }}
            className="w-full py-2.5 bg-yellow-500/10 text-yellow-600 border border-yellow-500/20 rounded-lg text-[10px] font-bold uppercase tracking-widest hover:bg-yellow-500/20 transition-all flex items-center justify-center gap-2"
          >
            <Zap className="w-3.5 h-3.5" /> Inject 50 Flood Packets
          </button>
        </div>

        <div className="flex-1 overflow-hidden flex flex-col p-6">
            <div className="flex items-center justify-between mb-4">
                <h4 className="text-[11px] font-bold text-slate-400 uppercase tracking-[0.2em]">Mesh Terminal</h4>
                <div className="px-2 py-0.5 bg-brand-terminal text-white rounded text-[8px] font-bold">LIVE</div>
            </div>
            <div className="flex-1 bg-brand-terminal rounded-xl p-4 font-mono text-[11px] overflow-y-auto space-y-2.5 shadow-inner">
                {logs.map((log, i) => (
                <div key={i} className="flex gap-2">
                    <span className="text-slate-500 font-bold">[{new Date().toLocaleTimeString([], { hour12: false })}]</span>
                    <span className={log.includes('FLOOD') ? 'text-green-400' : log.includes('PARTITION') ? 'text-red-400' : 'text-slate-300'}>
                        {log}
                    </span>
                </div>
                ))}
            </div>
        </div>
      </div>
    </div>
  );
}
