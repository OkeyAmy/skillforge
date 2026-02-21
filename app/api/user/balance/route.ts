import { NextRequest, NextResponse } from "next/server";
import { createPublicClient, http, formatEther } from "viem";
import { monadTestnet } from "viem/chains";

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

        const balance = await publicClient.getBalance({
            address: address as `0x${string}`,
        });

        return NextResponse.json({
            address,
            balance: balance.toString(),
            balanceFormatted: `${formatEther(balance)} MON`,
            network: "Monad Testnet",
        });
    } catch (error) {
        console.error("Balance check error:", error);
        return NextResponse.json(
            { error: "Failed to check balance" },
            { status: 500 }
        );
    }
}
