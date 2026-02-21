# SkillForge Technical Documentation

## Table of Contents

1. [System Overview](#1-system-overview)
2. [Architecture](#2-architecture)
3. [Smart Contracts](#3-smart-contracts)
4. [Frontend Application](#4-frontend-application)
5. [MCP Server](#5-mcp-server)
6. [Backend API](#6-backend-api)
7. [Data Models](#7-data-models)
8. [X402 Integration Plan](#8-x402-integration-plan)
9. [Deployment](#9-deployment)

---

## 1. System Overview

### 1.1 Purpose

SkillForge is a decentralized marketplace enabling AI agents to discover, purchase, and execute Model Context Protocol (MCP) skills using HTTP 402 micropayments on Monad blockchain.

### 1.2 Tech Stack Summary

| Layer | Technology | Version |
|-------|------------|---------|
| Frontend | Next.js | 16.1.6 |
| UI Framework | React | 19.2.3 |
| Styling | Tailwind CSS | 4.x |
| Animations | Framer Motion | 12.34.0 |
| Blockchain | Monad Testnet | - |
| Web3 Library | Wagmi | 2.19.5 |
| Blockchain Client | Viem | 2.45.3 |
| Wallet Connect | RainbowKit | 2.2.10 |
| Smart Contracts | Solidity | 0.8.20 |
| MCP SDK | @modelcontextprotocol/sdk | 1.7.0 |
| AI Engine | Google Gemini | 2.5-flash |
| Storage | IPFS (Pinata) | - |
| Payment Protocol | @x402 | 2.3.x |

### 1.3 Project Structure

```
skillforge/
├── app/                          # Next.js App Router
│   ├── api/                      # API Routes
│   │   ├── agent/route.ts        # Skill execution endpoint
│   │   ├── ipfs/route.ts         # IPFS upload endpoint
│   │   └── skills/
│   │       └── execute/route.ts  # Skill execution wrapper
│   ├── components/
│   │   └── Navbar.tsx            # Navigation component
│   ├── dashboard/page.tsx        # Creator dashboard
│   ├── marketplace/page.tsx      # Skill marketplace
│   ├── skills/[slug]/page.tsx    # Individual skill page
│   ├── lib/
│   │   ├── hooks/                # Custom React hooks
│   │   │   ├── useSkills.ts      # Fetch skills from chain
│   │   │   ├── useMySkills.ts    # Fetch user's skills
│   │   │   ├── usePurchaseSkill.ts # Handle skill purchase
│   │   │   ├── useRegisterSkill.ts # Register new skill
│   │   │   └── useWithdraw.ts    # Withdraw earnings
│   │   ├── contracts/            # Contract ABIs
│   │   │   ├── index.ts
│   │   │   ├── SkillRegistryABI.ts
│   │   │   └── SkillPaymentABI.ts
│   │   └── mock-data.ts          # Mock data for dev
│   ├── globals.css
│   ├── layout.tsx                # Root layout with providers
│   └── page.tsx                  # Landing page
│
├── skillforge-mcp/               # MCP Server (separate package)
│   ├── src/
│   │   ├── index.ts              # MCP server entry point
│   │   ├── client/
│   │   │   └── blockchain-skill-client.ts
│   │   ├── utils/
│   │   │   └── logger.ts
│   │   └── env.ts
│   ├── build/                    # Compiled JavaScript
│   ├── package.json
│   └── tsconfig.json
│
├── contracts/                    # Solidity contracts
│   ├── SkillRegistry.sol         # Skill registration
│   └── SkillPayment.sol          # Payment handling
│
├── docs/                         # Documentation
│   ├── X402_INTEGRATION_RESEARCH.md
│   └── MCP_TOOLS_SPEC.md
│
├── RainbowKitSetup.tsx           # Wallet provider setup
├── RainbowWalletConnect.tsx      # Wallet connection component
├── package.json
├── tailwind.config.ts
├── tsconfig.json
└── next.config.ts
```

---

## 2. Architecture

### 2.1 High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           SKILLFORGE ARCHITECTURE                            │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  ┌──────────────────────────────────────────────────────────────────────┐   │
│  │                           AI AGENTS                                   │   │
│  │   Claude Desktop │ Goose │ Custom Agents │ Any MCP-compatible AI     │   │
│  └────────────────────────────────┬─────────────────────────────────────┘   │
│                                   │                                          │
│                                   │ MCP Protocol (SSE)                       │
│                                   ▼                                          │
│  ┌──────────────────────────────────────────────────────────────────────┐   │
│  │                        MCP SERVER                                     │   │
│  │   skillforge-mcp/src/index.ts                                        │   │
│  │   ┌─────────────────────────────────────────────────────────────────┐│   │
│  │   │ Tools: list_skills, get_skill_info, execute_skill_{id}          ││   │
│  │   │ - Syncs skills from blockchain every 5 minutes                  ││   │
│  │   │ - Registers each skill as MCP tool                              ││   │
│  │   └─────────────────────────────────────────────────────────────────┘│   │
│  └────────────────────────────────┬─────────────────────────────────────┘   │
│                                   │                                          │
│                                   │ HTTP REST API                            │
│                                   ▼                                          │
│  ┌──────────────────────────────────────────────────────────────────────┐   │
│  │                        BACKEND (Next.js API)                          │   │
│  │   app/api/                                                            │   │
│  │   ├── agent/route.ts      → Execute skill via Gemini AI              │   │
│  │   ├── ipfs/route.ts       → Upload metadata to Pinata                │   │
│  │   └── skills/execute/route.ts → Wrapper for skill execution          │   │
│  └────────────────────────────────┬─────────────────────────────────────┘   │
│                                   │                                          │
│          ┌────────────────────────┼────────────────────────┐                │
│          │                        │                        │                │
│          ▼                        ▼                        ▼                │
│  ┌───────────────┐      ┌───────────────┐      ┌───────────────┐           │
│  │   MONAD       │      │    IPFS       │      │   GEMINI      │           │
│  │   BLOCKCHAIN  │      │   (Pinata)    │      │   AI API      │           │
│  │               │      │               │      │               │           │
│  │ SkillRegistry │      │ - Metadata    │      │ - Skill       │           │
│  │ SkillPayment  │      │ - Instructions│      │   execution   │           │
│  └───────────────┘      └───────────────┘      └───────────────┘           │
│                                                                              │
│  ┌──────────────────────────────────────────────────────────────────────┐   │
│  │                        FRONTEND (React)                               │   │
│  │   app/                                                                │   │
│  │   ├── marketplace/   → Browse & discover skills                      │   │
│  │   ├── dashboard/     → Register skills, manage earnings              │   │
│  │   └── skills/[slug]/ → View skill details                            │   │
│  │                                                                        │   │
│  │   Web3 Integration: Wagmi + Viem + RainbowKit                         │   │
│  └──────────────────────────────────────────────────────────────────────┘   │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 2.2 Data Flow

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           SKILL REGISTRATION FLOW                            │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  1. Creator fills form in Dashboard                                         │
│     └── app/dashboard/page.tsx                                              │
│                                                                              │
│  2. Upload metadata to IPFS                                                 │
│     └── POST /api/ipfs → Pinata                                             │
│     └── Returns: ipfs://QmHash...                                           │
│                                                                              │
│  3. Register skill on blockchain                                            │
│     └── useRegisterSkill hook → SkillRegistry.registerSkill()               │
│     └── Transaction on Monad testnet                                        │
│                                                                              │
│  4. Skill stored in contract                                                │
│     └── skills[skillId] = { creator, price, metadataURI, isActive }         │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│                           SKILL EXECUTION FLOW                               │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  1. AI Agent calls MCP tool                                                 │
│     └── execute_skill_42({ input: "..." })                                  │
│                                                                              │
│  2. MCP Server processes request                                            │
│     └── skillforge-mcp/src/index.ts                                         │
│     └── POST to /api/agent                                                  │
│                                                                              │
│  3. Backend fetches skill metadata                                          │
│     └── /api/agent/route.ts                                                 │
│     └── Read from SkillRegistry contract                                    │
│     └── Fetch metadata from IPFS                                            │
│                                                                              │
│  4. Execute skill with AI                                                   │
│     └── Gemini API with skill instructions                                  │
│     └── Return result to caller                                             │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Smart Contracts

### 3.1 SkillRegistry.sol

**Location**: `contracts/SkillRegistry.sol`

**Purpose**: Manages skill registration, metadata, and creator ownership.

#### Struct Definition

```solidity
struct Skill {
    uint256 skillId;         // Auto-generated unique identifier
    address creator;         // Skill creator/owner
    uint256 pricePerUse;     // Price in wei
    string metadataURI;      // IPFS URI for metadata
    bool isActive;           // Can be toggled on/off
    uint256 totalCalls;      // Counter for analytics
    uint256 createdAt;       // Timestamp
}
```

#### State Variables

```solidity
uint256 public nextSkillId = 1;
mapping(uint256 => Skill) public skills;
mapping(address => uint256[]) public creatorSkills;
uint256[] public allSkillIds;
```

#### Key Functions

| Function | Access | Description |
|----------|--------|-------------|
| `registerSkill(pricePerUse, metadataURI)` | Public | Register new skill, returns skillId |
| `getSkill(skillId)` | View | Get skill details |
| `getAllSkills()` | View | Get all skills array |
| `getSkillsPaginated(offset, limit)` | View | Paginated skill fetch |
| `getSkillsByCreator(creator)` | View | Get creator's skills |
| `updateSkill(skillId, newPrice, newMetadataURI)` | Creator only | Update skill details |
| `activateSkill(skillId)` | Creator only | Activate skill |
| `deactivateSkill(skillId)` | Creator only | Deactivate skill |
| `recordExecution(skillId)` | Public | Increment call counter |
| `pause() / unpause()` | Owner only | Emergency controls |

#### Events

```solidity
event SkillRegistered(uint256 indexed skillId, address indexed creator, uint256 pricePerUse, string metadataURI);
event SkillUpdated(uint256 indexed skillId, uint256 newPrice, string newMetadataURI);
event SkillStatusChanged(uint256 indexed skillId, bool isActive);
event SkillExecuted(uint256 indexed skillId, address indexed user);
event EmergencyPause(address indexed by, string reason, uint256 timestamp);
```

#### Deployed Address

```
Testnet: 0xB06F47Adb08548b192E6C2345EC8A5F76839D2B9
```

### 3.2 SkillPayment.sol

**Location**: `contracts/SkillPayment.sol`

**Purpose**: Handles micropayments, escrow, and settlement for skill executions.

#### Struct Definition

```solidity
struct Transaction {
    uint256 skillId;
    address buyer;
    address creator;
    uint256 amount;
    uint256 timestamp;
    TransactionStatus status;
    string resultURI;
}

enum TransactionStatus {
    Pending,
    Completed,
    Refunded,
    Failed
}
```

#### State Variables

```solidity
SkillRegistry public immutable skillRegistry;
mapping(bytes32 => Transaction) public transactions;
mapping(address => uint256) public creatorBalances;
mapping(address => bytes32[]) public userTransactions;
uint256 public platformFeePercent = 5;
address public platformWallet;
uint256 public totalTransactions;
```

#### Key Functions

| Function | Access | Description |
|----------|--------|-------------|
| `purchaseSkill(skillId)` | Public payable | Pay for skill, creates transaction |
| `completeTransaction(transactionId, resultURI)` | Platform only | Mark completed, release funds |
| `refundTransaction(transactionId, reason)` | Platform only | Refund to buyer |
| `withdrawEarnings()` | Public | Creator withdraws balance |
| `getTransaction(transactionId)` | View | Get transaction details |
| `getUserTransactions(user)` | View | User's transaction history |
| `updatePlatformFee(newFeePercent)` | Platform only | Update fee (max 20%) |

#### Payment Flow

```
1. Buyer calls purchaseSkill(skillId) with MON
   └── Transaction created in PENDING state
   └── Funds held in contract (escrow)

2. Skill executes
   └── Platform calls completeTransaction() 
   └── 95% to creator balance
   └── 5% to platform wallet

3. Creator withdraws
   └── Creator calls withdrawEarnings()
   └── Receives accumulated balance
```

#### Deployed Address

```
Testnet: 0xfb28ccaf837a428Fac0dCa7192b78bc199FDa06d
```

### 3.3 Proposed: AccessControl.sol

**Status**: NOT YET IMPLEMENTED

**Purpose**: Track skill purchases for X402 payment gating.

```solidity
// Proposed implementation
contract AccessControl {
    struct Purchase {
        uint256 skillId;
        address buyer;
        uint256 pricePaid;
        uint256 purchasedAt;
        uint256 executionCount;
        bool exists;
    }
    
    mapping(uint256 => mapping(address => Purchase)) public purchases;
    mapping(address => uint256[]) public userPurchases;
    
    function recordPurchase(uint256 skillId, address buyer) external;
    function hasPurchased(uint256 skillId, address buyer) external view returns (bool);
    function recordExecution(uint256 skillId, address buyer) external;
}
```

---

## 4. Frontend Application

### 4.1 Pages

#### Landing Page (`app/page.tsx`)

Hero section with marketplace introduction and CTA.

#### Marketplace (`app/marketplace/page.tsx`)

```typescript
// Key features:
// - Fetches skills from blockchain using useSkills hook
// - Filters by category, search
// - Displays skill cards with: name, description, price, creator, stats
// - Currently: Purchase button disabled (redirects to MCP setup)

// State management:
const [searchQuery, setSearchQuery] = useState("");
const [activeCategory, setActiveCategory] = useState("All");
const [purchasingSkillId, setPurchasingSkillId] = useState<number | null>(null);
const [executionStatus, setExecutionStatus] = useState<{...} | null>(null);

// Hooks used:
const { skills, isLoading, error } = useSkills();
const { purchaseSkill, hash, isPending, isSuccess } = usePurchaseSkill();
```

#### Dashboard (`app/dashboard/page.tsx`)

```typescript
// Tabs: overview | skills | earnings | settings

// Overview tab:
// - Stats cards: Total Earnings, Registered Skills, Active Skills
// - Quick actions: Register skill, Withdraw

// Skills tab:
// - List of user's registered skills
// - Register new skill form

// Earnings tab:
// - Available balance display
// - Withdraw button

// Hooks used:
const { skills: mySkills, isLoading } = useMySkills();
const { balance, withdraw, isPending } = useWithdraw();
const { registerSkill, isPending, isSuccess } = useRegisterSkill();
```

### 4.2 Custom Hooks

#### useSkills (`app/lib/hooks/useSkills.ts`)

```typescript
export function useSkills() {
  // Fetches all skills from SkillRegistry.getAllSkills()
  // Resolves metadata from IPFS for each skill
  // Returns enriched skills with: name, description, category, tags
  
  return {
    skills: SkillWithMetadata[],
    isLoading: boolean,
    error: Error | null,
    refetch: () => void,
  };
}

interface SkillWithMetadata {
  skillId: bigint;
  name: string;
  description: string;
  category: string;
  creator: string;
  pricePerUse: bigint;
  isActive: boolean;
  totalCalls: bigint;
  metadataURI: string;
  image?: string;
  tags: string[];
  fullDescription?: string;
}
```

#### useRegisterSkill (`app/lib/hooks/useRegisterSkill.ts`)

```typescript
export function useRegisterSkill() {
  // 1. Upload metadata to IPFS via /api/ipfs
  // 2. Call SkillRegistry.registerSkill(price, ipfsUrl)
  
  return {
    registerSkill: (price: string, metadataURI: string) => Promise<void>,
    isPending: boolean,
    isSuccess: boolean,
    hash: string | null,
    error: Error | null,
  };
}
```

#### usePurchaseSkill (`app/lib/hooks/usePurchaseSkill.ts`)

```typescript
export function usePurchaseSkill() {
  // Calls SkillPayment.purchaseSkill(skillId) with MON value
  // Extracts transactionId from event logs
  
  return {
    purchaseSkill: (skillId: number, price: bigint) => Promise<void>,
    hash: string | null,
    transactionId: string | null,
    isPending: boolean,
    isSuccess: boolean,
    error: Error | null,
  };
}
```

#### useWithdraw (`app/lib/hooks/useWithdraw.ts`)

```typescript
export function useWithdraw() {
  // Reads creator balance from SkillPayment contract
  // Calls withdrawEarnings() to transfer to wallet
  
  return {
    balance: bigint,
    balanceFormatted: string,
    withdraw: () => Promise<void>,
    isPending: boolean,
    isSuccess: boolean,
  };
}
```

### 4.3 Contract Integration

#### SkillRegistryABI (`app/lib/contracts/SkillRegistryABI.ts`)

```typescript
export const SkillRegistryABI = {
  contractAddress: "0xB06F47Adb08548b192E6C2345EC8A5F76839D2B9",
  abi: [
    // Full ABI with all functions, events, errors
    // Key functions: registerSkill, getSkill, getAllSkills, updateSkill
  ]
};
```

#### Usage with Wagmi

```typescript
import { useReadContract, useWriteContract } from 'wagmi';

// Reading
const { data } = useReadContract({
  address: SkillRegistryABI.contractAddress,
  abi: SkillRegistryABI.abi,
  functionName: 'getAllSkills',
});

// Writing
const { writeContract } = useWriteContract();
await writeContract({
  address: SkillRegistryABI.contractAddress,
  abi: SkillRegistryABI.abi,
  functionName: 'registerSkill',
  args: [pricePerUse, metadataURI],
});
```

### 4.4 Web3 Provider Setup

**Location**: `RainbowKitSetup.tsx`

```typescript
import { getDefaultConfig, RainbowKitProvider } from '@rainbow-me/rainbowkit';
import { WagmiProvider } from 'wagmi';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { monadTestnet } from 'wagmi/chains';

const config = getDefaultConfig({
  appName: 'SkillForge',
  projectId: process.env.NEXT_PUBLIC_WALLET_CONNECT_PROJECT_ID,
  chains: [monadTestnet],
  ssr: true,
});

// In layout.tsx:
<WagmiProvider config={config}>
  <QueryClientProvider client={queryClient}>
    <RainbowKitProvider>
      {children}
    </RainbowKitProvider>
  </QueryClientProvider>
</WagmiProvider>
```

---

## 5. MCP Server

### 5.1 Overview

**Location**: `skillforge-mcp/`

The MCP (Model Context Protocol) server exposes SkillForge skills as tools that AI agents can call.

### 5.2 Entry Point (`skillforge-mcp/src/index.ts`)

```typescript
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { SSEServerTransport } from "@modelcontextprotocol/sdk/server/sse.js";

const server = new McpServer({
  name: "skillforge-mcp",
  version: "1.0.0",
});

// Dynamic tool registration
async function syncSkills() {
  const currentSkills = await blockchainSkillClient.listSkills();
  
  for (const skill of currentSkills) {
    const toolName = skill.name.toLowerCase().replace(/\s+/g, "-");
    
    server.tool(
      toolName,
      `${skill.description}\n(SkillForge ID: ${skill.skillId})`,
      { input: z.string() },
      async ({ input }) => {
        const response = await axios.post(`${apiUrl}/api/agent`, {
          skillId: Number(skill.skillId),
          input,
          buyer: blockchainSkillClient.getAccountAddress(),
        });
        return { content: [{ type: "text", text: JSON.stringify(result) }] };
      }
    );
  }
}

// SSE Server
app.get("/sse", async (req, res) => {
  const transport = new SSEServerTransport("/message", res);
  await server.connect(transport);
});

// Sync every 5 minutes
setInterval(syncSkills, 5 * 60 * 1000);
```

### 5.3 Blockchain Client (`skillforge-mcp/src/client/blockchain-skill-client.ts`)

```typescript
export class BlockchainSkillClient {
  private publicClient;
  private walletClient;
  private account: Account;
  
  constructor(
    registryAddress: string,
    paymentAddress: string,
    rpcUrl: string,
    privateKey: string,
  ) {
    this.account = privateKeyToAccount(privateKey);
    this.publicClient = createPublicClient({
      chain: monadTestnet,
      transport: http(rpcUrl),
    });
    this.walletClient = createWalletClient({
      account: this.account,
      chain: monadTestnet,
      transport: http(rpcUrl),
    });
  }
  
  async listSkills(): Promise<SkillWithMetadata[]> {
    const rawSkills = await this.publicClient.readContract({
      address: this.registryAddress,
      abi: SKILL_REGISTRY_ABI,
      functionName: "getAllSkills",
    });
    
    // Enrich with IPFS metadata
    const skillsWithMetadata = await Promise.all(
      rawSkills.map(skill => this.enrichSkillWithMetadata(skill))
    );
    
    return skillsWithMetadata.filter(s => s.isActive);
  }
  
  private async enrichSkillWithMetadata(rawSkill: any): Promise<SkillWithMetadata> {
    // Fetch metadata from IPFS gateways
    // Returns: { skillId, creator, pricePerUse, name, description, ... }
  }
  
  async purchaseSkill(skillId: bigint, price: bigint): Promise<string> {
    const hash = await this.walletClient.writeContract({
      address: this.paymentAddress,
      abi: SKILL_PAYMENT_ABI,
      functionName: "purchaseSkill",
      args: [skillId],
      value: price,
    });
    return hash;
  }
}
```

### 5.4 Configuration

**MCP Config for Claude Desktop**:

```json
{
  "mcpServers": {
    "skillforge": {
      "url": "https://skillforge-mcp.onrender.com/sse"
    }
  }
}
```

### 5.5 Environment Variables

```bash
# skillforge-mcp/.env
NEXT_PUBLIC_SKILL_REGISTRY_ADDRESS=0xB06F47...
NEXT_PUBLIC_PAYMENT_CONTRACT_ADDRESS=0xfb28cc...
MONAD_RPC_URL=https://testnet-rpc.monad.xyz
PRIVATE_KEY=0x...
SKILLFORGE_API_URL=https://skillforge.xyz
PORT=3001
```

---

## 6. Backend API

### 6.1 Agent Endpoint (`app/api/agent/route.ts`)

**Purpose**: Execute skills using Gemini AI.

```typescript
export async function POST(req: NextRequest) {
  const { skillId, buyer, transactionId, input } = await req.json();
  
  // 1. Fetch skill from blockchain
  const publicClient = createPublicClient({
    chain: monadTestnet,
    transport: http(process.env.NEXT_PUBLIC_MONAD_RPC_URL),
  });
  
  const skillData = await publicClient.readContract({
    address: registryAddress,
    abi: REGISTRY_ABI,
    functionName: 'getSkill',
    args: [BigInt(skillId)],
  });
  
  // 2. Fetch instructions from IPFS
  const metadataURI = skillData.metadataURI;
  const ipfsUrl = metadataURI.replace('ipfs://', 'https://ipfs.io/ipfs/');
  const metadata = await fetch(ipfsUrl).then(r => r.json());
  
  // 3. Execute with Gemini
  const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
  const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });
  
  const prompt = `
    You are an AI Agent execution engine for SkillForge.
    SKILL DESCRIPTION: "${metadata.description}"
    USER INPUT: "${input}"
    Perform the skill exactly as described.
  `;
  
  const result = await model.generateContent(prompt);
  const output = result.response.text();
  
  return NextResponse.json({
    success: true,
    message: `Skill #${skillId} executed`,
    data: {
      output,
      timestamp: new Date().toISOString(),
    }
  });
}
```

### 6.2 IPFS Endpoint (`app/api/ipfs/route.ts`)

**Purpose**: Upload metadata to Pinata.

```typescript
export async function POST(req: NextRequest) {
  const body = await req.json();
  const { name, description, category, tags } = body;
  
  const metadata = { name, description, category, tags };
  
  const response = await fetch('https://api.pinata.cloud/pinning/pinJSONToIPFS', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'pinata_api_key': process.env.PINATA_API_KEY,
      'pinata_secret_api_key': process.env.PINATA_SECRET_API_KEY,
    },
    body: JSON.stringify(metadata),
  });
  
  const { IpfsHash } = await response.json();
  
  return NextResponse.json({
    ipfsUrl: `ipfs://${IpfsHash}`,
    gatewayUrl: `https://gateway.pinata.cloud/ipfs/${IpfsHash}`,
  });
}
```

### 6.3 Execute Endpoint (`app/api/skills/execute/route.ts`)

**Purpose**: Wrapper for skill execution after purchase.

```typescript
export async function POST(req: NextRequest) {
  const { skillId, buyer, transactionId } = await req.json();
  
  // Call agent API
  const agentResponse = await fetch(`${req.nextUrl.origin}/api/agent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      skillId,
      buyer,
      transactionId,
    }),
  });
  
  return NextResponse.json(await agentResponse.json());
}
```

---

## 7. Data Models

### 7.1 On-Chain Data

#### Skill (SkillRegistry.sol)

```typescript
interface OnChainSkill {
  skillId: bigint;
  creator: `0x${string}`;
  pricePerUse: bigint;
  metadataURI: string;
  isActive: boolean;
  totalCalls: bigint;
  createdAt: bigint;
}
```

#### Transaction (SkillPayment.sol)

```typescript
interface Transaction {
  skillId: bigint;
  buyer: `0x${string}`;
  creator: `0x${string}`;
  amount: bigint;
  timestamp: bigint;
  status: 0 | 1 | 2 | 3; // Pending | Completed | Refunded | Failed
  resultURI: string;
}
```

### 7.2 IPFS Metadata

#### Public Metadata (Current)

```json
{
  "name": "PDF Research Pro",
  "description": "Analyzes PDFs and extracts insights",
  "category": "Analysis",
  "tags": ["PDF", "Research", "NLP"],
  "fullDescription": "Detailed description...",
  "image": "ipfs://QmImage..."
}
```

#### Proposed: Separated Metadata (X402)

```json
// PUBLIC (visible to all)
{
  "name": "PDF Research Pro",
  "description": "Analyzes PDFs and extracts insights",
  "category": "Analysis",
  "tags": ["PDF", "Research"],
  "pricing": {
    "model": "PAY_PER_USE",
    "pricePerUse": "50000000000000000"
  }
}

// PRIVATE (encrypted, for purchasers only)
{
  "instructions": "You are a PDF analysis expert...",
  "inputSchema": { ... },
  "outputSchema": { ... },
  "examples": [ ... ]
}
```

### 7.3 Frontend Types

```typescript
// app/lib/hooks/useSkills.ts
interface SkillWithMetadata {
  skillId: bigint;
  name: string;
  description: string;
  category: string;
  creator: string;
  pricePerUse: bigint;
  isActive: boolean;
  totalCalls: bigint;
  metadataURI: string;
  image?: string;
  tags: string[];
  fullDescription?: string;
}
```

---

## 8. X402 Integration Plan

### 8.1 Pricing Models

SkillForge will support **two pricing models**:

| Model | Payment | Access |
|-------|---------|--------|
| PAY_PER_USE | Each execution | Per use |
| LIFETIME_ACCESS | One-time | Forever |

### 8.2 Required Changes

#### Smart Contracts

1. **Modify SkillRegistry.sol**

```solidity
enum PricingModel {
    PAY_PER_USE,
    LIFETIME_ACCESS
}

struct Skill {
    // ... existing fields
    PricingModel pricingModel;
    uint256 lifetimePrice;  // For LIFETIME_ACCESS
}

function registerSkill(
    uint256 pricePerUse,
    string memory metadataURI,
    PricingModel pricingModel,
    uint256 lifetimePrice
) external returns (uint256);
```

2. **Create AccessControl.sol**

```solidity
contract AccessControl {
    mapping(uint256 => mapping(address => bool)) public hasLifetimeAccess;
    
    function grantLifetimeAccess(uint256 skillId, address buyer) external;
    function hasAccess(uint256 skillId, address buyer) external view returns (bool);
}
```

#### MCP Server

1. **Implement Payment Verification**

```typescript
async function executeSkill(skillId: number, input: any, buyer: string) {
  const skill = await getSkill(skillId);
  
  if (skill.pricingModel === 'PAY_PER_USE') {
    // Process payment for each execution
    await processPayment(skillId, skill.pricePerUse, buyer);
  } else if (skill.pricingModel === 'LIFETIME_ACCESS') {
    // Check if already purchased
    const hasAccess = await accessControl.hasAccess(skillId, buyer);
    if (!hasAccess) {
      return create402Response(skill);
    }
  }
  
  // Execute skill
  return await executeSkillInternal(skillId, input);
}
```

2. **Return 402 for Unpurchased Skills**

```typescript
function create402Response(skill: Skill) {
  return {
    isError: true,
    statusCode: 402,
    content: [{
      type: "text",
      text: `PAYMENT REQUIRED. ${skill.name} costs ${skill.price}. Use purchase_skill(${skill.id}) to buy.`
    }],
  };
}
```

#### Backend

1. **Add Payment Middleware**

```typescript
// middleware.ts
import { x402Middleware } from '@x402/next';

export async function middleware(request: Request) {
  if (request.url.includes('/api/agent')) {
    return x402Middleware({
      request,
      getPrice: async (skillId) => {
        const skill = await getSkillFromChain(skillId);
        return { amount: skill.pricePerUse, recipient: skill.creator };
      },
      verifyPurchase: async (skillId, buyer) => {
        return await accessControl.hasAccess(skillId, buyer);
      },
    });
  }
}
```

### 8.3 Implementation Phases

| Phase | Tasks | Duration |
|-------|-------|----------|
| 1 | Deploy AccessControl contract | Week 1 |
| 2 | Update SkillRegistry with pricing models | Week 1-2 |
| 3 | Implement MCP payment verification | Week 2-3 |
| 4 | Add X402 middleware to backend | Week 3-4 |
| 5 | Update frontend for purchase flow | Week 4-5 |
| 6 | Testing & security audit | Week 5-6 |

---

## 9. Deployment

### 9.1 Current Deployments

| Component | Environment | URL/Address |
|-----------|-------------|-------------|
| SkillRegistry | Monad Testnet | `0xB06F47Adb08548b192E6C2345EC8A5F76839D2B9` |
| SkillPayment | Monad Testnet | `0xfb28ccaf837a428Fac0dCa7192b78bc199FDa06d` |
| MCP Server | Render | `https://skillforge-mcp.onrender.com/sse` |
| Frontend | Local | `http://localhost:3000` |

### 9.2 Environment Variables

```bash
# Frontend (.env.local)
NEXT_PUBLIC_WALLET_CONNECT_PROJECT_ID=...
NEXT_PUBLIC_SKILL_REGISTRY_ADDRESS=0xB06F47Adb08548b192E6C2345EC8A5F76839D2B9
NEXT_PUBLIC_PAYMENT_CONTRACT_ADDRESS=0xfb28ccaf837a428Fac0dCa7192b78bc199FDa06d
NEXT_PUBLIC_MONAD_RPC_URL=https://testnet-rpc.monad.xyz
PINATA_API_KEY=...
PINATA_SECRET_API_KEY=...
PINATA_JWT=...
GEMINI_API_KEY=...

# MCP Server (.env)
NEXT_PUBLIC_SKILL_REGISTRY_ADDRESS=...
NEXT_PUBLIC_PAYMENT_CONTRACT_ADDRESS=...
MONAD_RPC_URL=...
PRIVATE_KEY=...
SKILLFORGE_API_URL=...
PORT=3001
```

### 9.3 Build Commands

```bash
# Frontend
pnpm install
pnpm dev      # Development
pnpm build    # Production build
pnpm start    # Start production server

# MCP Server
cd skillforge-mcp
pnpm install
pnpm build    # TypeScript compilation
pnpm start    # Run server
```

---

## Appendix A: Contract ABIs

### SkillRegistry ABI (Partial)

```typescript
[
  {
    "inputs": [{ "name": "pricePerUse", "type": "uint256" }, { "name": "metadataURI", "type": "string" }],
    "name": "registerSkill",
    "outputs": [{ "name": "", "type": "uint256" }],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "getAllSkills",
    "outputs": [{ "components": [...], "name": "", "type": "tuple[]" }],
    "stateMutability": "view",
    "type": "function"
  },
  // ... see app/lib/contracts/SkillRegistryABI.ts for full ABI
]
```

### SkillPayment ABI (Partial)

```typescript
[
  {
    "inputs": [{ "name": "skillId", "type": "uint256" }],
    "name": "purchaseSkill",
    "outputs": [{ "name": "", "type": "bytes32" }],
    "stateMutability": "payable",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "withdrawEarnings",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  // ... see app/lib/contracts/SkillPaymentABI.ts for full ABI
]
```

---

*Document Version: 1.0*
*Last Updated: February 2026*