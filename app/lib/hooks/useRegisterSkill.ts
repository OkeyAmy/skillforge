'use client';

import { useWriteContract, useWaitForTransactionReceipt } from 'wagmi';
import { SkillRegistryABI } from '../contracts';
import { parseEther } from 'viem';

/**
 * Hook to register new skills on the blockchain
 */
export function useRegisterSkill() {
  const {
    writeContract,
    data: hash,
    isPending: isWritePending,
    error: writeError
  } = useWriteContract();

  const {
    isLoading: isConfirming,
    isSuccess,
    data: receipt,
    error: confirmError
  } = useWaitForTransactionReceipt({ hash });

  const registerSkill = async (priceInMON: string, lifetimePriceInMON: string, pricingModel: number, metadataURI: string) => {
    if (pricingModel === 0 && (!priceInMON || parseFloat(priceInMON) <= 0)) {
      throw new Error('Price per use must be greater than 0');
    }
    if (pricingModel === 1 && (!lifetimePriceInMON || parseFloat(lifetimePriceInMON) <= 0)) {
      throw new Error('Lifetime price must be greater than 0');
    }

    if (!metadataURI) {
      throw new Error('Metadata URI is required');
    }

    const priceInWei = parseEther(priceInMON || '0');
    const lifetimePriceInWei = parseEther(lifetimePriceInMON || '0');

    await writeContract({
      address: SkillRegistryABI.contractAddress as `0x${string}`,
      abi: SkillRegistryABI.abi,
      functionName: 'registerSkill',
      args: [priceInWei, lifetimePriceInWei, pricingModel, metadataURI],
    });
  };

  return {
    registerSkill,
    hash,
    receipt,
    isPending: isWritePending || isConfirming,
    isSuccess,
    error: writeError || confirmError,
  };
}
