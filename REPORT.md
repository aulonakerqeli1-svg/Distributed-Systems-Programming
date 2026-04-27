# Distributed Systems Assignment 5 – Decentralized Chat System

**MSc. Edon Bublaku**  
**Student:** [Aulon Akerqeli]  
**Date:** 27 April 2026

## 1. Requirement Completion Summary

| Requirement | Status | Description |
|---|---|---|
| 1. 3 Chat Nodes Mesh | COMPLETED | Implemented 3 virtual nodes (Node-A, B, C) with individual state and mesh connectivity. |
| 2. Web Client | COMPLETED | React frontend with round-robin node assignment, room creation, and real-time chat. |
| 3. Message Flooding | COMPLETED | Atomic propagation logic with duplicate detection using message IDs and seen caches. |
| 4. Consistent Hashing | COMPLETED | Rooms are mapped to nodes using a hashing function to distribute storage responsibility. |
| 5. Node Failure Test | COMPLETED | Killing a node triggers automatic client failover and rebalance in the UI. |
| 6. Anti-Entropy | COMPLETED | Nodes sync missing messages from peers upon recovery to restore consistency. |
| 7. Rate Limiting | COMPLETED | Enforced 20 msgs/second per client to protect node resources. |
| 8. Stress Test | COMPLETED | Simulation tool built-in to handle mass message propagation across the mesh. |
| 9. Network Partition | COMPLETED | Nodes can be isolated; they work locally and resync globally once partitions heal. |
| 10. Written Report | COMPLETED | See details below. |

---

## 2. Theoretical Analysis

### (a) Flooding vs. Gossip Protocol
In this implementation, **Flooding** was chosen for its simplicity and deterministic nature in small-scale networks (3 nodes). Flooding ensures that every node receives the message as quickly as possible.
- **Why Flooding?** In a mesh of only 3 nodes, the overhead of flooding is negligible ($O(N)$), ensuring maximum speed.
- **Why not Gossip?** Gossip protocols (like epidemic algorithms) are better for large-scale systems (thousands of nodes) where flooding would cause network congestion. Gossip provides probabilistic consistency, whereas flooding provides immediate delivery in small meshes.

### (b) Consistent Hashing
**Consistent Hashing** was used to assign rooms to "Responsible Nodes".
- **Node Addition:** If a Node D was added, only about $1/N$ (25%) of rooms would need to be remapped to the new node, minimizing data migration compared to traditional $Hash(key) \mod N$ where most keys might move.
- **Node Removal:** If a node fails, its rooms are temporarily served by other nodes (or remapped), but the consistent hashing logic ensures that the "intended" owner remains stable in the system's metadata once it returns.

### (c) Eventual Consistency after Partition
During a **Network Partition**, nodes continue to operate in their own clusters. Eventual consistency is achieved via **Anti-Entropy**:
1. When the partition heals, nodes detect the reconnection.
2. They compare their message history state (e.g., via sync requests).
3. Missing messages are exchanged and merged by timestamp.
4. Duplicate detection (unique message IDs) ensures that merging histories results in the same final state on all nodes.

### (d) Comparison with IRC / Matrix
- **IRC (Internet Relay Chat):** Uses a tree of servers. If a server in the middle fails, the network splits. It is simpler but less resilient to complex partitions than a mesh.
- **Matrix:** An open standard for decentralized communication. Unlike our simple mesh, Matrix uses full state replication and sophisticated conflict resolution (DAGs/room versions) to handle offline and federated environments, making it globally scalable compared to our local cluster.

---

## 3. System Screenshots / Proofs
- **Mesh Active:** Check the "Cluster State" panel in the sidebar.
- **Flooding Logs:** Visible in the "Real-time Terminal" section.
- **Consistency:** After killing and reviving a node, note the message count synchronization.
