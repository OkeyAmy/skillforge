import fs from 'fs';

let content = fs.readFileSync('app/lib/contracts/SkillRegistryABI.ts', 'utf8');

// Replace struct Skill with the new fields
const oldStructRegex = /"internalType":\s*"uint256",\s*"name":\s*"pricePerUse",\s*"type":\s*"uint256"\s*},\s*\{\s*"internalType":\s*"string",\s*"name":\s*"metadataURI",\s*"type":\s*"string"\s*}/g;

const newStructElements = `"internalType": "uint256", "name": "pricePerUse", "type": "uint256" },
            { "internalType": "uint256", "name": "lifetimePrice", "type": "uint256" },
            { "internalType": "enum SkillRegistry.PricingModel", "name": "pricingModel", "type": "uint8" },
            { "internalType": "string", "name": "metadataURI", "type": "string" }`;

content = content.replace(oldStructRegex, newStructElements);

// Replace registerSkill inputs
const oldRegisterRegex = /"name":\s*"registerSkill",\s*"outputs":[\s\S]*?"inputs":\s*\[\s*\{\s*"internalType":\s*"uint256",\s*"name":\s*"pricePerUse",\s*"type":\s*"uint256"\s*},\s*\{\s*"internalType":\s*"string",\s*"name":\s*"metadataURI",\s*"type":\s*"string"\s*}\s*\]/g;

const newRegisterInputs = `"name": "registerSkill",
      "outputs": [
        {
          "internalType": "uint256",
          "name": "",
          "type": "uint256"
        }
      ],
      "stateMutability": "nonpayable",
      "type": "function",
      "inputs": [
        { "internalType": "uint256", "name": "pricePerUse", "type": "uint256" },
        { "internalType": "uint256", "name": "lifetimePrice", "type": "uint256" },
        { "internalType": "enum SkillRegistry.PricingModel", "name": "pricingModel", "type": "uint8" },
        { "internalType": "string", "name": "metadataURI", "type": "string" }
      ]`;
      
// Wait, the ABI format order in the file:
// "inputs": [
//    { "internalType": "uint256", "name": "pricePerUse", "type": "uint256" },
//    { "internalType": "string", "name": "metadataURI", "type": "string" }
//  ],
//  "name": "registerSkill",

fs.writeFileSync('app/lib/contracts/SkillRegistryABI.ts', content);
