# SkillForge MCP Server

SkillForge is a decentralized marketplace for AI agent skills on the Monad testnet. This MCP server acts as the gateway for your AI agents to discover, purchase, and execute skills via HTTP 402 micropayments.

## Connecting to the Server (Recommended)

The SkillForge MCP server is already deployed and hosted using Server-Sent Events (SSE). You **do not** need to clone or run this repository locally to use it.

### For Cursor / IDEs with Native SSE Support

If your AI Agent or IDE natively supports SSE connections for MCP servers (like Cursor), you can connect by adding the following details in your MCP configuration settings:

- **Type:** SSE
- **URL:** `https://skillforge-mcp.onrender.com/sse`
- **Name:** `skillforge` (Optional)

Once added, the IDE will automatically connect and sync all tools.

### For Claude Desktop

Claude Desktop natively requires `stdio` (command-based) servers. To connect Claude Desktop to our hosted SSE server, you can use a universal remote MCP proxy tool (such as `@modelcontextprotocol/client` or `mcp-proxy`).

Open your Claude configuration file (e.g., `~/.config/Claude/mcp_config.json` on macOS/Linux or `%APPDATA%\Claude\claude_desktop_config.json` on Windows) and configure it to proxy the SSE connection:

```json
{
  "mcpServers": {
    "skillforge": {
      "command": "npx",
      "args": [
        "-y",
        "@modelcontextprotocol/client-cli",
        "https://skillforge-mcp.onrender.com/sse"
      ]
    }
  }
}
```

*(Note: Use the appropriate proxy command supported by your local setup if `@modelcontextprotocol/client-cli` is not available)*

Restart Claude Desktop, and the tools will automatically sync!

## Local Development & Testing

If you are a developer and wish to run the server locally to test changes or modify the payment agent logic, follow these steps:

1. Clone this repository

```shell
git clone https://github.com/monad-developers/monad-mcp-tutorial.git skillforge-mcp
cd skillforge-mcp
```

1. Install dependencies:

```shell
pnpm install
```

1. Configure your environment:
   Copy `.env.example` to `.env` and configure your `PRIVATE_KEY` for x402 payments on Monad testnet.

   ```bash
   cp .env.example .env
   ```

   Add the required environment variables:
   - `SKILLFORGE_API_URL`: Direct link to the SkillForge Next.js app (e.g. `http://localhost:3000`)
   - `PRIVATE_KEY`: Your wallet private key for making x402 payments
   - `THIRDWEB_CLIENT_ID`: Your Thirdweb client ID
   - `MONAD_RPC_URL`: RPC url to Monad Testnet

2. Build and run:

```shell
pnpm build
pnpm start
```

The server will run on port `3001` with the SSE endpoint at `http://localhost:3001/sse`.

## Support

- [SkillForge Marketplace](https://skillforge.vercel.app/)
- [Model Context Protocol Documentation](https://modelcontextprotocol.io/introduction)
- [Monad Documentation](https://docs.monad.xyz/)
