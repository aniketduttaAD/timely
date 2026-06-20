import crypto from "crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12; // 12 bytes is standard for GCM

function getKey(): Buffer {
  const hexKey = process.env.TOKEN_ENCRYPTION_KEY;
  if (!hexKey) {
    // During local dev, if key is not defined, we'll throw a descriptive error
    throw new Error(
      "TOKEN_ENCRYPTION_KEY environment variable is not defined. " +
        "Please generate a 32-byte hex key (e.g., using 'openssl rand -hex 32') and add it to your .env.local file."
    );
  }
  const keyBytes = Buffer.from(hexKey, "hex");
  if (keyBytes.length !== 32) {
    throw new Error("TOKEN_ENCRYPTION_KEY must be a 32-byte (64 character) hex string.");
  }
  return keyBytes;
}

/**
 * Encrypts a plaintext string using AES-256-GCM.
 * @param plaintext The string to encrypt
 * @returns The encrypted string formatted as iv:tag:ciphertext (hex)
 */
export function encrypt(plaintext: string): string {
  const key = getKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  let encrypted = cipher.update(plaintext, "utf8", "hex");
  encrypted += cipher.final("hex");

  const tag = cipher.getAuthTag().toString("hex");

  return `${iv.toString("hex")}:${tag}:${encrypted}`;
}

/**
 * Decrypts an encrypted string (iv:tag:ciphertext format) using AES-256-GCM.
 * @param encryptedString The encrypted string to decrypt
 * @returns The decrypted plaintext string
 */
export function decrypt(encryptedString: string): string {
  const parts = encryptedString.split(":");
  if (parts.length !== 3) {
    throw new Error("Invalid encrypted token format. Expected iv:tag:ciphertext.");
  }

  const [ivHex, tagHex, ciphertextHex] = parts;
  const key = getKey();
  const iv = Buffer.from(ivHex, "hex");
  const tag = Buffer.from(tagHex, "hex");

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(tag);

  let decrypted = decipher.update(ciphertextHex, "hex", "utf8");
  decrypted += decipher.final("utf8");

  return decrypted;
}
