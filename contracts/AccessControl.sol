// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title AccessControl
 * @notice Manages skill purchase records and access verification for SkillForge
 * @dev Integrates with X402 payment flow — tracks who has purchased which skills
 */
contract AccessControl is Ownable, ReentrancyGuard {

    struct Purchase {
        uint256 skillId;
        address buyer;
        uint256 pricePaid;
        uint256 purchasedAt;
        uint256 executionCount;
        bool exists;
    }

    // Mapping: skillId => buyer => Purchase
    mapping(uint256 => mapping(address => Purchase)) public purchases;

    // Mapping: buyer => skillIds[]
    mapping(address => uint256[]) public userPurchases;

    // Authorized callers (e.g., SkillPayment contract, platform backend)
    mapping(address => bool) public authorizedCallers;

    // Events
    event SkillPurchased(
        uint256 indexed skillId,
        address indexed buyer,
        uint256 pricePaid,
        uint256 timestamp
    );

    event SkillExecuted(
        uint256 indexed skillId,
        address indexed buyer,
        uint256 executionCount
    );

    event CallerAuthorized(address indexed caller);
    event CallerRevoked(address indexed caller);

    modifier onlyAuthorized() {
        require(
            msg.sender == owner() || authorizedCallers[msg.sender],
            "Not authorized"
        );
        _;
    }

    constructor() Ownable(msg.sender) {
        // Owner is automatically authorized
    }

    /**
     * @notice Authorize an address to record purchases/executions
     * @param caller The address to authorize (e.g., SkillPayment contract)
     */
    function authorizeCaller(address caller) external onlyOwner {
        require(caller != address(0), "Invalid address");
        authorizedCallers[caller] = true;
        emit CallerAuthorized(caller);
    }

    /**
     * @notice Revoke authorization from an address
     * @param caller The address to revoke
     */
    function revokeCaller(address caller) external onlyOwner {
        authorizedCallers[caller] = false;
        emit CallerRevoked(caller);
    }

    /**
     * @notice Record a purchase (called by payment contract or authorized backend)
     * @param skillId The skill being purchased
     * @param buyer The buyer's address
     * @param pricePaid The amount paid in wei
     */
    function recordPurchase(
        uint256 skillId,
        address buyer,
        uint256 pricePaid
    ) external onlyAuthorized nonReentrant {
        require(buyer != address(0), "Invalid buyer");
        require(!purchases[skillId][buyer].exists, "Already purchased");

        purchases[skillId][buyer] = Purchase({
            skillId: skillId,
            buyer: buyer,
            pricePaid: pricePaid,
            purchasedAt: block.timestamp,
            executionCount: 0,
            exists: true
        });

        userPurchases[buyer].push(skillId);

        emit SkillPurchased(skillId, buyer, pricePaid, block.timestamp);
    }

    /**
     * @notice Check if a user has purchased a skill
     * @param skillId The skill to check
     * @param buyer The buyer's address
     * @return Whether the buyer has purchased the skill
     */
    function hasPurchased(uint256 skillId, address buyer)
        external
        view
        returns (bool)
    {
        return purchases[skillId][buyer].exists;
    }

    /**
     * @notice Record a skill execution (increments counter)
     * @param skillId The skill being executed
     * @param buyer The buyer's address
     */
    function recordExecution(uint256 skillId, address buyer)
        external
        onlyAuthorized
    {
        require(purchases[skillId][buyer].exists, "Not purchased");

        purchases[skillId][buyer].executionCount++;

        emit SkillExecuted(
            skillId,
            buyer,
            purchases[skillId][buyer].executionCount
        );
    }

    /**
     * @notice Get all purchased skill IDs for a user
     * @param buyer The buyer's address
     * @return Array of skill IDs the buyer has purchased
     */
    function getUserPurchases(address buyer)
        external
        view
        returns (uint256[] memory)
    {
        return userPurchases[buyer];
    }

    /**
     * @notice Get purchase details for a specific skill and buyer
     * @param skillId The skill to query
     * @param buyer The buyer's address
     * @return The Purchase struct
     */
    function getPurchase(uint256 skillId, address buyer)
        external
        view
        returns (Purchase memory)
    {
        return purchases[skillId][buyer];
    }
}
