import { NextRequest, NextResponse } from "next/server";
import { createPublicClient, http } from "viem";
import { monadTestnet } from "viem/chains";
import { AccessControlABI } from "@/app/lib/contracts";

const publicClient = createPublicClient({
    chain: monadTestnet,
    transport: http(process.env.NEXT_PUBLIC_MONAD_RPC_URL),
});

export async function GET(req: NextRequest) {
    try {
        const address = req.nextUrl.searchParams.get("address");

        if (!address) {
            return NextResponse.json(
                { error: "Missing required param: address" },
                { status: 400 }
            );
        }

        const contractAddress = AccessControlABI.contractAddress as `0x${string}`;

        // Check if the access control contract is deployed
        if (contractAddress === "0x0000000000000000000000000000000000000000") {
            return NextResponse.json({
                purchases: [],
                address,
                message: "AccessControl contract not yet deployed",
            });
        }

        const purchasedSkillIds = await publicClient.readContract({
            address: contractAddress,
            abi: AccessControlABI.abi,
            functionName: "getUserPurchases",
            args: [address as `0x${string}`],
        }) as bigint[];

        return NextResponse.json({
            purchases: purchasedSkillIds.map((id) => Number(id)),
            address,
            total: purchasedSkillIds.length,
        });
    } catch (error) {
        console.error("User purchases error:", error);
        return NextResponse.json(
            { error: "Failed to fetch user purchases" },
            { status: 500 }
        );
    }
}
