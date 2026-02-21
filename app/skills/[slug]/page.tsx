'use client'

import React from "react";
import Link from "next/link";
import {
    Star, Shield, Zap,
    Terminal, Activity,
    DollarSign, Clock, Layout, Check, Loader2, AlertCircle, Copy, CheckCircle
} from "lucide-react";
import { useSkills } from "../../lib/hooks/useSkills";
import { usePurchaseSkill } from "../../lib/hooks/usePurchaseSkill";
import { useAccount, useReadContract } from "wagmi";
import { formatEther } from "viem";
import { AccessControlABI } from "../../lib/contracts/AccessControlABI";

export default function SkillDetail({ params }: { params: Promise<{ slug: string }> }) {
    const resolvedParams = React.use(params);
    const slug = resolvedParams.slug;

    const { address } = useAccount();
    const { skills: enrichedSkills, isLoading, error } = useSkills();
    const { purchaseSkill, hash, transactionId, isPending, isSuccess, error: purchaseError } = usePurchaseSkill();
    const [showSuccess, setShowSuccess] = React.useState(false);
    const [copied, setCopied] = React.useState(false);

    // Parse skill ID from slug (supports "42", "skill-42", "blockchain-42")
    const skillId = React.useMemo(() => {
        const match = slug.match(/(\d+)$/);
        return match ? parseInt(match[1]) : null;
    }, [slug]);

    // Find matching skill from blockchain data
    const skill = React.useMemo(() => {
        if (!enrichedSkills || skillId === null) return null;
        return enrichedSkills.find((s: any) => Number(s.skillId) === skillId) || null;
    }, [enrichedSkills, skillId]);

    // Check if user has purchased this skill
    const { data: hasPurchased } = useReadContract({
        address: AccessControlABI.contractAddress as `0x${string}`,
        abi: AccessControlABI.abi,
        functionName: "hasPurchased",
        args: skillId !== null && address
            ? [BigInt(skillId), address]
            : undefined,
        query: {
            enabled: !!address && skillId !== null && !!AccessControlABI.contractAddress,
        },
    });

    // Show success modal after purchase
    React.useEffect(() => {
        if (isSuccess && transactionId) {
            setShowSuccess(true);
        }
    }, [isSuccess, transactionId]);

    const handlePurchase = async () => {
        if (!address) {
            alert("Please connect your wallet first");
            return;
        }
        if (!skill) return;

        try {
            await purchaseSkill(Number(skill.skillId), skill.pricePerUse);
        } catch (error) {
            console.error("Purchase failed:", error);
        }
    };

    const handleCopyConfig = () => {
        const config = `{
  "mcpServers": {
    "skillforge": {
      "type": "sse",
      "url": "${process.env.NEXT_PUBLIC_MCP_SERVER_URL}"
    }
  }
}`;
        navigator.clipboard.writeText(config);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    // Loading state
    if (isLoading) {
        return (
            <main className="min-h-screen bg-black text-white flex items-center justify-center">
                <div className="flex items-center gap-3">
                    <Loader2 className="h-8 w-8 animate-spin text-[#00ffbd]" />
                    <span className="text-slate-400">Loading skill data from blockchain...</span>
                </div>
            </main>
        );
    }

    // Not found state
    if (!skill) {
        return (
            <main className="min-h-screen bg-black text-white flex items-center justify-center">
                <div className="text-center">
                    <AlertCircle className="h-12 w-12 text-slate-600 mx-auto mb-4" />
                    <h2 className="text-xl font-bold mb-2">Skill Not Found</h2>
                    <p className="text-slate-500 mb-6">
                        {skillId !== null
                            ? `Skill #${skillId} was not found on the blockchain.`
                            : `Invalid skill URL: /skills/${slug}`}
                    </p>
                    <Link
                        href="/marketplace"
                        className="text-[#00ffbd] hover:underline text-sm"
                    >
                        ← Back to Marketplace
                    </Link>
                </div>
            </main>
        );
    }

    const priceFormatted = formatEther(skill.pricePerUse ?? BigInt(0));
    const creatorShort = `${skill.creator.slice(0, 6)}...${skill.creator.slice(-4)}`;
    const isOwned = hasPurchased === true;

    return (
        <main className="min-h-screen bg-black text-white selection:bg-[#00ffbd]/30">
            {/* Success Modal */}
            {showSuccess && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
                    <div className="w-full max-w-sm rounded-sm border border-[#00ffbd]/30 bg-neutral-900 p-8 text-center shadow-[0_0_50px_rgba(0,255,189,0.1)]">
                        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-[#00ffbd]/10 text-[#00ffbd]">
                            <Check className="h-8 w-8" />
                        </div>
                        <h3 className="mb-2 text-xl font-black uppercase tracking-tight">Access Granted</h3>
                        <p className="mb-6 text-sm text-slate-400">
                            Skill <span className="text-white font-bold">{skill.name}</span> has been purchased successfully via Monad settlement.
                        </p>
                        {hash && (
                            <div className="mb-6 rounded-sm bg-black/40 p-3 font-mono text-[10px] text-slate-500 border border-white/5">
                                TX: {hash.slice(0, 10)}...{hash.slice(-8)}
                            </div>
                        )}
                        <button
                            onClick={() => setShowSuccess(false)}
                            className="w-full rounded-sm bg-[#00ffbd] py-3 text-xs font-black uppercase tracking-widest text-black hover:bg-white transition-colors"
                        >
                            Dismiss
                        </button>
                    </div>
                </div>
            )}

            <div className="mx-auto max-w-5xl px-4 py-12">
                {/* Header Section */}
                <div className="mb-10 flex flex-col gap-8 md:flex-row md:items-start md:justify-between">
                    <div className="flex flex-col gap-8 md:flex-row">
                        {/* Skill Image */}
                        <div className="md:h-32 md:w-32 max-h-80 rounded-sm overflow-hidden border border-white/10 shadow-2xl shadow-[#00ffbd]/10 bg-neutral-900 shrink-0">
                            <img
                                src={skill.image || `/forge${(Number(skill.skillId) % 3) + 1}.png`}
                                alt={skill.name}
                                className="h-full w-full object-cover"
                            />
                        </div>
                        <div>
                            <div className="mb-2 flex items-center gap-2">
                                <span className="inline-flex items-center gap-2 rounded-full bg-white/5 px-2 py-0.5 text-[9px] font-bold uppercase tracking-widest text-slate-500 border border-white/5">
                                    MCP-Native Skill
                                </span>
                                {isOwned && (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-[#00ffbd]/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-widest text-[#00ffbd] border border-[#00ffbd]/20">
                                        <Check className="h-3 w-3" /> Owned
                                    </span>
                                )}
                            </div>
                            <h1 className="text-4xl font-black uppercase tracking-tighter text-white font-display mb-3 flex items-center gap-3">
                                {skill.name}
                                {skill.isActive && <Shield className="h-6 w-6 text-[#00ffbd]" />}
                            </h1>
                            <div className="flex flex-wrap items-center gap-6 text-xs text-slate-500 font-bold uppercase tracking-widest">
                                <span className="flex items-center gap-1.5 hover:text-white transition-colors">
                                    <Terminal className="h-4 w-4 text-[#00ffbd]" /> {creatorShort}
                                </span>
                                <span className="flex items-center gap-1.5">
                                    <Activity className="h-4 w-4" /> {Number(skill.totalCalls ?? 0)} uses
                                </span>
                                <span className="flex items-center gap-1.5">
                                    ID: {Number(skill.skillId)}
                                </span>
                            </div>
                        </div>
                    </div>

                    <div className="flex flex-col gap-3 min-w-[220px]">
                        {isOwned ? (
                            <div className="group relative flex h-14 items-center justify-center gap-3 rounded-sm bg-emerald-500/20 border border-emerald-500/40 px-6 text-sm font-black uppercase tracking-widest text-emerald-400">
                                <CheckCircle className="h-4 w-4" />
                                Purchased
                            </div>
                        ) : (
                            <button
                                onClick={handlePurchase}
                                disabled={isPending || !address}
                                className="group relative flex h-14 items-center justify-center gap-3 rounded-sm bg-[#00ffbd] px-6 text-sm font-black uppercase tracking-widest text-black transition-all hover:translate-x-1 hover:-translate-y-1 hover:shadow-[-4px_4px_0_white] disabled:opacity-50 disabled:translate-x-0 disabled:translate-y-0 disabled:shadow-none"
                            >
                                {isPending ? (
                                    <>
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                        Settling...
                                    </>
                                ) : !address ? (
                                    <>Connect Wallet</>
                                ) : (
                                    <>Purchase Access — {priceFormatted} USDC</>
                                )}
                            </button>
                        )}
                        <div className="text-center text-[10px] font-bold uppercase tracking-[0.2em] text-slate-600">
                            HTTP 402 Micropayment Required
                        </div>
                        {purchaseError && (
                            <div className="text-center text-xs text-red-400 mt-1">
                                {purchaseError.message.slice(0, 80)}
                            </div>
                        )}
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-12 pt-12 border-t border-white/5">
                    {/* Main Content */}
                    <div className="lg:col-span-2 space-y-12">
                        <section>
                            <h2 className="text-xs font-black uppercase tracking-[0.3em] text-[#00ffbd] mb-6">Description</h2>
                            <p className="text-slate-400 leading-relaxed text-sm lg:text-md">
                                {skill.description}
                            </p>
                        </section>

                        {skill.tags && skill.tags.length > 0 && (
                            <section>
                                <h2 className="text-xs font-black uppercase tracking-[0.3em] text-[#00ffbd] mb-6">Tags</h2>
                                <div className="flex flex-wrap gap-2">
                                    {skill.tags.map((tag: string) => (
                                        <span key={tag} className="text-[10px] uppercase font-mono bg-white/5 px-3 py-1.5 rounded text-slate-400 border border-white/5">
                                            {tag}
                                        </span>
                                    ))}
                                </div>
                            </section>
                        )}

                        <section>
                            <h2 className="text-xs font-black uppercase tracking-[0.3em] text-[#00ffbd] mb-6">Integration Pipeline</h2>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                {[
                                    { step: "01", title: "Config", desc: "Add SkillForge MCP to your CLI" },
                                    { step: "02", title: "Fund Wallet", desc: "Fund Agent's Wallet with USDC" },
                                    { step: "03", title: "Execute", desc: `Agent pays ${priceFormatted} USDC via x402 automatically on execution` },
                                ].map((item) => (
                                    <div key={item.step} className="rounded-sm border border-white/5 bg-white/5 p-4 text-center">
                                        <div className="text-[10px] font-black text-slate-600 mb-1">{item.step}</div>
                                        <div className="text-xs font-bold text-white mb-2">{item.title}</div>
                                        <div className="text-[10px] text-slate-500 leading-tight">{item.desc}</div>
                                    </div>
                                ))}
                            </div>
                        </section>

                        <section>
                            <h2 className="text-xs font-black uppercase tracking-[0.3em] text-[#00ffbd] mb-6">MCP Configuration</h2>
                            <div className="rounded-sm border border-white/5 bg-black p-6 font-mono text-xs text-slate-300 overflow-x-auto shadow-inner relative">
                                <div className="flex items-center justify-between mb-4 border-b border-white/5 pb-2">
                                    <span className="text-slate-600 tracking-widest text-[10px] uppercase">mcp.json</span>
                                    <button
                                        onClick={handleCopyConfig}
                                        className="flex items-center gap-1 text-[10px] text-slate-500 hover:text-[#00ffbd] transition-colors"
                                    >
                                        {copied ? <CheckCircle className="h-3 w-3 text-[#00ffbd]" /> : <Copy className="h-3 w-3" />}
                                        {copied ? "Copied!" : "Copy"}
                                    </button>
                                </div>
                                <pre className="text-[11px] leading-relaxed">{`{
  "mcpServers": {
    "skillforge": {
      "type": "sse",
      "url": "${process.env.NEXT_PUBLIC_MCP_SERVER_URL}"
    }
  }
}`}</pre>
                            </div>
                        </section>

                        <section>
                            <h2 className="text-xs font-black uppercase tracking-[0.3em] text-[#00ffbd] mb-6">Usage Example</h2>
                            <div className="rounded-sm border border-white/5 bg-black p-6 font-mono text-xs text-slate-300 overflow-x-auto shadow-inner">
                                <div className="flex items-center justify-between mb-4 border-b border-white/5 pb-2">
                                    <span className="text-slate-600 tracking-widest text-[10px] uppercase">agent call</span>
                                </div>
                                <div className="space-y-1 text-[11px] leading-relaxed">
                                    <div><span className="text-slate-500">// Agents don't need to manually purchase skills anymore.</span></div>
                                    <div><span className="text-slate-500">// They just need a wallet funded with USDC and they pay per execution.</span></div>
                                    <div className="mt-3"><span className="text-purple-400">await</span> mcp.call(<span className="text-[#00ffbd]">&quot;execute_skill_{Number(skill.skillId)}&quot;</span>, {"{"} <span className="text-blue-400">input</span>: <span className="text-[#00ffbd]">&quot;your input here&quot;</span> {"}"});</div>
                                    <div><span className="text-slate-500">// The X402 protocol handles the ${priceFormatted} USDC payment automatically!</span></div>
                                </div>
                            </div>
                        </section>
                    </div>

                    {/* Sidebar Stats */}
                    <div className="space-y-6">
                        <div className="rounded-xl border border-white/10 bg-neutral-900/30 p-6">
                            <h3 className="text-sm font-bold text-white mb-4 uppercase tracking-wider">Pricing</h3>
                            <div className="flex items-baseline gap-1 mb-2">
                                <span className="text-3xl font-bold text-white">{priceFormatted}</span>
                                <span className="text-sm text-slate-500">USDC</span>
                            </div>
                            <div className="text-xs text-slate-400 mb-6">
                                Billed instantly via HTTP 402 on Monad.
                            </div>
                            <div className="h-px bg-white/10 mb-6" />

                            <div className="space-y-4">
                                <div className="flex justify-between text-xs">
                                    <span className="text-slate-500 flex items-center gap-2"><Activity className="h-3.5 w-3.5" /> Total Calls</span>
                                    <span className="text-white font-mono">{Number(skill.totalCalls ?? 0).toLocaleString()}</span>
                                </div>
                                <div className="flex justify-between text-xs">
                                    <span className="text-slate-500 flex items-center gap-2"><DollarSign className="h-3.5 w-3.5" /> Status</span>
                                    <span className={`font-mono ${skill.isActive ? 'text-emerald-400' : 'text-red-400'}`}>
                                        {skill.isActive ? 'Active' : 'Inactive'}
                                    </span>
                                </div>
                                <div className="flex justify-between text-xs">
                                    <span className="text-slate-500 flex items-center gap-2"><Layout className="h-3.5 w-3.5" /> Category</span>
                                    <span className="text-white font-mono">{skill.category || "General"}</span>
                                </div>
                                <div className="flex justify-between text-xs">
                                    <span className="text-slate-500 flex items-center gap-2"><Terminal className="h-3.5 w-3.5" /> Skill ID</span>
                                    <span className="text-white font-mono">#{Number(skill.skillId)}</span>
                                </div>
                            </div>
                        </div>

                        <div className="rounded-xl border border-white/10 bg-neutral-900/30 p-6">
                            <h3 className="text-sm font-bold text-white mb-4 uppercase tracking-wider">Creator</h3>
                            <div className="flex items-center gap-3">
                                <div className="h-10 w-10 rounded-full bg-gradient-to-tr from-[#00ffbd] to-[#8247e5] border border-white/20" />
                                <div>
                                    <div className="text-sm font-bold text-white">{creatorShort}</div>
                                    <a
                                        href={`${process.env.NEXT_PUBLIC_EXPLORER_URL}/address/${skill.creator}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-[10px] text-[#00ffbd] hover:underline"
                                    >
                                        View on Explorer →
                                    </a>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </main>
    );
}
