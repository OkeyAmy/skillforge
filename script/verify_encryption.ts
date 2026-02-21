/**
 * @title verify_encryption.ts
 * @description Validates the AES-256-GCM encryption/decryption round-trip.
 */
import { encrypt, decrypt } from '../app/lib/crypto';
import assert from 'assert';

console.log("🔒 Starting AES-256-GCM Encryption Test...");

try {
    const secretText = "These are highly confidential AI agent instructions that perform complex tasks.";

    console.log("\\nOriginal text:", secretText);

    // Encrypt
    const encryptedResult = encrypt(secretText);
    console.log("\\nEncrypted result:");
    console.log("- Data:", encryptedResult.encryptedData);
    console.log("- IV:", encryptedResult.iv);
    console.log("- AuthTag:", encryptedResult.authTag);

    // Decrypt
    const decryptedText = decrypt(
        encryptedResult.encryptedData,
        encryptedResult.iv,
        encryptedResult.authTag
    );

    console.log("\\nDecrypted text:", decryptedText);

    assert.strictEqual(secretText, decryptedText, "Decrypted text does not match original text!");

    console.log("\\n✅ SUCCESS: Encryption/Decryption round-trip verified.");
} catch (error) {
    console.error("\\n❌ FAILURE: Encryption test failed:", error);
    process.exit(1);
}
