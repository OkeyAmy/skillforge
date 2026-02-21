## SkillForge Local Setup (Frontend + MCP Server)

This guide explains how to run **SkillForge** completely on your local machine:

- Which **environment variables (keys)** you need.
- **Where to get each key**.
- How to run the **Next.js frontend** with `pnpm`.
- How to run the **SkillForge MCP server** locally.
- How to connect your **AI clients (Claude, Gemini CLI, etc.)** to the SkillForge MCP server.

All shell commands are written so they work in PowerShell, macOS, and Linux. On Windows, run them in **PowerShell**.

---

### 1. Prerequisites

- **Node.js**: v18 or higher.
- **Package manager**: `pnpm` (preferred for this project).
  - Install on macOS/Linux:
    - `npm install -g pnpm`
  - Install on Windows (PowerShell):
    - `npm install -g pnpm`
- **Web3 wallet** (for Monad testnet):
  - Metamask, Rabby, or any EVM wallet that can add custom networks.
- (Optional but recommended) **Claude Desktop** or another MCP‑capable client.

---

### 2. Environment Variables – What You Need and How to Get Them

There are two groups of environment variables:

- **Frontend / API (Next.js app)**
- **MCP server (`skillforge-mcp`)**

You can use the same values for overlapping variables (for example, the registry address).

#### 2.1 Frontend / API env vars

Create a file in the repo root (same folder as `package.json`):

- Recommended: `.env.local`

Required variables:

- **`NEXT_PUBLIC_WALLET_CONNECT_PROJECT_ID`**
  - **What it is**: Project ID for WalletConnect / Web3Modal so the dApp can connect to user wallets.
  - **Where to get it**:
    - Go to the WalletConnect (or Web3Modal) dashboard in your browser.
    - Create an account / log in.
    - Create a new **project/app**.
    - In the project settings, you will see a **Project ID** string.
    - Copy that value and use it here:
      - `NEXT_PUBLIC_WALLET_CONNECT_PROJECT_ID=your_walletconnect_project_id`

- **`NEXT_PUBLIC_MONAD_RPC_URL`**
  - **What it is**: The HTTP RPC endpoint for **Monad Testnet**, used by viem and server code (for example `app/api/agent/route.ts`).
  - **Where to get it**:
    - Check the official Monad docs or any RPC provider that supports Monad Testnet.
    - Look for something like `https://<some-provider>/monad-testnet` or similar.
    - Use that URL here:
      - `NEXT_PUBLIC_MONAD_RPC_URL=https://your-monad-testnet-rpc-url`

- **`NEXT_PUBLIC_SKILL_REGISTRY_ADDRESS`**
  - **What it is**: The deployed **SkillRegistry smart contract** address on Monad testnet.
  - **Where to get it**:
    - Look in the project’s contracts config file (for example `app/contracts/config.ts`) or deployment docs; it should contain the registry address.
    - Alternatively, if you deployed the contract yourself, copy the address from your deployment script or block explorer (Monad testnet explorer).
    - Set it like:
      - `NEXT_PUBLIC_SKILL_REGISTRY_ADDRESS=0xYourRegistryAddress`

- **`GEMINI_API_KEY`**
  - **What it is**: API key for **Google Gemini**, used by the `app/api/agent/route.ts` endpoint to execute skills via Gemini.
  - **Where to get it**:
    - Go to Google AI Studio in your browser.
    - Create an account / log in.
    - Create a new API key for Gemini.
    - Copy the key string and use it here:
      - `GEMINI_API_KEY=your_gemini_api_key`
  - **Note**: If this key is missing, the `/api/agent` route will fall back to a simulated response and not call the real Gemini model.

Example `.env.local`:

```bash
NEXT_PUBLIC_WALLET_CONNECT_PROJECT_ID=your_walletconnect_project_id
NEXT_PUBLIC_MONAD_RPC_URL=https://your-monad-testnet-rpc-url
NEXT_PUBLIC_SKILL_REGISTRY_ADDRESS=0xYourRegistryAddress
GEMINI_API_KEY=your_gemini_api_key
```

> **Security:** Never commit `.env.local` to Git and never share your keys or private addresses publicly.

---

#### 2.2 MCP server env vars (`skillforge-mcp/.env`)

The MCP server reads environment variables from a `.env` file in its own folder using `dotenv` (see `skillforge-mcp/src/env.ts`).

Create this file:

- `skillforge-mcp/.env`

Required variables:

- **`MONAD_RPC_URL`**
  - **What it is**: Same Monad Testnet RPC URL as above, but used inside the MCP server.
  - **Where to get it**: Same as `NEXT_PUBLIC_MONAD_RPC_URL` (Monad docs or your RPC provider).
  - Example:
    - `MONAD_RPC_URL=https://your-monad-testnet-rpc-url`

- **`NEXT_PUBLIC_SKILL_REGISTRY_ADDRESS`**
  - **What it is**: Same SkillRegistry contract address as used by the frontend.
  - **Where to get it**: From contract deployment or config file.
  - Example:
    - `NEXT_PUBLIC_SKILL_REGISTRY_ADDRESS=0xYourRegistryAddress`

- **`SKILLFORGE_API_URL`**
  - **What it is**: Base URL where the **SkillForge frontend/API** is reachable.
  - **Where to get it**:
    - When running the frontend locally with `pnpm dev`, it will typically be:
      - `http://localhost:3000`
    - Use that for local development:
      - `SKILLFORGE_API_URL=http://localhost:3000`

- **`GEMINI_API_KEY`**
  - **What it is**: Same Gemini API key as the frontend uses, for the MCP server to execute skills via Gemini if needed.
  - **Where to get it**: Same Google AI Studio process described above.
  - Example:
    - `GEMINI_API_KEY=your_gemini_api_key`

- **`PRIVATE_KEY`**
  - **What it is**: The **private key** of the wallet used by the MCP server for blockchain operations on Monad (for testnet, you can use a dedicated dev wallet).
  - **Where to get it**:
    - In your wallet (Metamask/Rabby, etc.), create a **new account** dedicated to development.
    - Export the **private key** of that testnet account from the wallet UI.
    - Fund it with some testnet MON from a faucet (see Monad docs).
    - Put the exported key into `.env`:
      - `PRIVATE_KEY=0xyourprivatekey` (never share this or commit it).
  - **Security**:
    - Use **testnet-only** accounts.
    - Never paste real mainnet/private production keys here.
    - Do not commit `.env` to GitHub.

Example `skillforge-mcp/.env`:

```bash
MONAD_RPC_URL=https://your-monad-testnet-rpc-url
NEXT_PUBLIC_SKILL_REGISTRY_ADDRESS=0xYourRegistryAddress
SKILLFORGE_API_URL=http://localhost:3000
GEMINI_API_KEY=your_gemini_api_key
PRIVATE_KEY=0xyour_testnet_private_key
```

---

### 3. Running the Frontend (Next.js) with pnpm

From the **repo root** (`/home/okey/Desktop/Projects/SkillForge`):

1. Install dependencies:

   ```bash
   pnpm install
   ```

2. Start the development server:

   ```bash
   pnpm dev
   ```

3. Open the app:

   - Visit `http://localhost:3000` in your browser.

If everything is configured correctly, you should see the SkillForge UI, and blockchain‑related features should be able to reach Monad Testnet using your RPC URL.

---

### 4. Running the MCP Server (`skillforge-mcp`) with pnpm

The MCP server lives in the `skillforge-mcp` subfolder.

1. Change into the MCP folder:

   ```bash
   cd skillforge-mcp
   ```

2. Install dependencies:

   ```bash
   pnpm install
   ```

3. Build the TypeScript project:

   ```bash
   pnpm run build
   ```

   This compiles TypeScript to JavaScript in the `build` folder.

4. Start the MCP server:

   ```bash
   pnpm start
   ```

   This runs `node build/index.js`. Keep this process running in its own terminal window.

> For **SSE mode** (HTTP endpoint instead of stdio), you can adapt the command pattern from `skillforge-mcp/USAGE.md`, for example:
>
> ```bash
> PORT=3001 node build/index.js
> ```
>
> Then your MCP server would be reachable at `http://localhost:3001/sse` (depending on how the server is implemented).

---

### 5. Connecting AI Clients to SkillForge MCP

You have two main options:

1. Use the **hosted SkillForge MCP** (cloud).
2. Use your **local MCP server**.

#### 5.1 Hosted SkillForge MCP (cloud SSE)

Use the snippet from the main `README.md` or `.cursor/skills/use-mcp-tools/SKILL.md`. In your MCP client config (for example `mcp_config.json` for Gemini CLI), add:

```json
{
  "mcpServers": {
    "skillforge": {
      "url": "https://skillforge-mcp.onrender.com/sse"
    }
  }
}
```

This connects your AI client directly to the hosted SkillForge MCP server.

#### 5.2 Local MCP via SSE

If you run your own MCP server with an SSE endpoint (see section 4), configure your MCP client to point at your local URL. For example, if your local MCP server exposes SSE at `http://localhost:3001/sse`:

```json
{
  "mcpServers": {
    "skillforge": {
      "url": "http://localhost:3001/sse"
    }
  }
}
```

#### 5.3 Claude Desktop via stdio bridge

Claude Desktop primarily expects **stdio** MCP servers. To connect your local `skillforge-mcp` server:

1. Make sure `pnpm run build` has produced `build/index.js`.
2. In your Claude Desktop config (for example `claude_desktop_config.json`), add an entry similar to:

```json
{
  "mcpServers": {
    "skillforge": {
      "command": "node",
      "args": [
        "/absolute/path/to/skillforge/skillforge-mcp/build/index.js"
      ]
    }
  }
}
```

If you want to proxy an SSE URL instead, you can use the MCP inspector shim as described in `skillforge-mcp/USAGE.md`, for example:

```json
{
  "mcpServers": {
    "skillforge": {
      "command": "npx",
      "args": [
        "-y",
        "@modelcontextprotocol/inspector",
        "http://localhost:3001/sse"
      ]
    }
  }
}
```

Restart Claude Desktop after editing the config so it picks up the new MCP server.

---

### 6. Full “Everything Running” Checklist

1. **Node & pnpm**
   - Node.js 18+ installed.
   - `pnpm` installed globally.

2. **Frontend env file**
   - Root `.env.local` created with:
     - `NEXT_PUBLIC_WALLET_CONNECT_PROJECT_ID`
     - `NEXT_PUBLIC_MONAD_RPC_URL`
     - `NEXT_PUBLIC_SKILL_REGISTRY_ADDRESS`
     - `GEMINI_API_KEY`

3. **MCP env file**
   - `skillforge-mcp/.env` created with:
     - `MONAD_RPC_URL`
     - `NEXT_PUBLIC_SKILL_REGISTRY_ADDRESS`
     - `SKILLFORGE_API_URL`
     - `GEMINI_API_KEY`
     - `PRIVATE_KEY` (testnet wallet)

4. **Frontend running**
   - In repo root:
     - `pnpm install`
     - `pnpm dev`
   - App available at `http://localhost:3000`.

5. **MCP server running**
   - In `skillforge-mcp/`:
     - `pnpm install`
     - `pnpm run build`
     - `pnpm start` (or `PORT=3001 node build/index.js` for SSE).

6. **AI client configured**
   - For hosted MCP:
     - `url` set to `https://skillforge-mcp.onrender.com/sse`.
   - For local MCP:
     - `url` or `command/args` pointing to your local MCP server (`http://localhost:<PORT>/sse` or `node build/index.js`).

Once all of the above is in place, you can:

- Open the SkillForge UI at `http://localhost:3000`.
- Use your MCP‑aware AI client to **search skills**, **get skill details**, and **execute skills** through the SkillForge marketplace, either via the hosted MCP endpoint or your local MCP server.

