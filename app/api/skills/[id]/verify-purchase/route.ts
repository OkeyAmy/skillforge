import { NextRequest, NextResponse } from "next/server";
import { createPublicClient, http } from "viem";
import { monadTestnet } from "viem/chains";
import { AccessControlABI } from "@/app/lib/contracts";

const publicClient = createPublicClient({
    chain: monadTestnet,
    transport: http(process.env.NEXT_PUBLIC_MONAD_RPC_URL),
});

export async function GET(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id } = await params;
        const skillId = parseInt(id);
        const buyer = req.nextUrl.searchParams.get("buyer");

        if (isNaN(skillId) || !buyer) {
            return NextResponse.json(
                { error: "Missing required params: id (number) and buyer (address)" },
                { status: 400 }
            );
        }

        const contractAddress = AccessControlABI.contractAddress as `0x${string}`;

        // Check if the access control contract is deployed
        if (contractAddress === "0x0000000000000000000000000000000000000000") {
            return NextResponse.json({
                hasPurchased: false,
                message: "AccessControl contract not yet deployed",
            });
        }

        const hasPurchased = await publicClient.readContract({
            address: contractAddress,
            abi: AccessControlABI.abi,
            functionName: "hasPurchased",
            args: [BigInt(skillId), buyer as `0x${string}`],
        });

        let purchase = null;
        if (hasPurchased) {
            try {
                const raw = await publicClient.readContract({
                    address: contractAddress,
                    abi: AccessControlABI.abi,
                    functionName: "getPurchase",
                    args: [BigInt(skillId), buyer as `0x${string}`],
                }) as any;

                purchase = {
                    skillId: Number(raw.skillId || raw[0]),
                    buyer: raw.buyer || raw[1],
                    pricePaid: (raw.pricePaid || raw[2]).toString(),
                    purchasedAt: Number(raw.purchasedAt || raw[3]),
                    executionCount: Number(raw.executionCount || raw[4]),
                };
            } catch (e) {
                console.warn("Could not fetch purchase details:", e);
            }
        }

        return NextResponse.json({
            hasPurchased,
            skillId,
            buyer,
            purchase,
        });
    } catch (error) {
        console.error("Verify purchase error:", error);
        return NextResponse.json(
            { error: "Failed to verify purchase" },
            { status: 500 }
        );
    }
}
