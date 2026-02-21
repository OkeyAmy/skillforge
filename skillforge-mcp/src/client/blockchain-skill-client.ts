import {
  createPublicClient,
  createWalletClient,
  http,
  parseAbi,
  parseEventLogs,
  formatEther,
  Account,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { monadTestnet } from "viem/chains";
import { logger } from "../utils/logger.js";
import dotenv from "dotenv";

// Fallback loading for test scripts that don't use index.ts
if (!process.env.PRIVATE_KEY) {
  try {
    const fs = require('fs');
    const path = require('path');
    const dotenv = require('dotenv');
    const envPath = path.resolve(process.cwd(), '.env');
    if (fs.existsSync(envPath)) {
      const envConfig = dotenv.parse(fs.readFileSync(envPath));
      for (const k in envConfig) {
        process.env[k] = envConfig[k];
      }
    }
  } catch (e) {
    // ignore
  }
}

export interface SkillRegistryData {
  skillId: bigint;
  creator: string;
  pricePerUse: bigint;
  lifetimePrice: bigint;
  pricingModel: number;
  metadataURI: string;
  isActive: boolean;
  totalCalls: bigint;
  createdAt: bigint;
}

export interface SkillWithMetadata extends SkillRegistryData {
  name: string;
  description: string;
  category: string;
  image?: string;
  tags: string[];
}

export interface PurchaseInfo {
  skillId: bigint;
  buyer: string;
  pricePaid: bigint;
  purchasedAt: bigint;
  executionCount: bigint;
  exists: boolean;
}

// Minimal ABI for SkillRegistry — must match deployed 9-field Skill struct
const SKILL_REGISTRY_ABI = parseAbi([
  "function getAllSkills() public view returns ((uint256 skillId, address creator, uint256 pricePerUse, uint256 lifetimePrice, uint8 pricingModel, string metadataURI, bool isActive, uint256 totalCalls, uint256 createdAt)[])",
  "function getSkill(uint256 skillId) public view returns ((uint256 skillId, address creator, uint256 pricePerUse, uint256 lifetimePrice, uint8 pricingModel, string metadataURI, bool isActive, uint256 totalCalls, uint256 createdAt))",
  "function getTotalSkills() public view returns (uint256)",
] as const);

// Minimal ABI for SkillPayment (purchaseSkill and events)
const SKILL_PAYMENT_ABI = parseAbi([
  "function purchaseSkill(uint256 skillId) external payable returns (bytes32)",
  "event SkillPurchased(bytes32 indexed transactionId, uint256 indexed skillId, address indexed buyer, uint256 amount)",
] as const);

// Minimal ABI for AccessControl
const ACCESS_CONTROL_ABI = parseAbi([
  "function hasPurchased(uint256 skillId, address buyer) external view returns (bool)",
  "function recordPurchase(uint256 skillId, address buyer, uint256 pricePaid) external",
  "function recordExecution(uint256 skillId, address buyer) external",
  "function getUserPurchases(address buyer) external view returns (uint256[])",
  "function getPurchase(uint256 skillId, address buyer) external view returns (uint256 skillId, address buyer, uint256 pricePaid, uint256 purchasedAt, uint256 executionCount, bool exists)",
] as const);

export class BlockchainSkillClient {
  private publicClient;
  private walletClient;
  private account: Account;
  private registryAddress: string;
  private paymentAddress: string;
  private accessControlAddress: string;
  private metadataCache: Map<string, SkillWithMetadata> = new Map();

  constructor(
    registryAddress: string = process.env.NEXT_PUBLIC_SKILL_REGISTRY_ADDRESS!,
    paymentAddress: string = process.env.NEXT_PUBLIC_PAYMENT_CONTRACT_ADDRESS!,
    rpcUrl: string = process.env.MONAD_RPC_URL || process.env.NEXT_PUBLIC_MONAD_RPC_URL!,
    privateKey: string = process.env.PRIVATE_KEY!,
    accessControlAddress: string = process.env.NEXT_PUBLIC_ACCESS_CONTROL_ADDRESS || "0x0000000000000000000000000000000000000000",
  ) {
    this.registryAddress = (
      registryAddress as `0x${string}`
    ).toLowerCase() as `0x${string}`;
    this.paymentAddress = (
      paymentAddress as `0x${string}`
    ).toLowerCase() as `0x${string}`;
    this.accessControlAddress = (
      accessControlAddress as `0x${string}`
    ).toLowerCase() as `0x${string}`;

    if (!privateKey) {
      throw new Error("PRIVATE_KEY environment variable is required");
    }

    this.account = privateKeyToAccount(privateKey as `0x${string}`);

    this.publicClient = createPublicClient({
      chain: monadTestnet,
      transport: http(rpcUrl),
    });

    this.walletClient = createWalletClient({
      account: this.account,
      chain: monadTestnet,
      transport: http(rpcUrl),
    });

    logger.debug(
      `BlockchainSkillClient initialized. Registry: ${this.registryAddress}, Payment: ${this.paymentAddress}, AccessControl: ${this.accessControlAddress}, Account: ${this.account.address}`,
    );
  }

  // ============ Skill Registry Methods ============

  async listSkills(): Promise<SkillWithMetadata[]> {
    try {
      logger.debug("Fetching all skills from blockchain...");

      const rawSkills = await this.publicClient.readContract({
        address: this.registryAddress as `0x${string}`,
        abi: SKILL_REGISTRY_ABI,
        functionName: "getAllSkills",
      });

      if (!Array.isArray(rawSkills)) {
        throw new Error("getAllSkills did not return an array");
      }

      logger.info(`Found ${rawSkills.length} skills on blockchain`);

      const skillsWithMetadata = await Promise.all(
        rawSkills.map((skill: any) => this.enrichSkillWithMetadata(skill)),
      );

      const activeSkills = skillsWithMetadata.filter((s) => s.isActive);
      logger.info(`${activeSkills.length} active skills available`);

      return activeSkills;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      logger.error(`Failed to list skills from blockchain: ${message}`);
      return [];
    }
  }

  async getSkillInfo(skillId: bigint): Promise<SkillWithMetadata | null> {
    try {
      logger.debug(`Fetching skill #${skillId} from blockchain...`);

      const rawSkill = await this.publicClient.readContract({
        address: this.registryAddress as `0x${string}`,
        abi: SKILL_REGISTRY_ABI,
        functionName: "getSkill",
        args: [skillId],
      });

      return await this.enrichSkillWithMetadata(rawSkill);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      logger.error(`Failed to get skill #${skillId}: ${message}`);
      return null;
    }
  }

  // ============ Payment Methods ============

  async purchaseSkill(skillId: bigint, price: bigint): Promise<string> {
    try {
      logger.info(
        `Purchasing skill #${skillId} for ${price} wei from ${this.account.address}...`,
      );

      const hash = await this.walletClient.writeContract({
        address: this.paymentAddress as `0x${string}`,
        abi: SKILL_PAYMENT_ABI,
        functionName: "purchaseSkill",
        args: [skillId],
        value: price,
      });

      logger.info(`Transaction sent: ${hash}. Waiting for confirmation...`);

      const receipt = await this.publicClient.waitForTransactionReceipt({
        hash,
      });

      if (receipt.status !== "success") {
        throw new Error(`Transaction failed: ${hash}`);
      }

      const logs = parseEventLogs({
        abi: SKILL_PAYMENT_ABI,
        eventName: "SkillPurchased",
        logs: receipt.logs,
      });

      if (logs.length === 0) {
        throw new Error("SkillPurchased event not found in transaction logs");
      }

      const transactionId = logs[0].args.transactionId;
      logger.info(
        `Skill purchased successfully. Transaction ID: ${transactionId}`,
      );

      // Record purchase in AccessControl contract
      if (this.isAccessControlDeployed()) {
        try {
          await this.recordPurchaseOnChain(skillId, this.account.address, price);
          logger.info(`Purchase recorded in AccessControl for skill #${skillId}`);
        } catch (err) {
          logger.warn(`Failed to record purchase in AccessControl: ${err}`);
          // Don't throw — the payment itself succeeded
        }
      }

      return transactionId;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      logger.error(`Failed to purchase skill: ${message}`);
      throw error;
    }
  }

  // ============ Access Control Methods ============

  /**
   * Check if a buyer has purchased a specific skill
   */
  async hasPurchased(skillId: bigint, buyer: string): Promise<boolean> {
    if (!this.isAccessControlDeployed()) {
      logger.warn("AccessControl contract not deployed — returning false");
      return false;
    }

    try {
      const result = await this.publicClient.readContract({
        address: this.accessControlAddress as `0x${string}`,
        abi: ACCESS_CONTROL_ABI,
        functionName: "hasPurchased",
        args: [skillId, buyer as `0x${string}`],
      });
      return result as boolean;
    } catch (error) {
      logger.error(`Failed to check purchase for skill #${skillId}: ${error}`);
      return false;
    }
  }

  /**
   * Get all skill IDs purchased by a buyer
   */
  async getUserPurchases(buyer: string): Promise<bigint[]> {
    if (!this.isAccessControlDeployed()) {
      logger.warn("AccessControl contract not deployed — returning empty array");
      return [];
    }

    try {
      const result = await this.publicClient.readContract({
        address: this.accessControlAddress as `0x${string}`,
        abi: ACCESS_CONTROL_ABI,
        functionName: "getUserPurchases",
        args: [buyer as `0x${string}`],
      });
      return result as bigint[];
    } catch (error) {
      logger.error(`Failed to get purchases for ${buyer}: ${error}`);
      return [];
    }
  }

  /**
   * Get purchase details for a specific skill and buyer
   */
  async getPurchaseInfo(skillId: bigint, buyer: string): Promise<PurchaseInfo | null> {
    if (!this.isAccessControlDeployed()) {
      return null;
    }

    try {
      const result = await this.publicClient.readContract({
        address: this.accessControlAddress as `0x${string}`,
        abi: ACCESS_CONTROL_ABI,
        functionName: "getPurchase",
        args: [skillId, buyer as `0x${string}`],
      });

      const data = result as any;
      return {
        skillId: BigInt(data[0] || data.skillId || 0),
        buyer: data[1] || data.buyer || "",
        pricePaid: BigInt(data[2] || data.pricePaid || 0),
        purchasedAt: BigInt(data[3] || data.purchasedAt || 0),
        executionCount: BigInt(data[4] || data.executionCount || 0),
        exists: data[5] !== undefined ? data[5] : (data.exists || false),
      };
    } catch (error) {
      logger.error(`Failed to get purchase info for skill #${skillId}: ${error}`);
      return null;
    }
  }

  /**
   * Record a purchase in the AccessControl contract
   */
  private async recordPurchaseOnChain(skillId: bigint, buyer: string, pricePaid: bigint): Promise<void> {
    const hash = await this.walletClient.writeContract({
      address: this.accessControlAddress as `0x${string}`,
      abi: ACCESS_CONTROL_ABI,
      functionName: "recordPurchase",
      args: [skillId, buyer as `0x${string}`, pricePaid],
    });

    await this.publicClient.waitForTransactionReceipt({ hash });
  }

  /**
   * Record a skill execution in the AccessControl contract
   */
  async recordExecution(skillId: bigint, buyer: string): Promise<void> {
    if (!this.isAccessControlDeployed()) return;

    try {
      const hash = await this.walletClient.writeContract({
        address: this.accessControlAddress as `0x${string}`,
        abi: ACCESS_CONTROL_ABI,
        functionName: "recordExecution",
        args: [skillId, buyer as `0x${string}`],
      });

      await this.publicClient.waitForTransactionReceipt({ hash });
      logger.debug(`Recorded execution for skill #${skillId}`);
    } catch (error) {
      logger.warn(`Failed to record execution: ${error}`);
    }
  }

  // ============ Wallet Methods ============

  /**
   * Get MON balance for an address
   */
  async getBalance(address?: string): Promise<{ balance: bigint; formatted: string }> {
    try {
      const addr = (address || this.account.address) as `0x${string}`;
      const balance = await this.publicClient.getBalance({ address: addr });
      return {
        balance,
        formatted: formatEther(balance),
      };
    } catch (error) {
      logger.error(`Failed to get balance: ${error}`);
      return { balance: BigInt(0), formatted: "0" };
    }
  }

  getAccountAddress(): string {
    return this.account.address;
  }

  // ============ Internal Helpers ============

  private isAccessControlDeployed(): boolean {
    return (
      this.accessControlAddress !== "0x0000000000000000000000000000000000000000" &&
      this.accessControlAddress.length === 42
    );
  }

  private async enrichSkillWithMetadata(
    rawSkill: any,
  ): Promise<SkillWithMetadata> {
    const skillId = BigInt(rawSkill.skillId !== undefined ? rawSkill.skillId : rawSkill[0]);
    const cacheKey = skillId.toString();

    if (this.metadataCache.has(cacheKey)) {
      return this.metadataCache.get(cacheKey)!;
    }

    const skill: SkillWithMetadata = {
      skillId: skillId,
      creator: rawSkill.creator !== undefined ? rawSkill.creator : rawSkill[1],
      pricePerUse: BigInt(rawSkill.pricePerUse !== undefined ? rawSkill.pricePerUse : rawSkill[2]),
      lifetimePrice: BigInt(rawSkill.lifetimePrice !== undefined ? rawSkill.lifetimePrice : rawSkill[3]),
      pricingModel: Number(rawSkill.pricingModel !== undefined ? rawSkill.pricingModel : rawSkill[4]),
      metadataURI: rawSkill.metadataURI !== undefined ? rawSkill.metadataURI : rawSkill[5],
      isActive: rawSkill.isActive !== undefined ? rawSkill.isActive : rawSkill[6],
      totalCalls: BigInt(rawSkill.totalCalls !== undefined ? rawSkill.totalCalls : rawSkill[7]),
      createdAt: BigInt(rawSkill.createdAt !== undefined ? rawSkill.createdAt : (rawSkill[8] || 0)),
      name: `Skill #${skillId}`,
      description: "No description available",
      category: "General",
      tags: [],
    };

    if (skill.metadataURI && skill.metadataURI.length > 0) {
      try {
        const metadata = await this.fetchIPFSMetadata(skill.metadataURI);
        if (metadata) {
          skill.name = metadata.name || skill.name;
          skill.description = metadata.description || skill.description;
          skill.category = metadata.category || skill.category;
          skill.image = metadata.image;
          skill.tags = metadata.tags || [];
        }
      } catch (err) {
        logger.debug(`Could not fetch metadata for skill ${skillId}: ${err}`);
      }
    }

    this.metadataCache.set(cacheKey, skill);
    return skill;
  }

  private async fetchIPFSMetadata(
    metadataURI: string,
  ): Promise<Partial<SkillWithMetadata> | null> {
    try {
      let hash = metadataURI;
      if (hash.startsWith("ipfs://")) {
        hash = hash.replace("ipfs://", "");
      } else if (hash.includes("/ipfs/")) {
        hash = hash.split("/ipfs/")[1];
      }

      // List of gateways to try
      const gateways = [
        `https://gateway.pinata.cloud/ipfs/${hash}`,
        `https://ipfs.io/ipfs/${hash}`,
        `https://cloudflare-ipfs.com/ipfs/${hash}`,
        `https://dweb.link/ipfs/${hash}`
      ];

      for (const url of gateways) {
        try {
          logger.debug(`[Metadata] Fetching from: ${url}`);

          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 8000); // 8s timeout per gateway

          const start = Date.now();
          const response = await fetch(url, { signal: controller.signal });
          const duration = Date.now() - start;
          clearTimeout(timeoutId);

          if (response.ok) {
            const text = await response.text();
            try {
              const json = JSON.parse(text) as Partial<SkillWithMetadata>;
              logger.debug(`[Metadata] Success from ${url} (${duration}ms)`);
              return json;
            } catch (e) {
              logger.debug(`[Metadata] JSON Parse Error from ${url}: ${e}`);
            }
          } else {
            logger.warn(`[Metadata] Failed ${url}: ${response.status}`);
          }
        } catch (err: any) {
          logger.debug(`[Metadata] Error fetching ${url}: ${err.message}`);
        }
      }

      logger.error(`[Metadata] All gateways failed for ${hash}`);
      return null;

    } catch (error) {
      logger.error(`[Metadata] Unexpected error processing ${metadataURI}: ${error}`);
      return null;
    }
  }

  clearCache(): void {
    logger.debug("Clearing metadata cache...");
    this.metadataCache.clear();
  }
}

export const blockchainSkillClient = new BlockchainSkillClient();
