// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "forge-std/Script.sol";
import "../contracts/SkillPayment.sol";
import "../contracts/AccessControl.sol";

/**
 * @title DeployAll
 * @notice Deploys SkillPayment and AccessControl contracts to Monad Testnet
 *
 * ══════════════════════════════════════════════════════════════════
 *  QUICK DEPLOY (individual contracts using forge create)
 * ══════════════════════════════════════════════════════════════════
 *
 *  # 1. Deploy SkillPayment (needs 2 constructor args)
 *  forge create contracts/SkillPayment.sol:SkillPayment \
 *    --rpc-url https://testnet-rpc.monad.xyz \
 *    --account monad-deployer \
 *    --constructor-args \
 *      0xB06F47Adb08548b192E6C2345EC8A5F76839D2B9 \
 *      0x1F84C95e5c04B7ad55Ba53F8A5ed877171E324F9
 *
 *  # 2. Deploy AccessControl (NO constructor args)
 *  forge create contracts/AccessControl.sol:AccessControl \
 *    --rpc-url https://testnet-rpc.monad.xyz \
 *    --account monad-deployer
 *
 *  # 3. After deploying AccessControl, authorize SkillPayment:
 *  cast send <ACCESS_CONTROL_ADDRESS> \
 *    "authorizeCaller(address)" <SKILL_PAYMENT_ADDRESS> \
 *    --rpc-url https://testnet-rpc.monad.xyz \
 *    --account monad-deployer
 *
 * ══════════════════════════════════════════════════════════════════
 *  SCRIPT DEPLOY (deploys both + configures auth)
 * ══════════════════════════════════════════════════════════════════
 *
 *  PRIVATE_KEY=0x... forge script script/Deploy.s.sol:DeployAll \
 *    --rpc-url https://testnet-rpc.monad.xyz \
 *    --broadcast -vvvv
 */
contract DeployAll is Script {
    // Already deployed SkillRegistry
    address constant SKILL_REGISTRY = 0x1251B41cE5De06D5baD51619f928c3b539eA73c2;
    // Platform wallet (receives fees)
    address constant PLATFORM_WALLET = 0x1F84C95e5c04B7ad55Ba53F8A5ed877171E324F9;

    function run() external {
        uint256 deployerPrivateKey = vm.envUint("PRIVATE_KEY");
        vm.startBroadcast(deployerPrivateKey);

        // Deploy AccessControl (constructor: no args, uses Ownable(msg.sender))
        AccessControl access = new AccessControl();
        console.log("AccessControl deployed at:", address(access));

        // Deploy SkillPayment (constructor: _skillRegistry, _platformWallet, _accessControl)
        SkillPayment payment = new SkillPayment(SKILL_REGISTRY, PLATFORM_WALLET, address(access));
        console.log("SkillPayment deployed at:", address(payment));

        // Authorize SkillPayment to call AccessControl.recordPurchase()
        access.authorizeCaller(address(payment));
        console.log("Authorized SkillPayment on AccessControl");

        vm.stopBroadcast();

        console.log("\n=== Deployment Summary ===");
        console.log("SkillRegistry (existing):", SKILL_REGISTRY);
        console.log("SkillPayment  (new):     ", address(payment));
        console.log("AccessControl (new):     ", address(access));
        console.log("\nUpdate .env.local with:");
        console.log("  NEXT_PUBLIC_PAYMENT_CONTRACT_ADDRESS=<SkillPayment address>");
        console.log("  NEXT_PUBLIC_ACCESS_CONTROL_ADDRESS=<AccessControl address>");
    }
}
