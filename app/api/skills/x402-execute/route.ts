import { NextRequest, NextResponse } from "next/server";
import { createThirdwebClient } from "thirdweb";
import { facilitator, settlePayment } from "thirdweb/x402";
import { defineChain } from "thirdweb/chains";

// ═══════════════════════════════════════════════════
//  MONAD TESTNET THIRDWEB CONFIGURATION
// ═══════════════════════════════════════════════════

const MONAD_TESTNET = defineChain(10143);
const MONAD_USDC_TESTNET = process.env.NEXT_PUBLIC_MONAD_USDC_TESTNET as string;

// Ensure secrets are set properly 
const SECRET_KEY = process.env.THIRDWEB_SECRET_KEY as string;

const client = createThirdwebClient({
    secretKey: SECRET_KEY,
});

if (!process.env.PAY_TO_ADDRESS && !process.env.SKILLFORGE_WALLET_ADDRESS) {
    console.warn("⚠️ PAY_TO_ADDRESS / SKILLFORGE_WALLET_ADDRESS not set — X402 paywall won't collect payments");
}

const SERVER_WALLET_ADDRESS = (process.env.PAY_TO_ADDRESS || process.env.SKILLFORGE_WALLET_ADDRESS) as string;

// Create Thirdweb Facilitator
const thirdwebX402Facilitator = facilitator({
    client,
    serverWalletAddress: SERVER_WALLET_ADDRESS,
});

// ═══════════════════════════════════════════════════
//  HANDLER — executes the skill after payment settles
// ═══════════════════════════════════════════════════

export async function POST(req: NextRequest): Promise<NextResponse> {
    try {
        const paymentData = req.headers.get("x-payment");
        const headerPrice = req.headers.get("x-skill-price") || "$0.001";
        const headerPayTo = req.headers.get("x-skill-creator") || SERVER_WALLET_ADDRESS;

        // Need the body strictly for skill execution context
        // Due to stream reading constraints, we read it once into text
        const bodyText = await req.text();
        let bodyParsed: any = {};

        try {
            bodyParsed = bodyText ? JSON.parse(bodyText) : {};
        } catch {
            return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
        }

        const { skillId, input, buyer } = bodyParsed;

        if (!skillId) {
            return NextResponse.json(
                { error: "Missing required field: skillId" },
                { status: 400 }
            );
        }

        // Verify and process the payment with custom pricing
        // Use Money format ("$0.001") — the facilitator handles decimal-to-base-unit conversion
        const priceStr = headerPrice.startsWith('$') ? headerPrice : `$${headerPrice}`;

        const result = await settlePayment({
            resourceUrl: req.nextUrl.origin + "/api/skills/x402-execute",
            method: "POST",
            paymentData: paymentData as string,
            network: MONAD_TESTNET,
            price: priceStr,
            payTo: headerPayTo,
            facilitator: thirdwebX402Facilitator,
        });

        if (result.status !== 200) {
            // Payment required or invalid — return 402 with payment requirements
            return NextResponse.json(result.responseBody, {
                status: result.status,
                headers: result.responseHeaders as HeadersInit,
            });
        }

        console.log(`🔐 X402 thirdweb payment verified — executing skill #${skillId}`);

        // Forward to the agent API for actual execution
        const agentApiUrl = `${req.nextUrl.origin}/api/agent`;

        const executionResponse = await fetch(agentApiUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                skillId,
                input: input || "",
                buyer: buyer || "x402-payer",
                transactionId: "x402_payment",
            }),
        });

        if (!executionResponse.ok) {
            throw new Error(`Agent execution failed: ${executionResponse.statusText}`);
        }

        const agentResult = await executionResponse.json();

        return NextResponse.json({
            success: true,
            skillId,
            result: agentResult,
            paidVia: "x402",
            network: "monad-testnet",
            timestamp: new Date().toISOString(),
        });

    } catch (error) {
        console.error("X402 execution error:", error);
        return NextResponse.json(
            { error: "Skill execution failed" },
            { status: 500 }
        );
    }
}
