# Solana DEX Routing Backend

A high-performance backend for a Solana DEX routing and order execution engine.

## Features
- **Order Execution**: Market order processing with real-time status updates.
- **WebSocket Streaming**: Live updates for order lifecycle (pending -> routing -> building -> submitted -> confirmed).
- **Smart Routing**: Mock router simulating Raydium and Meteora with price comparison.
- **Queue System**: BullMQ + Redis for reliable order processing with concurrency limits (10 concurrent, 100/min).
- **Database**: PostgreSQL + Prisma for persistent storage of orders and execution logs.

## Tech Stack
- Node.js + TypeScript
- Fastify (HTTP + WebSocket)
- BullMQ + Redis
- PostgreSQL + Prisma
- Jest (Testing)

## Setup

### Prerequisites
- Docker & Docker Compose
- Node.js (v18+)

### Installation
1. Clone the repository.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start infrastructure (Redis + Postgres):
   ```bash
   docker-compose up -d
   ```
4. Sync Database:
   ```bash
   npx prisma db push
   ```
5. Start the server:
   ```bash
   npm run dev
   ```

## API Reference

### Create Order (Standard)
**POST** `/api/orders/execute`
- **Body**:
  ```json
  {
    "inputMint": "SOL",
    "outputMint": "USDC",
    "amount": 1.0,
    "side": "buy"
  }
  ```
- **Response**: `{ "orderId": "...", "status": "pending" }`

### WebSocket Stream
**GET** `/api/orders/execute` (Upgrade to WebSocket)
- Connect to the endpoint.
- Send the order payload as the first message:
  ```json
  {
    "inputMint": "SOL",
    "outputMint": "USDC",
    "amount": 1.0,
    "side": "buy"
  }
  ```
- Receive real-time updates:
  ```json
  { "status": "pending", "orderId": "..." }
  { "status": "routing" }
  { "status": "building", "route": { ... } }
  { "status": "submitted", "txHash": "..." }
  { "status": "confirmed", "txHash": "..." }
  ```

## Architecture Decisions
- **WebSocket Upgrade**: The requirement "Upgrades SAME HTTP connection" was interpreted as a WebSocket endpoint where the client connects and sends the order details immediately. This ensures a single connection lifecycle for the order.
- **Queue System**: BullMQ handles the heavy lifting of routing and simulation, ensuring the API remains responsive. Concurrency is limited to 10 to prevent overloading the (mock) RPC.
- **Market Orders**: Chosen for simplicity and speed. Limit orders would require an order book or off-chain matching engine, which is out of scope for this routing engine.

## Extensibility
This engine is designed to be easily extended for other order types:
1.  **Limit Orders**: Add a `targetPrice` field to the `UserOrder` model. Create a new "Price Monitor" worker that subscribes to price feeds (e.g., Pyth/Switchboard) and only adds the order to the execution queue when the condition is met.
2.  **Sniper Orders**: Add a `tokenAddress` listener. Create a high-priority queue that triggers immediately upon detecting a "Liquidity Added" event on-chain for the specified token.

## Testing
Run unit and integration tests:
```bash
npm test
```
