import { createCipheriv, createDecipheriv, randomBytes, createHash } from 'crypto';

const ALGORITHM = 'aes-256-gcm';

function getKey() {
    const secret = process.env.ENCRYPTION_KEY || 'default_secret_key_for_dev_mode_only_12345';
    return createHash('sha256').update(secret).digest();
}

function encrypt(text) {
    const iv = randomBytes(16);
    const key = getKey();
    const cipher = createCipheriv(ALGORITHM, key, iv);

    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');

    const authTag = cipher.getAuthTag().toString('hex');

    return {
        iv: iv.toString('hex'),
        encryptedData: encrypted,
        authTag
    };
}

function decrypt(encryptedData, iv, authTag) {
    const key = getKey();
    const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(iv, 'hex'));
    decipher.setAuthTag(Buffer.from(authTag, 'hex'));

    let decrypted = decipher.update(encryptedData, 'hex', 'utf8');
    decrypted += decipher.final('utf8');

    return decrypted;
}

import assert from 'assert';

console.log("🔒 Starting AES-256-GCM Encryption Test...");

try {
    const secretText = "These are highly confidential AI agent instructions that perform complex tasks.";

    console.log("\nOriginal text:", secretText);

    // Encrypt
    const encryptedResult = encrypt(secretText);
    console.log("\nEncrypted result:");
    console.log("- Data:", encryptedResult.encryptedData);
    console.log("- IV:", encryptedResult.iv);
    console.log("- AuthTag:", encryptedResult.authTag);

    // Decrypt
    const decryptedText = decrypt(
        encryptedResult.encryptedData,
        encryptedResult.iv,
        encryptedResult.authTag
    );

    console.log("\nDecrypted text:", decryptedText);

    assert.strictEqual(secretText, decryptedText, "Decrypted text does not match original text!");

    console.log("\n✅ SUCCESS: Encryption/Decryption round-trip verified.");
} catch (error) {
    console.error("\n❌ FAILURE: Encryption test failed:", error);
    process.exit(1);
}
