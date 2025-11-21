---
description: Run and test the Solana DEX backend project
---

# Run and Test Project

This workflow guides you through starting the infrastructure, running the server, and testing the API.

## 1. Start Infrastructure
Ensure Docker is running and start the database and Redis containers.

```bash
docker-compose up -d
```

**Expected Output**: Containers for `postgres` and `redis` should be running on ports `5433` and `6380` respectively.

---

## 2. Verify Environment Variables
Ensure you have a `.env` file with the following content:

```env
DATABASE_URL="postgresql://postgres:Prachi@1234@localhost:5433/dex_db?schema=public"
REDIS_HOST="localhost"
REDIS_PORT=6380
PORT=3000
```

---

## 3. Generate Prisma Client (First Time Setup)
If this is your first time or you've changed the schema, generate the Prisma client:

```bash
npx prisma generate --schema=src\db\schema.prisma
```

---

## 4. Sync Database Schema
Push the Prisma schema to your database:

```bash
npx prisma db push --schema=src\db\schema.prisma
```

**Note**: This creates/updates tables without migrations. For production, use `npx prisma migrate dev --name init`.

---

## 5. Start Development Server
Start the development server:

```bash
npm run dev
```

**Expected Output**:
```
Server running on port 3000
Worker orderQueue started
```

---

## 6. Test the API

### Option A: Execute Order via HTTP POST

**Using curl (Git Bash/WSL):**
```bash
curl -X POST http://localhost:3000/api/orders/execute \
  -H "Content-Type: application/json" \
  -d "{\"inputMint\": \"SOL\", \"outputMint\": \"USDC\", \"amount\": 1.0, \"side\": \"buy\"}"
```

**Using PowerShell:**
```powershell
Invoke-RestMethod -Uri "http://localhost:3000/api/orders/execute" `
  -Method Post `
  -ContentType "application/json" `
  -Body '{"inputMint": "SOL", "outputMint": "USDC", "amount": 1.0, "side": "buy"}'
```

**Expected Response**:
```json
{
  "orderId": "uuid-here",
  "status": "pending"
}
```

---

### Option B: Execute Order via WebSocket (Real-time Updates)

**Using a WebSocket client (e.g., Postman, wscat, or browser):**

1. **Connect to WebSocket endpoint:**
   ```
   ws://localhost:3000/api/orders/execute
   ```

2. **Send order payload as first message:**
   ```json
   {
     "inputMint": "SOL",
     "outputMint": "USDC",
     "amount": 1.0,
     "side": "buy"
   }
   ```

3. **Receive real-time updates:**
   ```json
   { "status": "pending", "orderId": "..." }
   { "status": "routing" }
   { "status": "building", "route": { "dex": "Raydium", "price": 150.25 } }
   { "status": "submitted", "txHash": "mock-tx-hash-..." }
   { "status": "confirmed", "txHash": "mock-tx-hash-..." }
   ```

---

## 7. Verify Order in Database

Check the database to see stored orders:

```bash
npx prisma studio --schema=src\db\schema.prisma
```

This opens a web interface at `http://localhost:5555` where you can browse the `UserOrder` and `ExecutionLog` tables.

---

## 8. Stop Infrastructure

When done testing, stop the Docker containers:

```bash
docker-compose down
```

To also remove volumes (clears all data):
```bash
docker-compose down -v
```

---

## Troubleshooting

### Issue: "Prisma Client did not initialize"
**Solution**: Run `npx prisma generate --schema=src\db\schema.prisma`

### Issue: "Cannot connect to database"
**Solution**: 
- Ensure Docker containers are running: `docker ps`
- Check if port 5433 is available: `netstat -ano | findstr :5433`
- Verify `.env` DATABASE_URL matches docker-compose.yml settings

### Issue: "Cannot connect to Redis"
**Solution**:
- Ensure Redis container is running: `docker ps`
- Check if port 6380 is available: `netstat -ano | findstr :6380`
- Verify `.env` REDIS_PORT matches docker-compose.yml settings

### Issue: Server crashes on startup
**Solution**: Check the terminal output for specific errors. Common issues:
- Missing dependencies: Run `npm install`
- Port 3000 already in use: Change `PORT` in `.env`
- TypeScript errors: Run `npm run build` to see compilation errors
