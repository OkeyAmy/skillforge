# SkillForge X402 Integration Research & Specification

## Executive Summary

This document outlines the comprehensive research and technical specification for integrating **x402 payment protocol** into SkillForge, transforming it into a monetized marketplace where AI agents can discover, purchase, and execute skills using HTTP 402 micropayments on Monad blockchain.

### Pricing Model Decision

After evaluating multiple monetization approaches, SkillForge will implement a **dual pricing model** with creator choice:

| Model | Payment | Access Duration | Best For |
|-------|---------|-----------------|----------|
| **Pay-per-use** (Default) | Each execution | Per use | High-frequency utility skills |
| **Lifetime Access** | One-time | Forever | Specialized, expensive skills |

**Why Pay-per-use as default?**
- ✅ Low barrier for AI agents to try new skills
- ✅ Continuous creator income = maintained quality
- ✅ Fair pricing - pay for value received
- ✅ Matches successful API marketplace models (RapidAPI, Stripe, AWS)
- ✅ Skills remain owned by creator (not transferred to buyer)

**Why NOT Subscription or Freemium?**
- ❌ Subscription adds recurring complexity
- ❌ Freemium complicates the payment flow
- ❌ Two models keep the system simple and predictable

---

## Table of Contents

1. [Current Codebase Analysis](#1-current-codebase-analysis)
2. [X402 Protocol Overview](#2-x402-protocol-overview)
3. [Proposed Architecture](#3-proposed-architecture)
4. [User Flows](#4-user-flows)
5. [MCP Tool Specification](#5-mcp-tool-specification)
6. [Smart Contract Enhancements](#6-smart-contract-enhancements)
7. [API Endpoints](#7-api-endpoints)
8. [Implementation Roadmap](#8-implementation-roadmap)
9. [Security Considerations](#9-security-considerations)

---

## 1. Current Codebase Analysis

### 1.1 Technology Stack

| Component | Technology |
|-----------|------------|
| Frontend | Next.js 16 (App Router), React 19 |
| Styling | Tailwind CSS v4, Framer Motion |
| Blockchain | Monad Testnet |
| Web3 | Wagmi v2, Viem, RainbowKit |
| Storage | IPFS via Pinata |
| MCP Server | Express + @modelcontextprotocol/sdk |
| AI Engine | Google Gemini API |
| Payment Protocol | @x402/core, @x402/evm, @x402/next |

### 1.2 Current Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        SKILLFORGE ARCHITECTURE                   │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌──────────────┐    ┌──────────────┐    ┌──────────────┐       │
│  │   Frontend   │    │  MCP Server  │    │   Backend    │       │
│  │  (Next.js)   │    │  (Express)   │    │   (API)      │       │
│  ├──────────────┤    ├──────────────┤    ├──────────────┤       │
│  │ - Marketplace│    │ - SSE Conn   │    │ - /api/agent │       │
│  │ - Dashboard  │    │ - Tool Reg   │    │ - /api/ipfs  │       │
│  │ - Wallet Conn│    │ - Skill Sync │    │ - /api/skills│       │
│  └──────┬───────┘    └──────┬───────┘    └──────┬───────┘       │
│         │                   │                    │               │
│         └───────────────────┼────────────────────┘               │
│                             │                                    │
│                    ┌────────▼────────┐                          │
│                    │   Monad Chain   │                          │
│                    ├─────────────────┤                          │
│                    │ SkillRegistry   │                          │
│                    │ SkillPayment    │                          │
│                    └─────────────────┘                          │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘
```

### 1.3 Current Smart Contracts

#### SkillRegistry.sol
- **Purpose**: Manages skill registration and metadata
- **Key Functions**:
  - `registerSkill(pricePerUse, metadataURI)` - Register new skill
  - `getSkill(skillId)` - Get skill details
  - `getAllSkills()` - List all skills
  - `updateSkill()` - Update skill price/metadata
  - `activateSkill()/deactivateSkill()` - Toggle skill status
- **State**: skillId → Skill struct mapping

#### SkillPayment.sol
- **Purpose**: Handles payments and escrow
- **Key Functions**:
  - `purchaseSkill(skillId)` - Pay and initiate skill execution
  - `completeTransaction()` - Mark complete, release to creator
  - `refundTransaction()` - Refund failed execution
  - `withdrawEarnings()` - Creators withdraw balance
- **State**: Transaction tracking, creator balances

### 1.4 Current MCP Implementation

**Location**: `skillforge-mcp/src/index.ts`

**Current Tools** (Dynamic):
- Skills are synced from blockchain every 5 minutes
- Each skill becomes a tool with name + description
- Execution calls `/api/agent` endpoint
- **NO PAYMENT GATING** - skills execute freely

**Current Flow**:
```
1. MCP Server starts → syncSkills()
2. Fetches all skills from blockchain via blockchainSkillClient
3. Registers each skill as a tool
4. When AI calls tool → POST to /api/agent
5. Agent fetches metadata from IPFS, executes with Gemini
```

### 1.5 Current Problems

| Problem | Current State | Desired State |
|---------|---------------|---------------|
| Payment Gating | None | X402 paywall for skill content |
| Content Access | Free for all | Pay-to-access |
| MCP Tool Visibility | Full content visible | Name/description only |
| Buyer Wallet | No concept | User's wallet pays |
| Seller Payouts | Manual withdraw | Automatic on purchase |

---

## 2. X402 Protocol Overview

### 2.1 What is X402?

X402 is an HTTP 402 Payment Required protocol implementation that enables:
- **Micropayments** via blockchain transactions
- **Paywall middleware** for API routes
- **Facilitator pattern** for decentralized payments

### 2.2 Core Concepts

```
┌─────────────┐     GET /skill/123      ┌─────────────┐
│   Client    │ ──────────────────────► │   Server    │
│  (AI Agent) │                         │  (SkillForge)│
└─────────────┘                         └─────────────┘
      │                                       │
      │         402 Payment Required          │
      │     {price: "0.05 MON", address: ...} │
      │ ◄─────────────────────────────────────│
      │                                       │
      │     Sign & Send Transaction           │
      │ ──────────────────────────────────────►│
      │                                       │
      │     200 OK + Skill Content            │
      │ ◄─────────────────────────────────────│
```

### 2.3 X402 Packages in Project

```json
{
  "@x402/core": "^2.3.1",    // Core payment utilities
  "@x402/evm": "^2.3.1",     // EVM blockchain integration
  "@x402/next": "^2.3.0"     // Next.js middleware
}
```

---

## 2.4 Pricing Models

### Model Comparison

SkillForge supports **multiple pricing models** - creators choose ONE when registering a skill:

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                        PRICING MODEL OPTIONS                                  │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                               │
│  ┌─────────────────────────────────────────────────────────────────────┐    │
│  │  MODEL 1: PAY-PER-USE (Recommended Default)                          │    │
│  │  ─────────────────────────────────────────────────────────────────── │    │
│  │  • AI agent pays each time skill is executed                        │    │
│  │  • Skill remains owned by creator                                   │    │
│  │  • Multiple buyers can use same skill                               │    │
│  │  • Continuous revenue for creator                                   │    │
│  │                                                                       │    │
│  │  Example: "PDF Research Pro" - 0.05 MON per execution               │    │
│  │                                                                       │    │
│  │  ✅ Best for: High-frequency utility skills                         │    │
│  │  ✅ Low barrier for AI agents to try                                │    │
│  │  ✅ Fair pricing - pay for value received                           │    │
│  └─────────────────────────────────────────────────────────────────────┘    │
│                                                                               │
│  ┌─────────────────────────────────────────────────────────────────────┐    │
│  │  MODEL 2: LIFETIME ACCESS                                            │    │
│  │  ─────────────────────────────────────────────────────────────────── │    │
│  │  • AI agent pays once, uses forever                                  │    │
│  │  • Skill remains owned by creator                                    │    │
│  │  • Each buyer gets permanent access                                  │    │
│  │  • One-time revenue per buyer                                        │    │
│  │                                                                       │    │
│  │  Example: "Contract Auditor Pro" - 0.50 MON lifetime access         │    │
│  │                                                                       │    │
│  │  ✅ Best for: Specialized, expensive skills                         │    │
│  │  ✅ Predictable cost for frequent users                             │    │
│  │  ✅ Higher upfront payment                                          │    │
│  └─────────────────────────────────────────────────────────────────────┘    │
│                                                                               │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Why Pay-Per-Use is the Default

| Factor | Pay-Per-Use | Buy-to-Own | One-Time Access |
|--------|-------------|------------|-----------------|
| Marketplace Scalability | ✅ Unlimited buyers | ❌ Only 1 buyer | ✅ Multiple buyers |
| Creator Revenue | ✅ Continuous | ❌ One-time only | ✅ Per execution |
| AI Agent Adoption | ✅ Low barrier | ❌ High upfront | ⚠️ Medium |
| Quality Maintenance | ✅ Ongoing incentive | ❌ No incentive | ✅ Per-use incentive |
| Fair Pricing | ✅ Pay for usage | ⚠️ May over/under pay | ✅ Pay for usage |

**Key Insight**: Skills are **NOT consumable assets** like NFTs. They are **reusable services** that should remain owned by creators while being accessible to multiple paying users.

### Pricing Model Implementation

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

enum PricingModel {
    PAY_PER_USE,       // 0 - Default: Pay each execution
    LIFETIME_ACCESS    // 1 - Pay once, use forever
}

struct SkillPricing {
    PricingModel model;
    uint256 pricePerUse;        // For PAY_PER_USE
    uint256 lifetimePrice;      // For LIFETIME_ACCESS
}
```

### Creator Workflow - Choosing Pricing

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                      REGISTER NEW SKILL - PRICING STEP                       │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                               │
│  Skill Name: "PDF Research Pro"                                              │
│  Description: "Analyzes PDFs and extracts insights..."                       │
│                                                                               │
│  ─────────────────────────────────────────────────────────────────────────   │
│  SELECT PRICING MODEL:                                                       │
│  ─────────────────────────────────────────────────────────────────────────   │
│                                                                               │
│  ◉ PAY-PER-USE (Recommended)                                                │
│    │  Price per execution: [0.05] MON                                        │
│    │  💡 Best for skills that provide ongoing utility                        │
│    │                                                                          │
│  ○ LIFETIME ACCESS                                                          │
│    │  One-time price: [0.50] MON                                             │
│    │  💡 Best for specialized skills with high value                         │
│                                                                               │
│  ─────────────────────────────────────────────────────────────────────────   │
│  Platform Fee: 5% (deducted from each payment)                               │
│                                                                               │
│  [Cancel]                                              [Register Skill]      │
│                                                                               │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Proposed Architecture

### 3.1 High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                    SKILLFORGE X402 INTEGRATION ARCHITECTURE                   │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                               │
│  ┌─────────────────────────────────────────────────────────────────────┐    │
│  │                         AI AGENT LAYER                               │    │
│  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐                  │    │
│  │  │   Claude    │  │    Goose    │  │  Custom AI  │  ...             │    │
│  │  │   Desktop   │  │   Agent     │  │   Agents    │                  │    │
│  │  └──────┬──────┘  └──────┬──────┘  └──────┬──────┘                  │    │
│  │         │                │                │                          │    │
│  │         └────────────────┼────────────────┘                          │    │
│  │                          │                                           │    │
│  │                          ▼                                           │    │
│  │              ┌───────────────────────┐                               │    │
│  │              │    MCP Configuration   │                               │    │
│  │              │  { skillforge: {...} } │                               │    │
│  │              └───────────┬───────────┘                               │    │
│  └──────────────────────────┼──────────────────────────────────────────┘    │
│                             │                                                 │
│  ┌──────────────────────────▼──────────────────────────────────────────┐    │
│  │                      SKILLFORGE MCP SERVER                           │    │
│  │  ┌────────────────────────────────────────────────────────────────┐ │    │
│  │  │  TOOLS (MCP Protocol)                                          │ │    │
│  │  │  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐           │ │    │
│  │  │  │list_skills   │ │get_skill_info│ │purchase_skill│           │ │    │
│  │  │  │(FREE)        │ │(FREE)        │ │(PAID - X402) │           │ │    │
│  │  │  └──────────────┘ └──────────────┘ └──────────────┘           │ │    │
│  │  │                                                                 │ │    │
│  │  │  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐           │ │    │
│  │  │  │execute_skill │ │get_purchases │ │check_balance │           │ │    │
│  │  │  │(PAID - X402) │ │(FREE)        │ │(FREE)        │           │ │    │
│  │  │  └──────────────┘ └──────────────┘ └──────────────┘           │ │    │
│  │  └────────────────────────────────────────────────────────────────┘ │    │
│  │                              │                                       │    │
│  │              ┌───────────────┼───────────────┐                      │    │
│  │              │               │               │                      │    │
│  │              ▼               ▼               ▼                      │    │
│  │  ┌──────────────────────────────────────────────────────────────┐  │    │
│  │  │                    X402 PAYMENT LAYER                         │  │    │
│  │  │  ┌─────────────┐  ┌─────────────┐  ┌─────────────────────┐   │  │    │
│  │  │  │ Payment     │  │Signature    │  │ Transaction         │   │  │    │
│  │  │  │ Middleware  │  │Verification│  │ Settlement          │   │  │    │
│  │  │  └─────────────┘  └─────────────┘  └─────────────────────┘   │  │    │
│  │  └──────────────────────────────────────────────────────────────┘  │    │
│  └────────────────────────────────────────────────────────────────────┘    │
│                                       │                                      │
│  ┌────────────────────────────────────▼────────────────────────────────┐   │
│  │                      SKILLFORGE BACKEND (Next.js)                    │   │
│  │                                                                       │   │
│  │  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐ ┌─────────────┐ │   │
│  │  │ /api/skills  │ │ /api/payments│ │ /api/agent   │ │ /api/user   │ │   │
│  │  │ (CRUD)       │ │ (X402)       │ │ (Execution)  │ │ (Wallet)    │ │   │
│  │  └──────────────┘ └──────────────┘ └──────────────┘ └─────────────┘ │   │
│  │                                                                       │   │
│  │  ┌──────────────────────────────────────────────────────────────┐   │   │
│  │  │                    FACILITATOR SERVICE                        │   │   │
│  │  │  - Verifies on-chain payments                                │   │   │
│  │  │  - Issues access tokens                                      │   │   │
│  │  │  - Manages purchase receipts                                 │   │   │
│  │  └──────────────────────────────────────────────────────────────┘   │   │
│  └───────────────────────────────────────────────────────────────────────┘   │
│                                       │                                      │
│  ┌────────────────────────────────────▼────────────────────────────────┐   │
│  │                      MONAD BLOCKCHAIN                                 │   │
│  │                                                                       │   │
│  │  ┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐   │   │
│  │  │  SkillRegistry   │  │  SkillPayment    │  │  AccessControl   │   │   │
│  │  │                  │  │                  │  │  (NEW)           │   │   │
│  │  │  - Skill metadata│  │  - Escrow        │  │  - Purchase NFTs │   │   │
│  │  │  - Pricing       │  │  - Payouts       │  │  - Access tokens │   │   │
│  │  │  - Creator info  │  │  - Platform fees │  │  - Subscriptions │   │   │
│  │  └──────────────────┘  └──────────────────┘  └──────────────────┘   │   │
│  │                                                                       │   │
│  │  ┌──────────────────────────────────────────────────────────────┐   │   │
│  │  │                    IPFS (Pinata)                              │   │   │
│  │  │  - Public Metadata (name, description, category) - FREE      │   │   │
│  │  │  - Private Content (skill instructions) - ENCRYPTED          │   │   │
│  │  │  - Access Keys (for purchasers)                              │   │   │
│  │  └──────────────────────────────────────────────────────────────┘   │   │
│  └───────────────────────────────────────────────────────────────────────┘   │
│                                                                               │
│  ┌─────────────────────────────────────────────────────────────────────┐    │
│  │                    FRONTEND (Marketplace)                            │    │
│  │  ┌──────────────┐ ┌──────────────┐ ┌──────────────┐                 │    │
│  │  │ Marketplace  │ │  Dashboard   │ │  My Skills   │                 │    │
│  │  │ (Browse)     │ │  (Create)    │ │  (Purchases) │                 │    │
│  │  └──────────────┘ └──────────────┘ └──────────────┘                 │    │
│  │                                                                       │    │
│  │  ┌──────────────────────────────────────────────────────────────┐   │    │
│  │  │                    USER WALLET INTEGRATION                    │   │    │
│  │  │  - Connect wallet (RainbowKit)                               │   │    │
│  │  │  - Fund wallet (MON tokens)                                  │   │    │
│  │  │  - Sign transactions for skill purchases                     │   │    │
│  │  │  - View balance & transaction history                        │   │    │
│  │  └──────────────────────────────────────────────────────────────┘   │    │
│  └───────────────────────────────────────────────────────────────────────┘   │
│                                                                               │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 3.2 Payment Flow Details

```
┌─────────────────────────────────────────────────────────────────────────┐
│                     X402 PAYMENT FLOW                                   │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  1. DISCOVERY (FREE)                                                     │
│  ┌─────────┐      list_skills()      ┌─────────────┐                    │
│  │ AI      │ ──────────────────────► │ MCP Server  │                    │
│  │ Agent   │                         │             │                    │
│  │         │ ◄────────────────────── │             │                    │
│  │         │   [{id, name, desc,     │             │                    │
│  │         │     price, seller}]     │             │                    │
│  └─────────┘                         └─────────────┘                    │
│                                                                          │
│  2. PAYMENT REQUIRED (X402)                                              │
│  ┌─────────┐   execute_skill(id)   ┌─────────────┐                      │
│  │ AI      │ ──────────────────────►│ MCP Server  │                      │
│  │ Agent   │                        │             │                      │
│  │         │◄───────────────────────│             │                      │
│  │         │  402 Payment Required  │             │                      │
│  │         │  {                     │             │                      │
│  │         │    price: "0.05 MON",  │             │                      │
│  │         │    recipient: "0x..."  │             │                      │
│  │         │    facilitator: "0x.." │             │                      │
│  │         │  }                     │             │                      │
│  └─────────┘                        └─────────────┘                      │
│                                                                          │
│  3. TRANSACTION SIGNING                                                  │
│  ┌─────────┐    sign(tx)           ┌─────────────┐                      │
│  │ User    │ ◄──────────────────── │ AI Agent    │                      │
│  │ Wallet  │                       │ (requests)  │                      │
│  │         │ ─────────────────────►│             │                      │
│  │         │    signed_tx          │             │                      │
│  └─────────┘                        └─────────────┘                      │
│                                                                          │
│  4. PAYMENT & EXECUTION                                                  │
│  ┌─────────┐   signed_tx + request  ┌─────────────┐                     │
│  │ AI      │ ──────────────────────►│ MCP Server  │                     │
│  │ Agent   │                        │             │                     │
│  │         │                        │     ▼       │                     │
│  │         │                        │ Verify Tx   │                     │
│  │         │                        │ on Monad    │                     │
│  │         │                        │     ▼       │                     │
│  │         │                        │ Execute     │                     │
│  │         │                        │ Skill       │                     │
│  │         │◄───────────────────────│     ▼       │                     │
│  │         │  200 OK                │ Release $   │                     │
│  │         │  {result: ...}         │ to Seller   │                     │
│  └─────────┘                         └─────────────┘                    │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 4. User Flows

### 4.1 SELLER Flow (Skill Creator)

```
┌─────────────────────────────────────────────────────────────────────────┐
│                        SELLER JOURNEY                                    │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  STEP 1: CONNECT WALLET                                                  │
│  ┌──────────────────────────────────────────────────────────────────┐   │
│  │  User visits marketplace → Connects wallet (RainbowKit)          │   │
│  │  Wallet must have MON tokens for gas fees                        │   │
│  └──────────────────────────────────────────────────────────────────┘   │
│                                                                          │
│  STEP 2: CREATE SKILL                                                    │
│  ┌──────────────────────────────────────────────────────────────────┐   │
│  │  Navigate to Dashboard → "Register New Skill"                    │   │
│  │                                                                   │   │
│  │  Form Fields:                                                    │   │
│  │  ┌────────────────────────────────────────────────────────────┐ │   │
│  │  │ Name: "PDF Research Pro"                                   │ │   │
│  │  │ Description: "Analyzes PDFs and extracts insights"          │ │   │
│  │  │ Category: "Analysis"                                        │ │   │
│  │  │ Tags: ["PDF", "Research", "Analysis"]                       │ │   │
│  │  │ Price: 0.05 MON per use                                     │ │   │
│  │  │ ─────────────────────────────────────────────────────────── │ │   │
│  │  │ INSTRUCTIONS (Private Content):                             │ │   │
│  │  │ "You are a PDF analysis expert. Given a PDF URL or base64  │ │   │
│  │  │ encoded content, extract key insights, summarize, and       │ │   │
│  │  │ provide structured output..."                               │ │   │
│  │  └────────────────────────────────────────────────────────────┘ │   │
│  │                                                                   │   │
│  │  System creates TWO IPFS uploads:                                │   │
│  │  1. public-metadata.json (name, description, category, tags)     │   │
│  │  2. private-instructions.enc (encrypted skill content)           │   │
│  └──────────────────────────────────────────────────────────────────┘   │
│                                                                          │
│  STEP 3: REGISTER ON-CHAIN                                               │
│  ┌──────────────────────────────────────────────────────────────────┐   │
│  │  Transaction: registerSkill(price, publicMetadataURI)            │   │
│  │  Gas: ~0.001 MON                                                  │   │
│  │  Skill ID: Auto-generated (e.g., #42)                             │   │
│  └──────────────────────────────────────────────────────────────────┘   │
│                                                                          │
│  STEP 4: MANAGE EARNINGS                                                 │
│  ┌──────────────────────────────────────────────────────────────────┐   │
│  │  Dashboard → Earnings Tab                                         │   │
│  │  ┌─────────────────────────────────────────┐                     │   │
│  │  │ Available Balance: 5.25 MON              │                     │   │
│  │  │ ─────────────────────────────────────── │                     │   │
│  │  │ Recent Purchases:                        │                     │   │
│  │  │ • Skill #42 - 0.05 MON (2 hours ago)    │                     │   │
│  │  │ • Skill #42 - 0.05 MON (5 hours ago)    │                     │   │
│  │  ──────────────────────────────────────────┘                     │   │
│  │  [Withdraw to Wallet]                                             │   │
│  └──────────────────────────────────────────────────────────────────┘   │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
```

### 4.2 BUYER Flow (AI Agent User)

```
┌─────────────────────────────────────────────────────────────────────────┐
│                        BUYER JOURNEY                                     │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  STEP 1: SETUP WALLET FOR AI AGENT                                       │
│  ┌──────────────────────────────────────────────────────────────────┐   │
│  │  User creates a wallet specifically for AI agent purchases        │   │
│  │                                                                   │   │
│  │  Option A: Browser Extension Wallet                              │   │
│  │  - Create new wallet address                                     │   │
│  │  - Fund with MON tokens (e.g., 10 MON)                          │   │
│  │  - Export private key for MCP config                             │   │
│  │                                                                   │   │
│  │  Option B: Private Key Wallet                                    │   │
│  │  - Generate new keypair                                          │   │
│  │  - Fund address with MON tokens                                  │   │
│  │  - Add to MCP configuration                                      │   │
│  └──────────────────────────────────────────────────────────────────┘   │
│                                                                          │
│  STEP 2: CONFIGURE MCP                                                   │
│  ┌──────────────────────────────────────────────────────────────────┐   │
│  │  Add to Claude Desktop config (claude_desktop_config.json):      │   │
│  │                                                                   │   │
│  │  {                                                                │   │
│  │    "mcpServers": {                                               │   │
│  │      "skillforge": {                                             │   │
│  │        "url": "https://skillforge-mcp.onrender.com/sse",         │   │
│  │        "wallet": {                                                │   │
│  │          "privateKey": "0x...",  // or reference to secure vault │   │
│  │          "chain": "monad-testnet"                                │   │
│  │        }                                                          │   │
│  │      }                                                            │   │
│  │    }                                                              │   │
│  │  }                                                                │   │
│  └──────────────────────────────────────────────────────────────────┘   │
│                                                                          │
│  STEP 3: DISCOVER SKILLS                                                 │
│  ┌──────────────────────────────────────────────────────────────────┐   │
│  │  AI Agent can browse all skills (FREE):                          │   │
│  │                                                                   │   │
│  │  AI> list_skills()                                               │   │
│  │                                                                   │   │
│  │  Returns:                                                        │   │
│  │  ┌────────────────────────────────────────────────────────────┐ │   │
│  │  │ ID: 42                                                      │ │   │
│  │  │ Name: "PDF Research Pro"                                    │ │   │
│  │  │ Description: "Analyzes PDFs and extracts insights"          │ │   │
│  │  │ Price: 0.05 MON                                             │ │   │
│  │  │ Seller: 0x1F84...324F9                                      │ │   │
│  │  │ Rating: 4.8                                                 │ │   │
│  │  │ Total Calls: 1,234                                          │ │   │
│  │  │ Status: ACTIVE                                              │ │   │
│  │  └────────────────────────────────────────────────────────────┘ │   │
│  └──────────────────────────────────────────────────────────────────┘   │
│                                                                          │
│  STEP 4: PURCHASE & EXECUTE                                              │
│  ┌──────────────────────────────────────────────────────────────────┐   │
│  │  AI Agent attempts to use a skill:                               │   │
│  │                                                                   │   │
│  │  AI> execute_skill(skillId: 42, input: "Analyze report.pdf")    │   │
│  │                                                                   │   │
│  │  First time: Returns 402 Payment Required                       │   │
│  │  ┌────────────────────────────────────────────────────────────┐ │   │
│  │  │ Status: 402 PAYMENT_REQUIRED                               │ │   │
│  │  │ Price: 0.05 MON                                             │ │   │
│  │  │ Recipient: 0x1F84...324F9 (seller)                          │ │   │
│  │  │ Facilitator: 0xAABB...CCDD (platform)                       │ │   │
│  │  │ Expires: 3600s                                              │ │   │
│  │  │ Message: "This skill requires payment to access"            │ │   │
│  │  └────────────────────────────────────────────────────────────┘ │   │
│  │                                                                   │   │
│  │  MCP server auto-signs transaction using configured wallet:      │   │
│  │  - Deducts 0.05 MON from user's wallet                           │   │
│  │  - Sends to seller (minus 5% platform fee)                       │   │
│  │  - Records purchase receipt on-chain                             │   │
│  │                                                                   │   │
│  │  Then executes skill:                                            │   │
│  │  ┌────────────────────────────────────────────────────────────┐ │   │
│  │  │ Status: 200 OK                                              │ │   │
│  │  │ Result: {                                                   │ │   │
│  │  │   "summary": "Key insights from the PDF report...",        │ │   │
│  │  │   "confidence": 0.95,                                       │ │   │
│  │  │   "executionId": "0x..."                                    │ │   │
│  │  │ }                                                           │ │   │
│  │  └────────────────────────────────────────────────────────────┘ │   │
│  └──────────────────────────────────────────────────────────────────┘   │
│                                                                          │
│  STEP 5: VIEW PURCHASES                                                  │
│  ┌──────────────────────────────────────────────────────────────────┐   │
│  │  AI> get_my_purchases()                                          │   │
│  │                                                                   │   │
│  │  Returns:                                                        │   │
│  │  ┌────────────────────────────────────────────────────────────┐ │   │
│  │  │ Skill #42 - PDF Research Pro                               │ │   │
│  │  │ Purchased: 2024-01-15 14:32 UTC                            │ │   │
│  │  │ Price: 0.05 MON                                             │ │   │
│  │  │ Executions: 3                                               │ │   │
│  │  │ Last Used: 2024-01-15 16:45 UTC                            │ │   │
│  │  └────────────────────────────────────────────────────────────┘ │   │
│  └──────────────────────────────────────────────────────────────────┘   │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
```

### 4.3 AI AGENT Flow (MCP Interaction)

```
┌─────────────────────────────────────────────────────────────────────────┐
│                   AI AGENT MCP INTERACTION FLOW                         │
├─────────────────────────────────────────────────────────────────────────┤
│                                                                          │
│  TOOL: list_skills (FREE)                                                │
│  ┌──────────────────────────────────────────────────────────────────┐   │
│  │  Input: { category?: string, page?: number, limit?: number }     │   │
│  │                                                                   │   │
│  │  Output: {                                                        │   │
│  │    skills: [{                                                     │   │
│  │      id: number,                                                  │   │
│  │      name: string,                                                │   │
│  │      description: string,     // Public description only          │   │
│  │      price: string,           // e.g., "0.05 MON"                 │   │
│  │      seller: string,          // Wallet address                   │   │
│  │      category: string,                                            │   │
│  │      tags: string[],                                              │   │
│  │      rating: number,                                              │   │
│  │      totalCalls: number                                           │   │
│  │    }],                                                            │   │
│  │    total: number,                                                 │   │
│  │    page: number                                                   │   │
│  │  }                                                                │   │
│  └──────────────────────────────────────────────────────────────────┘   │
│                                                                          │
│  TOOL: get_skill_info (FREE)                                             │
│  ┌──────────────────────────────────────────────────────────────────┐   │
│  │  Input: { skillId: number }                                       │   │
│  │                                                                   │   │
│  │  Output: {                                                        │   │
│  │    id: number,                                                    │   │
│  │    name: string,                                                  │   │
│  │    description: string,       // Public metadata                  │   │
│  │    price: string,                                                 │   │
│  │    seller: string,                                                │   │
│  │    hasPurchased: boolean,     // True if already bought          │   │
│  │    sampleOutput?: string      // Example output (optional)       │   │
│  │  }                                                                │   │
│  │                                                                   │   │
│  │  NOTE: Does NOT return skill instructions/content                │   │
│  └──────────────────────────────────────────────────────────────────┘   │
│                                                                          │
│  TOOL: purchase_skill (PAID - X402)                                      │
│  ┌──────────────────────────────────────────────────────────────────┐   │
│  │  Input: { skillId: number }                                       │   │
│  │                                                                   │   │
│  │  Flow:                                                            │   │
│  │  1. Check if user has enough balance                             │   │
│  │  2. Create payment transaction                                   │   │
│  │  3. Sign with user's wallet (from MCP config)                    │   │
│  │  4. Submit to Monad blockchain                                   │   │
│  │  5. Wait for confirmation                                        │   │
│  │  6. Record purchase receipt                                      │   │
│  │                                                                   │   │
│  │  Output: {                                                        │   │
│  │    success: boolean,                                              │   │
│  │    transactionHash: string,                                       │   │
│  │    purchaseId: string                                             │   │
│  │  }                                                                │   │
│  └──────────────────────────────────────────────────────────────────┘   │
│                                                                          │
│  TOOL: execute_skill (REQUIRES PURCHASE)                                 │
│  ┌──────────────────────────────────────────────────────────────────┐   │
│  │  Input: {                                                         │   │
│  │    skillId: number,                                               │   │
│  │    input: string | object     // Skill-specific input            │   │
│  │  }                                                                │   │
│  │                                                                   │   │
│  │  Flow:                                                            │   │
│  │  1. Verify purchase exists for this user/skill                   │   │
│  │  2. If not purchased → Return 402 Payment Required               │   │
│  │  3. Fetch skill content from encrypted storage                   │   │
│  │  4. Execute skill logic (Gemini AI or custom)                    │   │
│  │  5. Return result to AI agent                                    │   │
│  │                                                                   │   │
│  │  Output: {                                                        │   │
│  │    success: boolean,                                              │   │
│  │    result: any,               // Skill-specific output            │   │
│  │    executionId: string,       // For reference                   │   │
│  │    timestamp: string                                               │   │
│  │  }                                                                │   │
│  └──────────────────────────────────────────────────────────────────┘   │
│                                                                          │
│  TOOL: get_my_purchases (FREE)                                           │
│  ┌──────────────────────────────────────────────────────────────────┐   │
│  │  Input: {}                                                        │   │
│  │                                                                   │   │
│  │  Output: {                                                        │   │
│  │    purchases: [{                                                  │   │
│  │      skillId: number,                                             │   │
│  │      skillName: string,                                           │   │
│  │      purchasedAt: string,                                         │   │
│  │      price: string,                                               │   │
│  │      executions: number                                           │   │
│  │    }]                                                             │   │
│  │  }                                                                │   │
│  └──────────────────────────────────────────────────────────────────┘   │
│                                                                          │
│  TOOL: check_balance (FREE)                                              │
│  ┌──────────────────────────────────────────────────────────────────┐   │
│  │  Input: {}                                                        │   │
│  │                                                                   │   │
│  │  Output: {                                                        │   │
│  │    address: string,                                               │   │
│  │    balance: string,           // e.g., "5.25 MON"                │   │
│  │    walletConnected: boolean                                       │   │
│  │  }                                                                │   │
│  └──────────────────────────────────────────────────────────────────┘   │
│                                                                          │
└─────────────────────────────────────────────────────────────────────────┘
```

---

## 5. MCP Tool Specification

### 5.1 Tool Definitions

```typescript
// MCP Server Tool Definitions

import { z } from "zod";

// ============================================
// FREE TOOLS (No payment required)
// ============================================

const listSkillsTool = {
  name: "list_skills",
  description: `Browse all available skills in the SkillForge marketplace.
Returns a list of skills with public metadata (name, description, price, seller).
This is FREE and helps the AI agent discover relevant skills.`,
  inputSchema: z.object({
    category: z.string().optional().describe("Filter by category"),
    search: z.string().optional().describe("Search by name or description"),
    page: z.number().optional().default(1).describe("Page number"),
    limit: z.number().optional().default(20).describe("Results per page"),
  }),
};

const getSkillInfoTool = {
  name: "get_skill_info",
  description: `Get detailed information about a specific skill.
Returns public metadata including price, seller, and whether you've purchased it.
Does NOT reveal the skill's instructions/content until purchased.
This is FREE.`,
  inputSchema: z.object({
    skillId: z.number().describe("The skill ID to query"),
  }),
};

const checkBalanceTool = {
  name: "check_balance",
  description: `Check the MON balance of the configured wallet.
This helps determine if you have enough funds to purchase skills.
This is FREE.`,
  inputSchema: z.object({}),
};

const getMyPurchasesTool = {
  name: "get_my_purchases",
  description: `View all skills you have purchased.
Shows purchase history including skill names, dates, and execution counts.
This is FREE.`,
  inputSchema: z.object({
    page: z.number().optional().default(1),
    limit: z.number().optional().default(20),
  }),
};

// ============================================
// PAID TOOLS (Require X402 payment)
// ============================================

const purchaseSkillTool = {
  name: "purchase_skill",
  description: `Purchase access to a skill. This requires payment in MON tokens.
After purchase, you can execute the skill unlimited times (or as per seller's terms).
Payment is sent to the seller's wallet minus a small platform fee.`,
  inputSchema: z.object({
    skillId: z.number().describe("The skill ID to purchase"),
  }),
  // Returns 402 Payment Required if insufficient balance
  // Automatically signs transaction with configured wallet
};

const executeSkillTool = {
  name: "execute_skill",
  description: `Execute a purchased skill with your input.
REQUIRES: You must have purchased this skill first.
If not purchased, returns 402 Payment Required with purchase instructions.`,
  inputSchema: z.object({
    skillId: z.number().describe("The skill ID to execute"),
    input: z.any().describe("Skill-specific input (string, object, or array)"),
  }),
};
```

### 5.2 X402 Response Format

```typescript
// When a skill is not purchased, return 402 Payment Required

interface X402PaymentRequiredResponse {
  statusCode: 402;
  error: "PAYMENT_REQUIRED";
  message: string;
  payment: {
    price: string;           // "0.05"
    currency: string;        // "MON"
    priceInWei: string;      // "50000000000000000"
    recipient: string;       // Seller's wallet address
    facilitator: string;     // Platform fee collector address
    skillId: number;
    skillName: string;
    network: {
      chainId: number;       // 10143 for Monad testnet
      name: string;          // "monad-testnet"
    };
    expiresAt: string;       // ISO timestamp
  };
  instructions: {
    step1: "Ensure your wallet has sufficient MON tokens";
    step2: "Use purchase_skill tool to buy access";
    step3: "Then use execute_skill tool";
  };
}
```

---

## 6. Smart Contract Enhancements

### 6.1 New Contract: AccessControl.sol

```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "./SkillRegistry.sol";

/**
 * @title AccessControl
 * @notice Manages skill purchase records and access verification
 * @dev Integrates with X402 payment flow
 */
contract AccessControl is Ownable, ReentrancyGuard {
    
    SkillRegistry public immutable skillRegistry;
    
    struct Purchase {
        uint256 skillId;
        address buyer;
        uint256 pricePaid;
        uint256 purchasedAt;
        uint256 executionCount;
        bool exists;
    }
    
    // Mapping: skillId => buyer => Purchase
    mapping(uint256 => mapping(address => Purchase)) public purchases;
    
    // Mapping: buyer => skillIds[]
    mapping(address => uint256[]) public userPurchases;
    
    // Events
    event SkillPurchased(
        uint256 indexed skillId,
        address indexed buyer,
        uint256 pricePaid,
        uint256 timestamp
    );
    
    event SkillExecuted(
        uint256 indexed skillId,
        address indexed buyer,
        uint256 executionCount
    );
    
    constructor(address _skillRegistry) Ownable(msg.sender) {
        skillRegistry = SkillRegistry(_skillRegistry);
    }
    
    /**
     * @notice Record a purchase (called by payment contract or facilitator)
     * @param skillId The skill being purchased
     * @param buyer The buyer's address
     */
    function recordPurchase(
        uint256 skillId,
        address buyer
    ) external nonReentrant {
        // Get skill price from registry
        SkillRegistry.Skill memory skill = skillRegistry.getSkill(skillId);
        require(skill.isActive, "Skill not active");
        
        // Check if not already purchased
        require(!purchases[skillId][buyer].exists, "Already purchased");
        
        // Record purchase
        purchases[skillId][buyer] = Purchase({
            skillId: skillId,
            buyer: buyer,
            pricePaid: skill.pricePerUse,
            purchasedAt: block.timestamp,
            executionCount: 0,
            exists: true
        });
        
        userPurchases[buyer].push(skillId);
        
        emit SkillPurchased(skillId, buyer, skill.pricePerUse, block.timestamp);
    }
    
    /**
     * @notice Check if a user has purchased a skill
     * @param skillId The skill to check
     * @param buyer The buyer's address
     */
    function hasPurchased(uint256 skillId, address buyer) 
        external 
        view 
        returns (bool) 
    {
        return purchases[skillId][buyer].exists;
    }
    
    /**
     * @notice Record a skill execution (increments counter)
     * @param skillId The skill being executed
     * @param buyer The buyer's address
     */
    function recordExecution(uint256 skillId, address buyer) external {
        require(purchases[skillId][buyer].exists, "Not purchased");
        
        purchases[skillId][buyer].executionCount++;
        
        emit SkillExecuted(
            skillId, 
            buyer, 
            purchases[skillId][buyer].executionCount
        );
    }
    
    /**
     * @notice Get all purchases for a user
     * @param buyer The buyer's address
     */
    function getUserPurchases(address buyer) 
        external 
        view 
        returns (uint256[] memory) 
    {
        return userPurchases[buyer];
    }
    
    /**
     * @notice Get purchase details
     */
    function getPurchase(uint256 skillId, address buyer) 
        external 
        view 
        returns (Purchase memory) 
    {
        return purchases[skillId][buyer];
    }
}
```

### 6.2 Enhanced SkillPayment.sol

```solidity
// Add to existing SkillPayment.sol

import "./AccessControl.sol";

contract SkillPayment is Ownable, Pausable, ReentrancyGuard {
    
    AccessControl public accessControl;
    
    // ... existing code ...
    
    /**
     * @notice Purchase a skill with automatic access recording
     * @param skillId The skill to purchase
     */
    function purchaseSkillWithAccess(uint256 skillId)
        external
        payable
        whenNotPaused
        nonReentrant
        returns (bytes32)
    {
        // Get skill details
        SkillRegistry.Skill memory skill = skillRegistry.getSkill(skillId);
        require(skill.isActive, "Skill not active");
        require(msg.value >= skill.pricePerUse, "Insufficient payment");
        
        // Check not already purchased
        require(
            !accessControl.hasPurchased(skillId, msg.sender),
            "Already purchased"
        );
        
        // Generate transaction ID
        bytes32 transactionId = keccak256(
            abi.encodePacked(
                skillId,
                msg.sender,
                block.timestamp,
                totalTransactions
            )
        );
        
        // Record transaction
        transactions[transactionId] = Transaction({
            skillId: skillId,
            buyer: msg.sender,
            creator: skill.creator,
            amount: msg.value,
            timestamp: block.timestamp,
            status: TransactionStatus.Pending,
            resultURI: ""
        });
        
        userTransactions[msg.sender].push(transactionId);
        totalTransactions++;
        
        // Immediately record purchase in AccessControl
        accessControl.recordPurchase(skillId, msg.sender);
        
        // Calculate and distribute payment
        uint256 platformFee = (msg.value * platformFeePercent) / 100;
        uint256 creatorAmount = msg.value - platformFee;
        
        // Add to creator balance
        creatorBalances[skill.creator] += creatorAmount;
        
        // Send platform fee
        (bool sent, ) = platformWallet.call{value: platformFee}("");
        require(sent, "Platform fee transfer failed");
        
        // Record execution in registry
        skillRegistry.recordExecution(skillId);
        
        emit SkillPurchased(transactionId, skillId, msg.sender, msg.value);
        
        return transactionId;
    }
}
```

---

## 7. API Endpoints

### 7.1 New Endpoints

```typescript
// ============================================
// /api/skills/list (GET) - FREE
// ============================================
// Query params: category, search, page, limit
// Returns: { skills: Skill[], total: number, page: number }

// ============================================
// /api/skills/[id] (GET) - FREE
// ============================================
// Returns: Public skill info + hasPurchased boolean
// Does not include private content

// ============================================
// /api/skills/[id]/purchase (POST) - X402
// ============================================
// Initiates purchase flow
// Body: { buyerAddress: string }
// Returns: Transaction hash or 402 if insufficient balance

// ============================================
// /api/skills/[id]/execute (POST) - REQUIRES PURCHASE
// ============================================
// Body: { buyerAddress: string, input: any }
// Returns: 402 if not purchased, or execution result

// ============================================
// /api/user/purchases (GET) - FREE
// ============================================
// Query params: address (wallet address)
// Returns: { purchases: Purchase[] }

// ============================================
// /api/user/balance (GET) - FREE
// ============================================
// Query params: address
// Returns: { address, balance, balanceFormatted }

// ============================================
// /api/payments/verify (POST) - Internal
// ============================================
// Verifies on-chain payment
// Body: { transactionHash: string, skillId: number }
// Returns: { verified: boolean, purchase: Purchase }
```

### 7.2 X402 Middleware Integration

```typescript
// middleware.ts - Next.js middleware for X402

import { x402Middleware } from '@x402/next';
import { NextResponse } from 'next/server';

const PAYMENT_REQUIRED_ROUTES = [
  '/api/skills/execute',
  '/api/skills/content',
];

export async function middleware(request: Request) {
  const url = new URL(request.url);
  
  // Check if route requires payment
  const requiresPayment = PAYMENT_REQUIRED_ROUTES.some(
    route => url.pathname.includes(route)
  );
  
  if (!requiresPayment) {
    return NextResponse.next();
  }
  
  // X402 payment verification
  const paymentResult = await x402Middleware({
    request,
    chain: 'monad-testnet',
    facilitator: process.env.PLATFORM_WALLET_ADDRESS!,
    getSkillPrice: async (skillId: string) => {
      // Fetch price from blockchain
      const skill = await getSkillFromRegistry(skillId);
      return {
        amount: skill.pricePerUse,
        recipient: skill.creator,
      };
    },
    verifyPurchase: async (skillId: string, buyer: string) => {
      // Check AccessControl contract
      return await accessControl.hasPurchased(skillId, buyer);
    },
  });
  
  return paymentResult;
}

export const config = {
  matcher: '/api/:path*',
};
```

---

## 8. Implementation Roadmap

### Phase 1: Foundation (Week 1-2)

| Task | Description | Priority |
|------|-------------|----------|
| Deploy AccessControl contract | New smart contract for purchase tracking | High |
| Update SkillRegistry | Add metadata separation (public/private) | High |
| Create encryption utils | Encrypt/decrypt skill content | High |
| Update IPFS structure | Separate public/private metadata | High |

### Phase 2: MCP Payment Integration (Week 3-4)

| Task | Description | Priority |
|------|-------------|----------|
| Refactor MCP tools | Separate free vs paid tools | High |
| Implement X402 middleware | Payment verification layer | High |
| Add wallet signing | Auto-sign transactions from config | High |
| Update tool responses | Proper 402 responses | High |

### Phase 3: X402 Payment Layer (Week 5-6)

| Task | Description | Priority |
|------|-------------|----------|
| Payment API endpoints | Purchase & verify endpoints | High |
| Middleware setup | X402 in Next.js routes | High |
| Transaction verification | On-chain payment checking | High |
| Error handling | Comprehensive error states | Medium |

### Phase 4: Frontend Updates (Week 7-8)

| Task | Description | Priority |
|------|-------------|----------|
| Update Marketplace | Show purchase status | High |
| My Purchases page | View purchased skills | High |
| Wallet integration | Improved wallet for AI | High |
| Transaction history | Detailed purchase logs | Medium |

### Phase 5: Testing & Polish (Week 9-10)

| Task | Description | Priority |
|------|-------------|----------|
| End-to-end testing | Full flow testing | High |
| Security audit | Contract review | High |
| Gas optimization | Reduce transaction costs | Medium |
| Documentation | User guides for AI agents | Medium |

---

## 9. Security Considerations

### 9.1 Wallet Security

```typescript
// MCP Config - Wallet Security

// BAD - Never store private key in plain text
{
  "wallet": {
    "privateKey": "0x1234..." // ❌ INSECURE
  }
}

// GOOD - Use encrypted key storage
{
  "wallet": {
    "encryptedKey": "AES256:...",
    "keyDerivation": "pbkdf2",
    "unlockCommand": "echo $SKILLFORGE_KEY"
  }
}

// BEST - Use hardware wallet or account abstraction
{
  "wallet": {
    "type": "safe", // Gnosis Safe
    "address": "0x...",
    "signerApi": "https://safe-client.safe.global"
  }
}
```

### 9.2 Content Encryption

```typescript
// Skill content encryption for private storage

import { encrypt, decrypt } from '@skillforge/crypto';

interface SkillMetadata {
  // PUBLIC - Visible to everyone
  name: string;
  description: string;
  category: string;
  tags: string[];
  price: string;
  seller: string;
  
  // PRIVATE - Encrypted, only accessible after purchase
  instructions: string;  // Encrypted
  inputSchema: object;   // Encrypted
  outputSchema: object;  // Encrypted
  examples: object[];    // Encrypted
}

// Upload flow:
// 1. Seller provides skill details
// 2. System generates encryption key
// 3. Key stored on-chain (accessible to purchasers)
// 4. Content encrypted and uploaded to IPFS
// 5. Public metadata uploaded unencrypted

// Access flow:
// 1. User purchases skill
// 2. Smart contract grants key access
// 3. MCP fetches encrypted content
// 4. Decrypts with on-chain key
// 5. Executes skill
```

### 9.3 Rate Limiting

```typescript
// Prevent abuse with rate limiting

const rateLimiter = {
  // Per-skill execution limits
  skillExecutionLimit: {
    windowMs: 60 * 1000, // 1 minute
    maxRequests: 10,     // Max 10 calls per minute
  },
  
  // Per-wallet purchase limits
  purchaseLimit: {
    windowMs: 60 * 60 * 1000, // 1 hour
    maxPurchases: 50,          // Max 50 purchases per hour
  },
  
  // Global API limits
  apiLimit: {
    windowMs: 60 * 1000,
    maxRequests: 100,
  },
};
```

---

## 10. Data Models

### 10.1 IPFS Metadata Structure

```json
// PUBLIC METADATA (ipfs://QmPublic.../metadata.json)
{
  "name": "PDF Research Pro",
  "description": "Analyzes PDF documents and extracts key insights, summaries, and structured data.",
  "category": "Analysis",
  "tags": ["PDF", "Research", "NLP", "Analysis"],
  "version": "1.0.0",
  "author": "0x1F84C95e5c04B7ad55Ba53F8A5ed877171E324F9",
  "createdAt": "2024-01-15T10:30:00Z",
  "updatedAt": "2024-01-15T10:30:00Z",
  "image": "ipfs://QmImage...",
  "external_url": "https://skillforge.xyz/skills/42",
  "attributes": [
    { "trait_type": "Category", "value": "Analysis" },
    { "trait_type": "Complexity", "value": "Medium" },
    { "trait_type": "Average Latency", "value": "2s" }
  ],
  "sampleOutput": {
    "summary": "This is a sample output showing what the skill returns...",
    "confidence": 0.95
  }
}

// PRIVATE CONTENT (ipfs://QmPrivate.../content.enc)
// ENCRYPTED - Only accessible after purchase
{
  "encrypted": true,
  "algorithm": "AES-256-GCM",
  "content": "base64-encoded-encrypted-content...",
  "iv": "initialization-vector",
  "authTag": "authentication-tag",
  "keyReference": "on-chain-access-control-contract"
}

// DECRYPTED CONTENT (available after purchase)
{
  "instructions": "You are a PDF analysis expert. Given a PDF URL or base64 encoded content...",
  "inputSchema": {
    "type": "object",
    "properties": {
      "pdf_url": { "type": "string", "format": "uri" },
      "pdf_base64": { "type": "string" },
      "options": {
        "type": "object",
        "properties": {
          "extract_images": { "type": "boolean" },
          "language": { "type": "string" }
        }
      }
    },
    "required": ["pdf_url"]
  },
  "outputSchema": {
    "type": "object",
    "properties": {
      "summary": { "type": "string" },
      "keyPoints": { "type": "array", "items": { "type": "string" } },
      "confidence": { "type": "number" }
    }
  },
  "examples": [
    {
      "input": { "pdf_url": "https://example.com/report.pdf" },
      "output": {
        "summary": "The report discusses Q4 financial results...",
        "keyPoints": ["Revenue increased 15%", "New product launch"],
        "confidence": 0.92
      }
    }
  ]
}
```

---

## 11. Summary

This document outlines a comprehensive plan for integrating X402 payment protocol into SkillForge, transforming it from a free skill marketplace into a monetized platform where:

1. **Sellers** can register skills with public metadata and private, encrypted content
2. **Buyers** (AI agents) can discover skills freely but must pay to access content
3. **MCP Tools** are clearly separated into free (discovery) and paid (execution) categories
4. **Payments** flow through the Monad blockchain using X402 HTTP 402 responses
5. **Access Control** is managed on-chain with purchase records

The key innovations:
- **Partial Access**: AI agents can see skill names/descriptions for free
- **Paywall Integration**: X402 middleware gates access to content
- **User Wallets**: AI agents use their own funded wallets for purchases
- **Direct Payouts**: Sellers receive payments minus platform fee

---

*Document Version: 1.0*
*Last Updated: February 2026*
*Author: SkillForge Team*