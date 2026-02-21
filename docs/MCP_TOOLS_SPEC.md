# SkillForge MCP Tools Technical Specification

## Overview

This document details the exact implementation of the Model Context Protocol (MCP) tools for SkillForge with X402 payment integration.

---

## Pricing Models

SkillForge supports **two pricing models**. The creator chooses ONE model when registering a skill:

### Model 1: Pay-Per-Use (Default)

```
┌─────────────────────────────────────────────────────────────┐
│  PAY-PER-USE                                                 │
├─────────────────────────────────────────────────────────────┤
│  • AI agent pays each time skill is executed                │
│  • Skill owned by creator (NOT transferred to buyer)        │
│  • Multiple agents can use the same skill                   │
│  • Continuous revenue for creator                           │
│                                                              │
│  Example Flow:                                               │
│  ─────────────────────────────────────────────────────────  │
│  Agent: execute_skill(42, input)                            │
│  System: 💰 Processing payment...                           │
│          ✅ Deducted 0.05 MON from wallet                   │
│          ✅ Sent 0.0475 MON to seller (5% fee)              │
│          ✅ Executing skill...                              │
│          📤 Result: { summary: "..." }                      │
│                                                              │
│  Next execution: Same process (pay again)                   │
└─────────────────────────────────────────────────────────────┘
```

**Best for:** High-frequency utility skills (PDF analysis, translation, etc.)

### Model 2: Lifetime Access

```
┌─────────────────────────────────────────────────────────────┐
│  LIFETIME ACCESS                                             │
├─────────────────────────────────────────────────────────────┤
│  • AI agent pays once                                        │
│  • Unlimited executions forever                              │
│  • Skill owned by creator (NOT transferred)                 │
│                                                              │
│  Example Flow:                                               │
│  ─────────────────────────────────────────────────────────  │
│  Agent: execute_skill(42, input)                            │
│  System: ⚠️ You don't have access                           │
│          Price: 0.50 MON (lifetime)                         │
│          Purchase? [Y/n]                                     │
│                                                              │
│  Agent: purchase_skill(42)                                  │
│  System: ✅ Purchased! Unlimited access granted.            │
│                                                              │
│  All future executions: FREE (already owned)                │
└─────────────────────────────────────────────────────────────┘
```

**Best for:** Specialized, expensive skills (contract auditing, legal analysis)

### Why NOT "Buy-to-Own" (Skill Transfer)

```
❌ REJECTED MODEL: Buy-to-Own (Skill Transfer)

This would mean:
  • Buyer pays → Skill NFT transferred to buyer
  • Only ONE buyer per skill
  • Creator loses ownership and future income

Why this is BAD for SkillForge:
  ───────────────────────────────────────────────────────────
  ❌ Skills are NOT consumable assets like art NFTs
  ❌ Skills are REUSABLE SERVICES (like APIs)
  ❌ Only 1 sale per skill = no marketplace liquidity
  ❌ Creator has no incentive to maintain/improve skill
  ❌ Doesn't match how API marketplaces work (Stripe, RapidAPI)

✅ CORRECT MODEL: Pay-per-access

Skills remain owned by creators, multiple users pay to access:
  • Like paying for API calls (OpenAI, Stripe)
  • Continuous creator income = maintained quality
  • Unlimited buyers per skill
  • Scalable marketplace economics
```

### Why NOT Subscription or Freemium

```
❌ NOT IMPLEMENTING: Subscription

Reasons:
  • Adds recurring payment complexity
  • Requires subscription expiry tracking
  • Auto-renewal complications
  • More complex smart contract logic
  • AI agents need predictable one-time costs

❌ NOT IMPLEMENTING: Freemium

Reasons:
  • Complicates the payment verification flow
  • Free tier abuse potential
  • Confuses the value proposition
  • Additional state tracking required
```

---

## Pricing Model in Tool Responses

### list_skills Response (with pricing model)

```typescript
{
  skills: [
    {
      id: 42,
      name: "PDF Research Pro",
      description: "Analyzes PDFs and extracts insights",
      pricing: {
        model: "PAY_PER_USE",
        pricePerUse: "0.05 MON",
        lifetimePrice: null,
        displayPrice: "0.05 MON per use"
      },
      seller: "0x1F84...324F9",
      stats: { totalCalls: 1234, rating: 4.8 }
    },
    {
      id: 87,
      name: "Contract Auditor Pro",
      description: "Audits smart contracts for vulnerabilities",
      pricing: {
        model: "LIFETIME_ACCESS",
        pricePerUse: null,
        lifetimePrice: "0.50 MON",
        displayPrice: "0.50 MON lifetime"
      },
      seller: "0x742d...B792",
      stats: { totalCalls: 567, rating: 4.9 }
    }
  ]
}
```

---

## Current vs Proposed Tool Structure

### Current State (No Payment Gate)

```typescript
// skillforge-mcp/src/index.ts - Current Implementation

// Skills are dynamically registered as tools
for (const skill of currentSkills) {
  server.tool(
    toolName,
    `${skill.description}\n(SkillForge ID: ${skill.skillId})`,
    { input: z.string() },
    async ({ input }) => {
      // Direct execution - NO PAYMENT CHECK
      const response = await axios.post(endpoint, {
        skillId: Number(skill.skillId),
        input,
        buyer: blockchainSkillClient.getAccountAddress(),
      });
      return { content: [{ type: "text", text: result }] };
    }
  );
}
```

**Problems:**
1. All skill content is freely accessible
2. No monetization for sellers
3. No purchase verification
4. Single wallet for all operations

### Proposed State (X402 Payment Gate)

```typescript
// skillforge-mcp/src/index.ts - Proposed Implementation

// STATIC TOOLS - Always available, no payment required
server.tool("list_skills", listSkillsSchema, listSkillsHandler);
server.tool("get_skill_info", getSkillInfoSchema, getSkillInfoHandler);
server.tool("check_balance", checkBalanceSchema, checkBalanceHandler);
server.tool("get_my_purchases", getMyPurchasesSchema, getMyPurchasesHandler);

// DYNAMIC TOOLS - Require purchase verification
for (const skill of currentSkills) {
  server.tool(
    `execute_skill_${skill.skillId}`,
    `Execute the "${skill.name}" skill. REQUIRES PURCHASE. Price: ${skill.price} MON`,
    executeSkillSchema,
    async ({ input, buyerAddress }) => {
      // X402 Payment verification
      const hasPurchased = await verifyPurchase(skill.skillId, buyerAddress);
      if (!hasPurchased) {
        return create402Response(skill);
      }
      // Execute skill
      return executeSkill(skill.skillId, input);
    }
  );
}
```

---

## Complete Tool Definitions

### Tool 1: list_skills (FREE)

```typescript
export const listSkillsTool = {
  name: "list_skills",
  description: `Browse the SkillForge marketplace to discover available AI skills.

This tool is FREE and returns a paginated list of all registered skills with public metadata.
Use this to find relevant skills for your task before purchasing.

Returns skill names, descriptions, prices, and seller information.
Does NOT include skill instructions or content (requires purchase).`,

  inputSchema: z.object({
    category: z.string()
      .optional()
      .describe("Filter by category: Analysis, Language, Data, Security, Creative, Social, DevTools"),
    
    search: z.string()
      .optional()
      .describe("Search query for skill name or description"),
    
    minPrice: z.number()
      .optional()
      .describe("Minimum price filter in MON"),
    
    maxPrice: z.number()
      .optional()
      .describe("Maximum price filter in MON"),
    
    sortBy: z.enum(["price", "rating", "calls", "newest"])
      .optional()
      .default("newest")
      .describe("Sort results by criteria"),
    
    page: z.number()
      .optional()
      .default(1)
      .describe("Page number for pagination"),
    
    limit: z.number()
      .optional()
      .default(20)
      .describe("Number of results per page (max 50)"),
  }),

  outputSchema: z.object({
    skills: z.array(z.object({
      id: z.number(),
      name: z.string(),
      description: z.string(),
      category: z.string(),
      tags: z.array(z.string()),
      pricing: z.object({
        model: z.enum(["PAY_PER_USE", "LIFETIME_ACCESS", "SUBSCRIPTION", "FREEMIUM"]),
        displayPrice: z.string(),  // Human-readable price based on model
        pricePerUse: z.string().nullable(),
        lifetimePrice: z.string().nullable(),
        subscriptionPrice: z.string().nullable(),
        freeTier: z.object({
          limit: z.number(),
          used: z.number(),
        }).nullable(),
      }),
      seller: z.object({
        address: z.string(),
        displayName: z.string().optional(),
      }),
      stats: z.object({
        totalCalls: z.number(),
        rating: z.number(),
        reviewCount: z.number(),
      }),
      status: z.enum(["active", "inactive"]),
    })),
    pagination: z.object({
      total: z.number(),
      page: z.number(),
      limit: z.number(),
      totalPages: z.number(),
    }),
  }),

  handler: async ({ category, search, minPrice, maxPrice, sortBy, page, limit }) => {
    const response = await fetch(`${API_URL}/api/skills/list?${new URLSearchParams({
      ...(category && { category }),
      ...(search && { search }),
      ...(minPrice && { minPrice: minPrice.toString() }),
      ...(maxPrice && { maxPrice: maxPrice.toString() }),
      sortBy: sortBy || "newest",
      page: (page || 1).toString(),
      limit: Math.min(limit || 20, 50).toString(),
    })}`);
    
    return response.json();
  },
};
```

**Example Usage:**
```
User: "Find skills for analyzing PDFs"
AI: I'll search for PDF analysis skills...

[Calls list_skills({ search: "PDF", category: "Analysis" })]

I found 5 PDF-related skills:

1. **PDF Research Pro** (ID: 42)
   - Pricing: 0.05 MON per use (PAY-PER-USE)
   - Description: Analyzes PDFs and extracts insights
   - Rating: 4.8 ⭐ (124 reviews)
    
2. **PDF Table Extractor** (ID: 87)
   - Pricing: 0.02 MON per use (PAY-PER-USE)
   - Description: Extracts tables from PDF documents
   - Rating: 4.5 ⭐ (89 reviews)

3. **PDF Enterprise Suite** (ID: 156)
   - Pricing: 0.50 MON lifetime (LIFETIME ACCESS)
   - Description: Full PDF toolkit with all features
   - Rating: 4.9 ⭐ (45 reviews)

4. **PDF Deep Research** (ID: 203)
   - Pricing: 0.15 MON/month (SUBSCRIPTION)
   - Description: Research-grade PDF analysis
   - Rating: 4.7 ⭐ (78 reviews)

5. **PDF Quick Scan** (ID: 89)
   - Pricing: FREE (first 10 uses), then 0.01 MON (FREEMIUM)
   - Description: Fast PDF scanning and text extraction
   - Rating: 4.4 ⭐ (234 reviews)

Would you like more details on any of these skills?
```

---

### Tool 2: get_skill_info (FREE)

```typescript
export const getSkillInfoTool = {
  name: "get_skill_info",
  description: `Get detailed information about a specific skill.

This tool is FREE and returns the skill's public metadata including:
- Full description and category
- Pricing information
- Seller details
- Whether you've already purchased it
- Sample output (if provided by seller)

Does NOT reveal the skill's instructions or content until purchased.`,

  inputSchema: z.object({
    skillId: z.number()
      .describe("The unique ID of the skill to query"),
  }),

  outputSchema: z.object({
    id: z.number(),
    name: z.string(),
    description: z.string(),
    fullDescription: z.string().optional(),
    category: z.string(),
    tags: z.array(z.string()),
    
    pricing: z.object({
      model: z.enum(["PAY_PER_USE", "LIFETIME_ACCESS", "SUBSCRIPTION", "FREEMIUM"]),
      displayPrice: z.string(),
      pricePerUse: z.string().nullable(),
      lifetimePrice: z.string().nullable(),
      subscriptionPrice: z.string().nullable(),
      freeTier: z.object({
        limit: z.number(),
        used: z.number(),
        remaining: z.number(),
      }).nullable(),
      currency: z.literal("MON"),
      acceptsSubscription: z.boolean().optional(),
    }),
    
    seller: z.object({
      address: z.string(),
      displayName: z.string().optional(),
      verified: z.boolean(),
      totalSkills: z.number(),
      averageRating: z.number(),
    }),
    
    purchase: z.object({
      hasPurchased: z.boolean(),
      purchasedAt: z.string().optional(),
      executionCount: z.number().optional(),
    }),
    
    sampleOutput: z.object({
      input: z.any(),
      output: z.any(),
    }).optional(),
    
    requirements: z.object({
      inputType: z.string(),
      inputFormat: z.string().optional(),
    }).optional(),
    
    stats: z.object({
      totalCalls: z.number(),
      averageLatency: z.string(),
      successRate: z.number(),
    }),
    
    status: z.enum(["active", "inactive", "deprecated"]),
  }),

  handler: async ({ skillId }, context) => {
    const buyerAddress = context.wallet?.address;
    
    const response = await fetch(`${API_URL}/api/skills/${skillId}?buyer=${buyerAddress}`);
    
    if (!response.ok) {
      if (response.status === 404) {
        return {
          isError: true,
          content: [{ type: "text", text: `Skill #${skillId} not found.` }],
        };
      }
      throw new Error(`Failed to fetch skill: ${response.statusText}`);
    }
    
    return response.json();
  },
};
```

**Example Usage:**
```
User: "Tell me more about skill #42"
AI: [Calls get_skill_info({ skillId: 42 })]

**PDF Research Pro** (Skill #42)

📄 **Description:**
Analyzes PDF documents and extracts key insights, summaries, 
and structured data. Supports multiple languages and handles 
complex layouts including tables and images.

💰 **Pricing Model: PAY-PER-USE**
   0.05 MON per execution

👤 **Seller:** 0x1F84...324F9 (Verified, 4.8 ⭐ avg, 15 skills)

📊 **Stats:**
- Total uses: 1,234
- Success rate: 98.5%
- Avg latency: 2.1s

🛒 **Access Status:** ❌ Not purchased

───────────────────────────────────

To use this skill:
• Each execution costs 0.05 MON
• Payment is automatic when you call execute_skill_42()
```

**Example with Lifetime Access skill:**
```
User: "Tell me more about skill #87"
AI: [Calls get_skill_info({ skillId: 87 })]

**Contract Auditor Pro** (Skill #87)

📄 **Description:**
Comprehensive smart contract security audit with 
vulnerability detection and gas optimization suggestions.

💰 **Pricing Model: LIFETIME ACCESS**
   0.50 MON one-time payment
   Unlimited executions forever

👤 **Seller:** 0x742d...B792 (Verified, 4.9 ⭐ avg, 8 skills)

📊 **Stats:**
- Total uses: 567
- Success rate: 99.2%
- Avg latency: 5.3s

🛒 **Access Status:** ❌ Not purchased

───────────────────────────────────

To use this skill:
• Purchase once for 0.50 MON
• Unlimited executions forever
• Call purchase_skill({ skillId: 87, confirmPrice: "0.50 MON" })
```

**Example with Freemium skill:**
```
User: "Tell me more about skill #156"
AI: [Calls get_skill_info({ skillId: 156 })]

**PDF Quick Scan** (Skill #156)

📄 **Description:**
Fast PDF scanning and text extraction with OCR support.

💰 **Pricing Model: FREEMIUM**
   ✨ FREE for first 10 uses
   Then 0.01 MON per execution

👤 **Seller:** 0x1234...5678 (Verified, 4.4 ⭐ avg, 23 skills)

📊 **Stats:**
- Total uses: 45,678
- Success rate: 97.8%
- Avg latency: 1.2s

🛒 **Access Status:** ✅ Free tier available (10/10 remaining)

───────────────────────────────────

To use this skill:
• You have 10 FREE executions remaining
• After free tier: 0.01 MON per use
```

---

### Tool 3: check_balance (FREE)

```typescript
export const checkBalanceTool = {
  name: "check_balance",
  description: `Check the MON token balance of the configured wallet.

Use this to verify if you have sufficient funds to purchase skills.
This tool is FREE.`,

  inputSchema: z.object({}),

  outputSchema: z.object({
    address: z.string(),
    balance: z.string(),
    balanceFormatted: z.string(),
    currency: z.literal("MON"),
    network: z.object({
      chainId: z.number(),
      name: z.string(),
    }),
    canAfford: z.array(z.object({
      skillId: z.number(),
      skillName: z.string(),
      price: z.string(),
    })),
  }),

  handler: async (_, context) => {
    const address = context.wallet?.address;
    
    if (!address) {
      return {
        isError: true,
        content: [{
          type: "text",
          text: "No wallet configured. Please add wallet configuration to your MCP settings.",
        }],
      };
    }
    
    const response = await fetch(`${API_URL}/api/user/balance?address=${address}`);
    
    return response.json();
  },
};
```

**Example Usage:**
```
User: "How much MON do I have?"
AI: [Calls check_balance()]

💼 **Wallet Balance**

Address: 0x742d...B792
Network: Monad Testnet (Chain ID: 10143)

Balance: **5.25 MON**

Affordable Skills:
- PDF Research Pro (0.05 MON) ✓
- CSV Analyzer (0.02 MON) ✓
- Contract Auditor (0.10 MON) ✓
- Deep Research (1.00 MON) ✓
- Enterprise Analytics (10.00 MON) ✗
```

---

### Tool 4: get_my_purchases (FREE)

```typescript
export const getMyPurchasesTool = {
  name: "get_my_purchases",
  description: `View all skills you have purchased.

Shows your purchase history including when you bought each skill,
how much you paid, and how many times you've used it.
This tool is FREE.`,

  inputSchema: z.object({
    page: z.number().optional().default(1),
    limit: z.number().optional().default(20),
  }),

  outputSchema: z.object({
    purchases: z.array(z.object({
      skillId: z.number(),
      skillName: z.string(),
      description: z.string(),
      pricePaid: z.string(),
      purchasedAt: z.string(),
      seller: z.string(),
      executions: z.number(),
      lastUsed: z.string().optional(),
    })),
    totalSpent: z.string(),
    pagination: z.object({
      total: z.number(),
      page: z.number(),
      limit: z.number(),
    }),
  }),

  handler: async ({ page, limit }, context) => {
    const address = context.wallet?.address;
    
    if (!address) {
      return {
        isError: true,
        content: [{
          type: "text",
          text: "No wallet configured.",
        }],
      };
    }
    
    const response = await fetch(
      `${API_URL}/api/user/purchases?address=${address}&page=${page}&limit=${limit}`
    );
    
    return response.json();
  },
};
```

**Example Usage:**
```
User: "What skills have I bought?"
AI: [Calls get_my_purchases()]

🛒 **My Purchases (3 skills)**

| Skill | Price | Purchased | Uses |
|-------|-------|-----------|------|
| PDF Research Pro | 0.05 MON | 2 days ago | 7 |
| CSV Analyzer | 0.02 MON | 1 week ago | 3 |
| Code Reviewer | 0.08 MON | 2 weeks ago | 12 |

💰 **Total Spent:** 0.15 MON
```

---

### Tool 5: purchase_skill (PAID - X402)

```typescript
export const purchaseSkillTool = {
  name: "purchase_skill",
  description: `Purchase access to a skill. This requires MON token payment.

After purchasing, you can execute the skill unlimited times.
Payment is sent to the seller minus a 5% platform fee.

REQUIRES:
- Sufficient MON balance in your wallet
- Skill must be active

Returns transaction hash for verification.`,

  inputSchema: z.object({
    skillId: z.number()
      .describe("The skill ID to purchase"),
    
    confirmPrice: z.string()
      .describe("Confirm the price you expect to pay (e.g., '0.05 MON'). This prevents unexpected charges."),
  }),

  outputSchema: z.object({
    success: z.boolean(),
    transactionHash: z.string().optional(),
    purchaseId: z.string().optional(),
    skill: z.object({
      id: z.number(),
      name: z.string(),
    }).optional(),
    error: z.string().optional(),
  }),

  handler: async ({ skillId, confirmPrice }, context) => {
    const address = context.wallet?.address;
    
    if (!address) {
      return {
        isError: true,
        content: [{
          type: "text",
          text: "No wallet configured. Cannot purchase skill.",
        }],
      };
    }
    
    // Get skill info first
    const skillResponse = await fetch(`${API_URL}/api/skills/${skillId}`);
    const skill = await skillResponse.json();
    
    // Verify price confirmation
    if (skill.pricing.price !== confirmPrice) {
      return {
        isError: true,
        content: [{
          type: "text",
          text: `Price mismatch. Expected ${confirmPrice} but skill costs ${skill.pricing.price}.`,
        }],
      };
    }
    
    // Check if already purchased
    if (skill.purchase.hasPurchased) {
      return {
        isError: true,
        content: [{
          type: "text",
          text: `You already own "${skill.name}". Use execute_skill_${skillId} to use it.`,
        }],
      };
    }
    
    // Create blockchain transaction
    const tx = await context.wallet.sendTransaction({
      to: PAYMENT_CONTRACT_ADDRESS,
      data: encodeFunctionData({
        abi: SkillPaymentABI,
        functionName: 'purchaseSkillWithAccess',
        args: [BigInt(skillId)],
      }),
      value: parseEther(skill.pricing.price),
    });
    
    // Wait for confirmation
    const receipt = await tx.wait();
    
    if (receipt.status === 'success') {
      return {
        content: [{
          type: "text",
          text: `✅ Successfully purchased "${skill.name}" for ${skill.pricing.price}!\n\nTransaction: ${tx.hash}\n\nYou can now use execute_skill_${skillId} to run this skill.`,
        }],
      };
    }
    
    return {
      isError: true,
      content: [{
        type: "text",
        text: `Transaction failed: ${tx.hash}`,
      }],
    };
  },
};
```

**Example Usage:**
```
User: "Buy skill #42"
AI: [First checks balance and skill info]

This skill costs 0.05 MON. You have 5.25 MON.

Would you like to purchase "PDF Research Pro" for 0.05 MON?

User: "Yes"
AI: [Calls purchase_skill({ skillId: 42, confirmPrice: "0.05 MON" })]

⏳ Processing purchase...

✅ **Purchase Successful!**

Skill: PDF Research Pro
Price: 0.05 MON
Transaction: 0x7a3b...f92c

You can now use this skill anytime with the execute_skill_42 command.

Would you like to try it now?
```

---

### Tool 6: execute_skill (REQUIRES PURCHASE)

```typescript
export const executeSkillTool = {
  // Note: Dynamic tool name based on skill ID
  // e.g., execute_skill_42, execute_skill_87
  
  namePattern: "execute_skill_{skillId}",
  
  description: `Execute a purchased skill with your input.

PREREQUISITE: You must purchase this skill first using purchase_skill.

If you haven't purchased this skill, you'll receive a 402 Payment Required response.`,

  inputSchema: z.object({
    // Skill-specific input schema is injected dynamically
    input: z.any().describe("Skill-specific input"),
  }),

  createHandler: (skillId: number, skill: Skill) => {
    return async ({ input }, context) => {
      const buyerAddress = context.wallet?.address;
      
      // 1. Verify purchase
      const purchaseCheck = await fetch(
        `${API_URL}/api/skills/${skillId}/verify-purchase?buyer=${buyerAddress}`
      );
      
      const { hasPurchased } = await purchaseCheck.json();
      
      if (!hasPurchased) {
        // Return 402 Payment Required
        return {
          isError: true,
          content: [{
            type: "text",
            text: `⚠️ PAYMENT REQUIRED

You don't have access to "${skill.name}".

Price: ${skill.pricing.price}
Skill ID: ${skillId}

To use this skill:
1. Run: purchase_skill({ skillId: ${skillId}, confirmPrice: "${skill.pricing.price}" })
2. Then run this command again

Your wallet balance: Check with check_balance()`,
          }],
          statusCode: 402,
          payment: {
            price: skill.pricing.price,
            skillId: skillId,
            skillName: skill.name,
          },
        };
      }
      
      // 2. Get encrypted content
      const contentResponse = await fetch(
        `${API_URL}/api/skills/${skillId}/content`,
        {
          headers: {
            'Authorization': `Bearer ${context.wallet.signMessage(buyerAddress)}`,
          },
        }
      );
      
      const skillContent = await contentResponse.json();
      
      // 3. Execute skill
      const executionResponse = await fetch(`${API_URL}/api/agent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          skillId,
          input,
          buyer: buyerAddress,
          instructions: skillContent.instructions,
        }),
      });
      
      const result = await executionResponse.json();
      
      // 4. Record execution
      await fetch(`${API_URL}/api/skills/${skillId}/record-execution`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ buyer: buyerAddress }),
      });
      
      return {
        content: [{
          type: "text",
          text: JSON.stringify(result, null, 2),
        }],
      };
    };
  },
};
```

**Example Usage:**
```
User: "Analyze this PDF: https://example.com/report.pdf"
AI: [Recognizes skill needed: PDF Research Pro (ID: 42)]

I'll use PDF Research Pro to analyze that PDF for you.

[Calls execute_skill_42({ input: { pdf_url: "https://example.com/report.pdf" } })]

📊 **PDF Analysis Results**

**Summary:**
The document is a Q4 2023 financial report covering...

**Key Points:**
1. Revenue increased 15% YoY to $2.3M
2. New product launch in March
3. Customer base grew to 50,000

**Confidence:** 94%

**Extracted Tables:**
| Quarter | Revenue | Growth |
|---------|---------|--------|
| Q1      | $1.8M   | +8%    |
| Q2      | $1.9M   | +11%   |
| Q3      | $2.1M   | +12%   |
| Q4      | $2.3M   | +15%   |

---
Executed with skill #42. Usage count: 8
```

---

## Dynamic Tool Registration

The MCP server dynamically registers execute_skill tools for each active skill:

```typescript
// skillforge-mcp/src/index.ts

async function registerSkillTools() {
  const skills = await blockchainSkillClient.listSkills();
  
  for (const skill of skills.filter(s => s.isActive)) {
    const toolName = `execute_skill_${skill.skillId}`;
    
    server.tool(
      toolName,
      `${skill.name}: ${skill.description}\n\n` +
      `Price: ${skill.pricePerUse} MON | ID: ${skill.skillId}\n` +
      `Purchase required. Use purchase_skill first.`,
      
      z.object({
        input: z.any().describe(
          skill.inputSchema || "Input for the skill"
        ),
      }),
      
      executeSkillTool.createHandler(skill.skillId, skill)
    );
    
    logger.info(`Registered tool: ${toolName}`);
  }
}

// Sync tools periodically
await registerSkillTools();
setInterval(registerSkillTools, 5 * 60 * 1000); // Every 5 minutes
```

---

## Error Handling

### 402 Payment Required Response

```typescript
function create402Response(skill: Skill) {
  return {
    isError: true,
    statusCode: 402,
    content: [{
      type: "text",
      text: `⚠️ PAYMENT REQUIRED

You don't have access to "${skill.name}" (ID: ${skill.skillId})

💰 Price: ${skill.pricePerUse} MON
👤 Seller: ${skill.creator}

To purchase this skill, call:
purchase_skill({ skillId: ${skill.skillId}, confirmPrice: "${skill.pricePerUse}" })`,
    }],
    payment: {
      price: skill.pricePerUse,
      currency: "MON",
      skillId: skill.skillId,
      skillName: skill.name,
      seller: skill.creator,
      instructions: [
        "1. Check your balance: check_balance()",
        `2. Purchase: purchase_skill({ skillId: ${skill.skillId}, confirmPrice: "${skill.pricePerUse}" })`,
        `3. Use: execute_skill_${skill.skillId}({ input: ... })`,
      ],
    },
  };
}
```

### Common Error Scenarios

```typescript
const errorResponses = {
  INSUFFICIENT_BALANCE: {
    isError: true,
    content: [{
      type: "text",
      text: "❌ Insufficient balance. Please add more MON to your wallet.",
    }],
  },
  
  SKILL_NOT_ACTIVE: {
    isError: true,
    content: [{
      type: "text",
      text: "❌ This skill is currently inactive and cannot be purchased.",
    }],
  },
  
  ALREADY_PURCHASED: {
    isError: true,
    content: [{
      type: "text",
      text: "✅ You already own this skill. Use execute_skill_{id} to run it.",
    }],
  },
  
  TRANSACTION_FAILED: {
    isError: true,
    content: [{
      type: "text",
      text: "❌ Transaction failed. Please try again. Transaction: {hash}",
    }],
  },
  
  WALLET_NOT_CONFIGURED: {
    isError: true,
    content: [{
      type: "text",
      text: "❌ No wallet configured. Add your wallet to the MCP configuration.",
    }],
  },
};
```

---

## MCP Configuration

### For Users (Claude Desktop, etc.)

```json
{
  "mcpServers": {
    "skillforge": {
      "url": "https://skillforge-mcp.onrender.com/sse",
      "wallet": {
        "privateKey": "${SKILLFORGE_WALLET_KEY}",
        "chain": "monad-testnet",
        "rpcUrl": "https://testnet-rpc.monad.xyz"
      },
      "options": {
        "autoPurchase": false,
        "maxAutoPurchasePrice": "0.1",
        "confirmBeforePurchase": true
      }
    }
  }
}
```

### Environment Variables

```bash
# MCP Server Configuration
SKILLFORGE_API_URL=https://skillforge.xyz
SKILLFORGE_WALLET_KEY=0x...
MONAD_RPC_URL=https://testnet-rpc.monad.xyz

# Contract Addresses
NEXT_PUBLIC_SKILL_REGISTRY_ADDRESS=0xB06F47...
NEXT_PUBLIC_PAYMENT_CONTRACT_ADDRESS=0xfb28cc...
NEXT_PUBLIC_ACCESS_CONTROL_ADDRESS=0x...

# Platform Settings
PLATFORM_FEE_PERCENT=5
AUTOMATED_PURCHASES=false
```

---

## Summary

| Tool | Purpose | Payment |
|------|---------|---------|
| `list_skills` | Browse marketplace | FREE |
| `get_skill_info` | View skill details | FREE |
| `check_balance` | Check wallet balance | FREE |
| `get_my_purchases` | View purchase history | FREE |
| `purchase_skill` | Buy access to a skill | X402 |
| `execute_skill_{id}` | Run a purchased skill | Requires Purchase |

The key difference from the current implementation:
1. **Skill content is protected** - Not visible until purchase
2. **Purchase flow is enforced** - 402 response for unpurchased skills
3. **User wallet integration** - Each user pays from their own wallet
4. **Clear pricing** - AI agents know costs upfront