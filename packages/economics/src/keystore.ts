import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";
import {
  closeSync,
  constants as fsConstants,
  existsSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  unlinkSync,
  writeSync,
} from "node:fs";
import { dirname } from "node:path";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import type { Address, Hex, LocalAccount } from "viem";
import type { SignerHandle } from "./types.js";

interface EncryptedKeystoreFile {
  version: 1 | 2;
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

const SCRYPT_N = 131072; // 2^17 (~128 MiB)
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LEN = 32;
const SCRYPT_MAXMEM = 256 * 1024 * 1024;
const MIN_PASSPHRASE_LENGTH = 12;

function isPowerOfTwo(n: number): boolean {
  return Number.isInteger(n) && n > 0 && (n & (n - 1)) === 0;
}

function validateKdfParams(params: unknown): { N: number; r: number; p: number; dkLen: number } {
  if (!params || typeof params !== "object") {
    throw new Error("Invalid keystore kdfParams");
  }
  const p = params as Record<string, unknown>;
  const N = Number(p.N);
  const r = Number(p.r);
  const parallel = Number(p.p);
  const dkLen = Number(p.dkLen);
  if (
    !isPowerOfTwo(N) ||
    N < 16384 ||
    N > 1048576 ||
    !Number.isInteger(r) ||
    r < 1 ||
    r > 16 ||
    !Number.isInteger(parallel) ||
    parallel < 1 ||
    parallel > 4 ||
    dkLen !== KEY_LEN ||
    N * r * 128 > SCRYPT_MAXMEM
  ) {
    throw new Error("Keystore kdfParams out of allowed security bounds");
  }
  return { N, r, p: parallel, dkLen };
}

function buildKeystoreAad(meta: {
  version: 2;
  role: "intel" | "trade";
  address: string;
  kdfParams: { N: number; r: number; p: number; dkLen: number };
}): Buffer {
  return Buffer.from(
    JSON.stringify({
      version: meta.version,
      role: meta.role,
      address: meta.address.toLowerCase(),
      kdf: "scrypt",
      kdfParams: meta.kdfParams,
    }),
    "utf8",
  );
}

function atomicWritePrivateFile(filePath: string, content: string): void {
  mkdirSync(dirname(filePath), { recursive: true, mode: 0o700 });
  const tmpPath = `${filePath}.${process.pid}.${randomBytes(8).toString("hex")}.tmp`;
  const flags =
    fsConstants.O_WRONLY |
    fsConstants.O_CREAT |
    fsConstants.O_EXCL |
    (typeof fsConstants.O_NOFOLLOW === "number" ? fsConstants.O_NOFOLLOW : 0);
  let fd: number | null = null;
  try {
    fd = openSync(tmpPath, flags, 0o600);
    writeSync(fd, content, 0, "utf8");
    fsyncSync(fd);
    closeSync(fd);
    fd = null;
    renameSync(tmpPath, filePath);
  } catch (err) {
    if (fd !== null) {
      try {
        closeSync(fd);
      } catch {
        // ignore close error
      }
    }
    try {
      unlinkSync(tmpPath);
    } catch {
      // ignore cleanup error
    }
    throw err;
  }
}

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
  if (params.passphrase.trim().length < MIN_PASSPHRASE_LENGTH) {
    throw new Error(`Keystore passphrase must be at least ${MIN_PASSPHRASE_LENGTH} non-whitespace characters long`);
  }
  const keyHex = params.privateKey ? normalizePrivateKey(params.privateKey) : generatePrivateKey();
  const account = privateKeyToAccount(keyHex);

  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const kdfParams = { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P, dkLen: KEY_LEN };
  const derivedKey = scryptSync(params.passphrase, salt, KEY_LEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
    maxmem: SCRYPT_MAXMEM,
  });

  let ciphertext: Buffer;
  let authTag: Buffer;
  try {
    const cipher = createCipheriv("aes-256-gcm", derivedKey, iv, { authTagLength: 16 });
    cipher.setAAD(buildKeystoreAad({ version: 2, role: params.role, address: account.address, kdfParams }));
    ciphertext = Buffer.concat([cipher.update(keyHex, "utf8"), cipher.final()]);
    authTag = cipher.getAuthTag();
  } finally {
    derivedKey.fill(0);
  }

  const payload: EncryptedKeystoreFile = {
    version: 2,
    role: params.role,
    address: account.address,
    kdf: "scrypt",
    kdfParams,
    saltHex: salt.toString("hex"),
    ivHex: iv.toString("hex"),
    authTagHex: authTag.toString("hex"),
    ciphertextHex: ciphertext.toString("hex"),
    createdAt: new Date().toISOString(),
  };

  atomicWritePrivateFile(params.filePath, JSON.stringify(payload, null, 2) + "\n");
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
  if ((raw.version !== 1 && raw.version !== 2) || raw.kdf !== "scrypt") {
    throw new Error("Unsupported keystore format");
  }
  if (raw.role !== "intel" && raw.role !== "trade") {
    throw new Error("Unsupported keystore role");
  }
  if (params.expectedRole && raw.role !== params.expectedRole) {
    throw new Error(`Keystore role mismatch: expected "${params.expectedRole}", got "${raw.role}"`);
  }

  const kdfParams = validateKdfParams(raw.kdfParams);
  if (
    typeof raw.saltHex !== "string" ||
    typeof raw.ivHex !== "string" ||
    typeof raw.authTagHex !== "string" ||
    typeof raw.ciphertextHex !== "string"
  ) {
    throw new Error("Failed to unlock keystore: invalid passphrase or corrupted file");
  }

  const salt = Buffer.from(raw.saltHex, "hex");
  const iv = Buffer.from(raw.ivHex, "hex");
  const authTag = Buffer.from(raw.authTagHex, "hex");
  const ciphertext = Buffer.from(raw.ciphertextHex, "hex");

  if (salt.length !== 16 || iv.length !== 12 || authTag.length !== 16 || ciphertext.length === 0) {
    throw new Error("Failed to unlock keystore: invalid passphrase or corrupted file");
  }

  const derivedKey = scryptSync(params.passphrase, salt, kdfParams.dkLen, {
    N: kdfParams.N,
    r: kdfParams.r,
    p: kdfParams.p,
    maxmem: SCRYPT_MAXMEM,
  });

  try {
    const decipher = createDecipheriv("aes-256-gcm", derivedKey, iv, { authTagLength: 16 });
    if (raw.version === 2) {
      decipher.setAAD(buildKeystoreAad({ version: 2, role: raw.role, address: raw.address, kdfParams }));
    }
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
    const account = privateKeyToAccount(normalizePrivateKey(decrypted));
    if (account.address.toLowerCase() !== raw.address.toLowerCase()) {
      throw new Error("Decrypted key does not match keystore address");
    }
    return wrapAccountAsHandle(account, raw.role);
  } catch {
    throw new Error("Failed to unlock keystore: invalid passphrase or corrupted file");
  } finally {
    derivedKey.fill(0);
  }
}

export function readKeystoreAddress(filePath: string): Address | null {
  if (!existsSync(filePath)) return null;
  const raw = JSON.parse(readFileSync(filePath, "utf8")) as Partial<EncryptedKeystoreFile>;
  return raw.address ?? null;
}
