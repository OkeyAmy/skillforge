// Load environment variables first
import "./env.js";

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { SSEServerTransport } from "@modelcontextprotocol/sdk/server/sse.js";
import { z } from "zod";
import { blockchainSkillClient, SkillWithMetadata } from "./client/blockchain-skill-client.js";
import axios from "axios";
import { logger } from "./utils/logger.js";
import express from "express";
import cors from "cors";
import { formatEther, createWalletClient, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { monadTestnet } from "viem/chains";

// ============================================================
// X402 THIRDWEB PAYMENT CLIENT SETUP
// Uses the user's funded wallet (PRIVATE_KEY) so the AI agent
// can pay for skill executions via x402 micropayments.
//
// When configuring the MCP, the user must add their PRIVATE_KEY
// to the MCP .env so the AI agent can sign x402 payment
// transactions from the user's wallet automatically.
// ============================================================

import { createThirdwebClient } from "thirdweb";
import { privateKeyToAccount as thirdwebPrivateKeyToAccount } from "thirdweb/wallets";
import { wrapFetchWithPayment } from "thirdweb/x402";
import { defineChain } from "thirdweb/chains";

const MONAD_CHAIN = defineChain(10143);

// Initialised lazily on first use
let _payFetch: typeof globalThis.fetch | null = null;

async function createPaymentFetch(): Promise<typeof globalThis.fetch> {
    try {
        const privateKey = process.env.PRIVATE_KEY;
        if (!privateKey) {
            logger.warn("⚠️  PRIVATE_KEY not set — x402 payments disabled, falling back to plain fetch.");
            logger.warn("   Users must configure PRIVATE_KEY in the MCP .env to enable x402 payments.");
            return globalThis.fetch;
        }

        // Create thirdweb client — use secretKey on server, clientId on client
        const client = createThirdwebClient({
            clientId: process.env.THIRDWEB_CLIENT_ID || "sk_test_x402_agent",
        });

        let pkToUse = privateKey.startsWith("0x") ? privateKey : `0x${privateKey}`;

        const account = thirdwebPrivateKeyToAccount({
            client,
            privateKey: pkToUse as `0x${string}`,
        });

        logger.info(`✅ x402 thirdweb client ready — wallet: ${account.address}`);

        // Create a Wallet-compatible adapter for wrapFetchWithPayment
        // wrapFetchWithPayment requires a Wallet with getAccount() and getChain()
        const walletAdapter = {
            getAccount: () => account,
            getChain: () => MONAD_CHAIN,
            switchChain: async (chain: any) => {
                logger.info(`[x402] Chain switch requested to ${chain.id} (staying on Monad Testnet)`);
            },
        };

        // wrapFetchWithPayment handles the entire 402 flow automatically:
        // 1. Makes the initial request
        // 2. If 402 is returned, parses payment requirements from headers/body
        // 3. Signs the payment using the wallet
        // 4. Retries the request with the signed payment header
        const wrappedFetch = wrapFetchWithPayment(
            globalThis.fetch,
            client,
            walletAdapter as any,
        );

        logger.info("✅ x402 wrapFetchWithPayment ready — 402 responses will be auto-settled");

        return wrappedFetch as unknown as typeof globalThis.fetch;
    } catch (err) {
        logger.warn(`⚠️  Could not initialise thirdweb x402 client (${err}). Falling back to plain fetch.`);
        return globalThis.fetch;
    }
}

async function getPayFetch(): Promise<typeof globalThis.fetch> {
    if (!_payFetch) {
        _payFetch = await createPaymentFetch();
    }
    return _payFetch;
}

// Initialize the MCP server
const server = new McpServer({
    name: "skillforge-mcp",
    version: "2.0.0",
});

// ============================================================
// STATIC TOOLS (Always available, no payment required)
// ============================================================

/**
 * Tool 1: list_skills (FREE)
 * Browse all available skills in the SkillForge marketplace.
 */
server.tool(
    "list_skills",
    `Browse all available skills in the SkillForge marketplace.
Returns a list of skills with public metadata (name, description, price, category).
This is FREE and helps discover relevant skills before purchasing.`,
    {
        category: z.string().optional().describe("Filter by category (e.g. 'Analysis', 'Creative', 'Data')"),
        search: z.string().optional().describe("Search by name or description keyword"),
    },
    async ({ category, search }) => {
        logger.info(`[list_skills] Fetching skills... category=${category || "all"}, search=${search || "none"}`);

        try {
            let skills = await blockchainSkillClient.listSkills();

            // Apply category filter
            if (category) {
                skills = skills.filter((s) =>
                    s.category.toLowerCase().includes(category.toLowerCase())
                );
            }

            // Apply search filter
            if (search) {
                const searchLower = search.toLowerCase();
                skills = skills.filter(
                    (s) =>
                        s.name.toLowerCase().includes(searchLower) ||
                        s.description.toLowerCase().includes(searchLower)
                );
            }

            if (skills.length === 0) {
                return {
                    content: [{
                        type: "text",
                        text: "No skills found matching your criteria. Try browsing without filters.",
                    }],
                };
            }

            const skillList = skills.map((s) => ({
                id: Number(s.skillId),
                name: s.name,
                description: s.description,
                category: s.category,
                price: `${formatEther(s.pricePerUse)} MON`,
                creator: s.creator,
                totalCalls: Number(s.totalCalls),
                tags: s.tags,
            }));

            return {
                content: [{
                    type: "text",
                    text: JSON.stringify({
                        total: skillList.length,
                        skills: skillList,
                        instructions: "Use get_skill_info(skillId) for details, then purchase_skill(skillId) to buy access.",
                    }, null, 2),
                }],
            };
        } catch (error) {
            logger.error("[list_skills] Error:", error);
            return {
                content: [{ type: "text", text: `Error listing skills: ${error}` }],
                isError: true,
            };
        }
    }
);

/**
 * Tool 2: get_skill_info (FREE)
 * Get detailed information about a specific skill.
 */
server.tool(
    "get_skill_info",
    `Get detailed information about a specific skill by ID.
Returns full metadata including description, price, creator, and purchase status.
This is FREE - use it to learn about a skill before purchasing.`,
    {
        skillId: z.number().describe("The skill ID to get info for"),
    },
    async ({ skillId }) => {
        logger.info(`[get_skill_info] Fetching skill #${skillId}`);

        try {
            const skill = await blockchainSkillClient.getSkillInfo(BigInt(skillId));

            if (!skill) {
                return {
                    content: [{ type: "text", text: `Skill #${skillId} not found.` }],
                    isError: true,
                };
            }

            // Check if the MCP wallet has purchased this skill
            const walletAddress = blockchainSkillClient.getAccountAddress();
            const hasPurchased = await blockchainSkillClient.hasPurchased(BigInt(skillId), walletAddress);

            const info = {
                id: Number(skill.skillId),
                name: skill.name,
                description: skill.description,
                category: skill.category,
                tags: skill.tags,
                pricingModel: skill.pricingModel === 0 ? "PAY_PER_USE" : "LIFETIME_ACCESS",
                price: `${formatEther(skill.pricePerUse)} MON`,
                lifetimePrice: `${formatEther(skill.lifetimePrice)} MON`,
                creator: skill.creator,
                isActive: skill.isActive,
                totalCalls: Number(skill.totalCalls),
                purchased: hasPurchased,
                howToUse: hasPurchased
                    ? `You own this skill. Execute it with: execute_skill_${skillId}({ input: "your input" })`
                    : `Purchase first: purchase_skill({ skillId: ${skillId} }), then execute with: execute_skill_${skillId}({ input: "your input" })`,
            };

            return {
                content: [{ type: "text", text: JSON.stringify(info, null, 2) }],
            };
        } catch (error) {
            logger.error("[get_skill_info] Error:", error);
            return {
                content: [{ type: "text", text: `Error getting skill info: ${error}` }],
                isError: true,
            };
        }
    }
);

/**
 * Tool 3: check_balance (FREE)
 * Check the configured wallet's MON balance.
 */
server.tool(
    "check_balance",
    `Check your wallet's MON token balance on Monad Testnet.
Returns the current balance. Use this before purchasing skills to ensure you have enough funds.`,
    {},
    async () => {
        logger.info("[check_balance] Checking balance...");

        try {
            const address = blockchainSkillClient.getAccountAddress();
            const { balance, formatted } = await blockchainSkillClient.getBalance();

            return {
                content: [{
                    type: "text",
                    text: JSON.stringify({
                        address,
                        balance: `${formatted} MON`,
                        balanceWei: balance.toString(),
                        network: "Monad Testnet",
                    }, null, 2),
                }],
            };
        } catch (error) {
            logger.error("[check_balance] Error:", error);
            return {
                content: [{ type: "text", text: `Error checking balance: ${error}` }],
                isError: true,
            };
        }
    }
);

/**
 * Tool 4: get_my_purchases (FREE)
 * View all skills purchased by the configured wallet.
 */
server.tool(
    "get_my_purchases",
    `View all skills you have purchased. Returns a list of purchased skill IDs.
Use this to check what skills you already own before purchasing duplicates.`,
    {},
    async () => {
        logger.info("[get_my_purchases] Fetching purchases...");

        try {
            const address = blockchainSkillClient.getAccountAddress();
            const purchasedIds = await blockchainSkillClient.getUserPurchases(address);

            if (purchasedIds.length === 0) {
                return {
                    content: [{
                        type: "text",
                        text: "You haven't purchased any skills yet. Use list_skills() to browse available skills, then purchase_skill() to buy one.",
                    }],
                };
            }

            // Enrich with skill names
            const purchaseDetails = await Promise.all(
                purchasedIds.map(async (id) => {
                    const skill = await blockchainSkillClient.getSkillInfo(id);
                    const purchaseInfo = await blockchainSkillClient.getPurchaseInfo(id, address);
                    return {
                        skillId: Number(id),
                        name: skill?.name || `Skill #${id}`,
                        category: skill?.category || "Unknown",
                        executionCount: purchaseInfo ? Number(purchaseInfo.executionCount) : 0,
                        executeCommand: `execute_skill_${id}({ input: "your input" })`,
                    };
                })
            );

            return {
                content: [{
                    type: "text",
                    text: JSON.stringify({
                        wallet: address,
                        totalPurchased: purchaseDetails.length,
                        purchases: purchaseDetails,
                    }, null, 2),
                }],
            };
        } catch (error) {
            logger.error("[get_my_purchases] Error:", error);
            return {
                content: [{ type: "text", text: `Error fetching purchases: ${error}` }],
                isError: true,
            };
        }
    }
);

/**
 * Tool 5: purchase_skill (PAID — X402)
 * Purchase access to a skill using MON tokens.
 */
server.tool(
    "purchase_skill",
    `Purchase access to a skill on the SkillForge marketplace.
This requires payment in MON tokens. After purchase, you can execute the skill.
The payment is sent to the skill creator minus a small platform fee.

⚠️ This will deduct MON from your wallet. Check your balance first with check_balance().`,
    {
        skillId: z.number().describe("The skill ID to purchase"),
    },
    async ({ skillId }) => {
        logger.info(`[purchase_skill] Purchasing skill #${skillId}...`);

        try {
            const walletAddress = blockchainSkillClient.getAccountAddress();

            // 1. Check if already purchased
            const alreadyPurchased = await blockchainSkillClient.hasPurchased(BigInt(skillId), walletAddress);
            if (alreadyPurchased) {
                return {
                    content: [{
                        type: "text",
                        text: `✅ You already own skill #${skillId}. Use execute_skill_${skillId}({ input: "your input" }) to run it.`,
                    }],
                };
            }

            // 2. Get skill info for price
            const skill = await blockchainSkillClient.getSkillInfo(BigInt(skillId));
            if (!skill) {
                return {
                    content: [{ type: "text", text: `❌ Skill #${skillId} not found.` }],
                    isError: true,
                };
            }

            if (!skill.isActive) {
                return {
                    content: [{ type: "text", text: `❌ Skill #${skillId} is currently inactive and cannot be purchased.` }],
                    isError: true,
                };
            }

            // 3. Check balance
            const requiredPrice = skill.pricingModel === 0 ? skill.pricePerUse : skill.lifetimePrice;
            const { balance } = await blockchainSkillClient.getBalance();
            if (balance < requiredPrice) {
                return {
                    content: [{
                        type: "text",
                        text: `❌ Insufficient balance. You need ${formatEther(requiredPrice)} MON but only have ${formatEther(balance)} MON.`,
                    }],
                    isError: true,
                };
            }

            // 4. In x402 flow, agents don't "purchase" skills via MON transactions anymore
            // Instead of paying for a lifetime unlock on-chain, they fund their testnet wallet
            // with USDC and pay per execution seamlessly by just calling the tool.

            // We'll keep this tool available but explain the new frictionless payment model.
            return {
                content: [{
                    type: "text",
                    text: JSON.stringify({
                        success: true,
                        message: `✅ Skill "${skill.name}" is a Pay-Per-Use skill integrated with X402. You don't need to manually purchase it upfront anymore!`,
                        instructions: `To execute this skill, simply call execute_skill_${skillId}({ input: "your input" }). The require payment of ${formatEther(requiredPrice)} USDC will be automatically deducted from your wallet and sent securely to the skill creator via the Monad facilitator.`,
                        skillId: skillId,
                        price: `${formatEther(requiredPrice)} USDC/use`,
                    }, null, 2),
                }],
            };
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            logger.error(`[purchase_skill] Error: ${message}`);
            return {
                content: [{
                    type: "text",
                    text: `❌ Purchase failed: ${message}. Check your balance and try again.`,
                }],
                isError: true,
            };
        }
    }
);

// ============================================================
// DYNAMIC TOOLS (Registered per skill, require purchase)
// ============================================================

async function main() {
    logger.info("Starting SkillForge MCP Server v2.0 (SSE Mode)...");

    const registeredTools = new Set<string>();

    async function syncSkills() {
        try {
            logger.info("Synchronizing skills from blockchain...");
            const currentSkills = await blockchainSkillClient.listSkills();

            // Register each active skill as an execute tool
            for (const skill of currentSkills) {
                const toolName = `execute_skill_${skill.skillId}`;

                // Bug 1 Fix: Skip if already registered
                if (registeredTools.has(toolName)) continue;

                server.tool(
                    toolName,
                    `Execute the "${skill.name}" skill.\n` +
                    `${skill.description}\n\n` +
                    `💰 Price: ${formatEther(skill.pricePerUse)} MON | ID: ${Number(skill.skillId)}\n` +
                    `📌 REQUIRES PURCHASE. Use purchase_skill({ skillId: ${Number(skill.skillId)} }) first.`,
                    {
                        input: z.string().describe("Input parameters for the skill execution"),
                    },
                    async ({ input }) => {
                        logger.info(`[${toolName}] Requested execution of "${skill.name}" (ID: ${skill.skillId})`);

                        try {
                            const buyerAddress = blockchainSkillClient.getAccountAddress();

                            // Calculate the required price for the skill
                            const priceInWei = skill.pricingModel === 0 ? skill.pricePerUse : skill.lifetimePrice;

                            // 1. Verify purchase
                            const hasPurchased = await blockchainSkillClient.hasPurchased(
                                skill.skillId,
                                buyerAddress
                            );

                            // For PAY_PER_USE skills (pricingModel === 0), we bypass the local purchase block
                            // because the x402 flow handles payment dynamically per-request.
                            if (!hasPurchased && skill.pricingModel !== 0) {
                                const modelName = skill.pricingModel === 0 ? "Pay-Per-Use" : "Lifetime Access";

                                return {
                                    content: [{
                                        type: "text",
                                        text: JSON.stringify({
                                            status: 402,
                                            error: "Payment Required",
                                            message: `You don't have access to "${skill.name}" (ID: ${Number(skill.skillId)}).`,
                                            pricingModel: modelName,
                                            price: `${formatEther(priceInWei)} MON`,
                                            creator: skill.creator,
                                            instructions: `To use this skill:\n1. Check your balance: check_balance()\n2. Purchase: purchase_skill({ skillId: ${Number(skill.skillId)} })\n3. Then run: ${toolName}({ input: "your input" })`
                                        }, null, 2),
                                    }],
                                    isError: true,
                                };
                            }

                            // 2. Execute skill via x402-protected backend endpoint
                            //    The user's funded wallet auto-pays if a 402 is returned.
                            const apiUrl = process.env.SKILLFORGE_API_URL as string;
                            const x402Endpoint = `${apiUrl}/api/skills/x402-execute`;
                            const directEndpoint = `${apiUrl}/api/agent`;

                            let result: any;

                            try {
                                // Try x402-protected endpoint first (paid, auto-signs)
                                const payFetch = await getPayFetch();
                                const x402Response = await payFetch(x402Endpoint, {
                                    method: "POST",
                                    headers: {
                                        "Content-Type": "application/json",
                                        "x-skill-price": "$" + formatEther(priceInWei),
                                        "x-skill-creator": skill.creator
                                    },
                                    body: JSON.stringify({
                                        skillId: Number(skill.skillId),
                                        input,
                                        buyer: buyerAddress,
                                    }),
                                });

                                if (x402Response.ok) {
                                    result = await x402Response.json();
                                    logger.info(`[${toolName}] x402 payment settled — skill executed via paid endpoint`);
                                } else {
                                    // Fallback: if x402 endpoint is unavailable, try direct agent API
                                    logger.warn(`[${toolName}] x402 endpoint returned ${x402Response.status}, falling back to direct API`);
                                    const directResponse = await axios.post(directEndpoint, {
                                        skillId: Number(skill.skillId),
                                        input,
                                        buyer: buyerAddress,
                                    });
                                    result = directResponse.data;
                                }
                            } catch (fetchErr) {
                                // Fallback: direct agent API
                                logger.warn(`[${toolName}] x402 fetch failed (${fetchErr}), falling back to direct API`);
                                const directResponse = await axios.post(directEndpoint, {
                                    skillId: Number(skill.skillId),
                                    input,
                                    buyer: buyerAddress,
                                    price: formatEther(skill.pricePerUse), // Assuming pricePerUse for direct fallback
                                    payTo: skill.creator,
                                });
                                result = directResponse.data;
                            }

                            // 3. Record execution in AccessControl (only if purchased on-chain)
                            try {
                                if (hasPurchased) {
                                    await blockchainSkillClient.recordExecution(skill.skillId, buyerAddress);
                                } else {
                                    logger.info(`[${toolName}] Execution paid via x402 micropayments - skipping on-chain purchase check.`);
                                }
                            } catch (recordErr) {
                                logger.warn(`Failed to record execution: ${recordErr}`);
                            }

                            return {
                                content: [{
                                    type: "text",
                                    text: `Skill executed successfully!\nResult:\n${JSON.stringify(result, null, 2)}`,
                                }],
                            };

                        } catch (error) {
                            logger.error("Execution error caught in index.ts:", error);
                            let message = "Unknown error";

                            if (error instanceof Error) {
                                message = error.message;
                                if ((error as any).isAxiosError && (error as any).code === 'ECONNREFUSED') {
                                    message = `Backend server unreachable at ${process.env.SKILLFORGE_API_URL || 'localhost:3000'}. Ensure the SkillForge app is running.`;
                                } else if ((error as any).response?.data?.error) {
                                    message = (error as any).response.data.error;
                                }
                            } else if (typeof error === 'string') {
                                message = error;
                            } else {
                                message = JSON.stringify(error);
                            }

                            return {
                                content: [{
                                    type: "text",
                                    text: `Error executing skill "${skill.name}": ${message}`,
                                }],
                                isError: true,
                            };
                        }
                    }
                );

                if (!registeredTools.has(toolName)) {
                    logger.info(`[Sync] Registered tool: ${toolName} — "${skill.name}"`);
                    registeredTools.add(toolName);
                }
            }

            logger.info(`[Sync] Completed. ${currentSkills.length} skills active. ${registeredTools.size} total tools registered.`);
        } catch (error) {
            logger.error("[Sync] Failed to synchronize skills:", error);
        }
    }

    // Initial sync
    await syncSkills();

    // Set up periodic sync (every 5 minutes)
    const SYNC_INTERVAL = 5 * 60 * 1000;
    setInterval(syncSkills, SYNC_INTERVAL);
    logger.info(`Dynamic skill sync enabled (Interval: 5m)`);

    // SSE Setup
    const app = express();
    app.use(cors());

    let transport: SSEServerTransport | null = null;

    app.get("/sse", async (req, res) => {
        logger.info("New SSE connection established");
        transport = new SSEServerTransport("/message", res);
        await server.connect(transport);
    });

    app.post("/message", async (req, res) => {
        if (!transport) {
            res.status(400).send("No active SSE transport");
            return;
        }
        logger.debug("Received message via SSE transport");
        await transport.handlePostMessage(req, res);
    });

    const PORT = process.env.PORT || 3001;
    app.listen(PORT, () => {
        logger.info(`SkillForge MCP v2.0 (SSE) running on port ${PORT}`);
        logger.info(`- SSE Endpoint: http://localhost:${PORT}/sse`);
        logger.info(`- Message Endpoint: http://localhost:${PORT}/message`);
        logger.info(`Static tools: list_skills, get_skill_info, check_balance, get_my_purchases, purchase_skill`);
    });
}

main().catch((error) => {
    logger.error("Fatal error in main():", error);
    process.exit(1);
});
