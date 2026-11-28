import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import type { Address, Hex, LocalAccount } from "viem";
import type { SignerHandle } from "./types.js";

interface EncryptedKeystoreFile {
  version: 1;
  role: "intel" | "trade";
  address: Address;
  kdf: "scrypt";
  kdfParams: { N: number; r: number; p: number; dkLen: number };
  saltHex: string;
  ivHex: string;
  authTagHex: string;
  ciphertextHex: string;
  createdAt: string;
}

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LEN = 32;

function normalizePrivateKey(raw: string): Hex {
  const trimmed = raw.trim();
  const prefixed = trimmed.startsWith("0x") ? trimmed : `0x${trimmed}`;
  if (!/^0x[a-fA-F0-9]{64}$/.test(prefixed)) {
    throw new Error("Invalid EVM private key format (expected 32-byte hex)");
  }
  return prefixed as Hex;
}

function wrapAccountAsHandle(account: LocalAccount, role: "intel" | "trade"): SignerHandle {
  const handle: SignerHandle & { [key: symbol]: () => string } = {
    address: account.address,
    role,
    async signMessage(message: string): Promise<Hex> {
      return account.signMessage({ message });
    },
    async signTypedData(parameters: Parameters<LocalAccount["signTypedData"]>[0]): Promise<Hex> {
      return account.signTypedData(parameters);
    },
    getAccountForTransport(): LocalAccount {
      return account;
    },
    toJSON() {
      return { address: account.address, role };
    },
    [Symbol.for("nodejs.util.inspect.custom")]() {
      return `SignerHandle(${role}:${account.address})`;
    },
  };
  return Object.freeze(handle);
}

/**
 * Creates a bounded SignerHandle from an in-memory private key (e.g. dev env).
 * Never exposes the raw private key string on the returned handle.
 */
export function createSignerHandleFromKey(
  rawPrivateKey: string,
  role: "intel" | "trade",
): SignerHandle {
  const account = privateKeyToAccount(normalizePrivateKey(rawPrivateKey));
  return wrapAccountAsHandle(account, role);
}

/**
 * Generates or imports a wallet and writes an AES-256-GCM + scrypt encrypted
 * keystore file with strict 0600 permissions.
 */
export function createEncryptedKeystore(params: {
  filePath: string;
  passphrase: string;
  role: "intel" | "trade";
  privateKey?: string;
}): { address: Address; filePath: string } {
  if (params.passphrase.length < 8) {
    throw new Error("Keystore passphrase must be at least 8 characters long");
  }
  const keyHex = params.privateKey ? normalizePrivateKey(params.privateKey) : generatePrivateKey();
  const account = privateKeyToAccount(keyHex);

  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const derivedKey = scryptSync(params.passphrase, salt, KEY_LEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  });

  const cipher = createCipheriv("aes-256-gcm", derivedKey, iv);
  const ciphertext = Buffer.concat([cipher.update(keyHex, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();

  const payload: EncryptedKeystoreFile = {
    version: 1,
    role: params.role,
    address: account.address,
    kdf: "scrypt",
    kdfParams: { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P, dkLen: KEY_LEN },
    saltHex: salt.toString("hex"),
    ivHex: iv.toString("hex"),
    authTagHex: authTag.toString("hex"),
    ciphertextHex: ciphertext.toString("hex"),
    createdAt: new Date().toISOString(),
  };

  mkdirSync(dirname(params.filePath), { recursive: true, mode: 0o700 });
  writeFileSync(params.filePath, JSON.stringify(payload, null, 2) + "\n", { mode: 0o600 });
  chmodSync(params.filePath, 0o600);
  return { address: account.address, filePath: params.filePath };
}

export function unlockEncryptedKeystore(params: {
  filePath: string;
  passphrase: string;
  expectedRole?: "intel" | "trade";
}): SignerHandle {
  if (!existsSync(params.filePath)) {
    throw new Error(`Keystore file not found at ${params.filePath}`);
  }
  const raw = JSON.parse(readFileSync(params.filePath, "utf8")) as EncryptedKeystoreFile;
  if (raw.version !== 1 || raw.kdf !== "scrypt") {
    throw new Error("Unsupported keystore format");
  }
  if (params.expectedRole && raw.role !== params.expectedRole) {
    throw new Error(`Keystore role mismatch: expected "${params.expectedRole}", got "${raw.role}"`);
  }

  const salt = Buffer.from(raw.saltHex, "hex");
  const iv = Buffer.from(raw.ivHex, "hex");
  const authTag = Buffer.from(raw.authTagHex, "hex");
  const ciphertext = Buffer.from(raw.ciphertextHex, "hex");

  const derivedKey = scryptSync(params.passphrase, salt, raw.kdfParams.dkLen, {
    N: raw.kdfParams.N,
    r: raw.kdfParams.r,
    p: raw.kdfParams.p,
  });

  try {
    const decipher = createDecipheriv("aes-256-gcm", derivedKey, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
    const account = privateKeyToAccount(normalizePrivateKey(decrypted));
    if (account.address.toLowerCase() !== raw.address.toLowerCase()) {
      throw new Error("Decrypted key does not match keystore address");
    }
    return wrapAccountAsHandle(account, raw.role);
  } catch {
    throw new Error("Failed to unlock keystore: invalid passphrase or corrupted file");
  }
}

export function readKeystoreAddress(filePath: string): Address | null {
  if (!existsSync(filePath)) return null;
  const raw = JSON.parse(readFileSync(filePath, "utf8")) as Partial<EncryptedKeystoreFile>;
  return raw.address ?? null;
}
