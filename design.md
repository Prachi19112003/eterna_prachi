1. Order Submission (HTTP → WebSocket)

The user sends a POST /api/orders/execute request.

The server validates inputs and generates an orderId.

The connection is upgraded to a WebSocket.

Clients use the orderId to subscribe to live updates.

The engine pushes status updates through these stages:

pending → routing → building → submitted → confirmed/failed

2. DEX Routing

The engine queries pricing from Raydium and Meteora, then:

Compares output amounts and liquidity.

Chooses the DEX offering better execution.

Records routing decisions for auditability.

3. Transaction Construction

After selecting the preferred DEX:

The system assembles the transaction.

Handles automatic WSOL wrapping or unwrapping.

Applies slippage safeguards.

Generates swap instructions specific to the chosen DEX.

4. Submission & Confirmation

Once the transaction is ready:

It is submitted to Solana (or a mock environment).

The system waits for confirmation.

Network issues trigger retry attempts using exponential backoff (up to 3 retries).

The final WebSocket message is either:

"confirmed" – includes txHash and output amounts

"failed" – includes detailed error information

5. Concurrency Management

Up to 10 orders are processed at the same time.

Additional orders remain in the "pending" queue until a worker frees up.

This setup realistically reflects a backend capable of ~100 orders per minute.

6. Mock Mode Features

Mock mode simulates:

2–5% price variation between Raydium and Meteora.

Artificial delays of 2–3 seconds.

Randomly generated transaction hashes.

This makes it ideal for demonstrations without relying on real RPC endpoints.

7. Full Execution Flow

When the engine is active, users can:

Submit an order through a single HTTP API.

Receive continuous updates over WebSocket.

Let the system automatically choose the best DEX.

Watch the transaction go through building, submission, retries, and confirmation.

Receive a final "confirmed" or "failed" result with complete details.

This flow provides a clean, realistic example of how a production-grade order execution backend operates.