import { createPublicClient, getAddress, http, parseAbi, type Address } from "viem";
import { base } from "viem/chains";

/**
 * NAMI Zero link: which NamiCards (ERC-721 on Base) the owner holds.
 * Read-only. Holding a card unlocks looks, never checks, limits, XP or Trust.
 */

export const NAMI_CARDS_ADDRESS: Address = "0x0b5d4799B1d1eF03ee698fAA8e62F83F05bb5E48";
const ABI = parseAbi([
  "function balanceOf(address a) view returns (uint256)",
  "function totalSupply() view returns (uint256)",
  "function ownerOf(uint256 tokenId) view returns (address)",
  "function editionOf(uint256 tokenId) view returns (uint32)",
  "function serialOf(uint256 tokenId) view returns (uint32)",
]);
const TTL_MS = 10 * 60_000;
const RETRY_MS = 60_000;
/** Burned ids leave gaps, so the scan goes a little past totalSupply; editions cap the collection. */
const ID_SLACK = 100;
const MAX_IDS = 3_000;

export interface ZeroCard {
  tokenId: string;
  editionId: number;
  serial: number;
}
export interface ZeroView {
  status: "ok" | "no_wallet" | "unreadable";
  /** Shortened for display. */
  wallet: string | null;
  contract: Address;
  owned: ZeroCard[];
}
export type ZeroReader = (wallet: Address, rpcUrl: string) => Promise<ZeroCard[]>;

export const readCardsOnChain: ZeroReader = async (wallet, rpcUrl) => {
  const client = createPublicClient({ chain: base, transport: http(rpcUrl, { timeout: 12_000 }) });
  const c = { address: NAMI_CARDS_ADDRESS, abi: ABI } as const;
  const [balance, supply] = await Promise.all([
    client.readContract({ ...c, functionName: "balanceOf", args: [wallet] }),
    client.readContract({ ...c, functionName: "totalSupply" }),
  ]);
  if (balance === 0n) return [];
  const last = Math.min(MAX_IDS, Number(supply) + ID_SLACK);
  const ids = Array.from({ length: last }, (_, i) => BigInt(i + 1));
  const owners = await client.multicall({ contracts: ids.map((id) => ({ ...c, functionName: "ownerOf" as const, args: [id] as const })) });
  const mine = ids.filter((_, i) => owners[i]?.status === "success" && getAddress(owners[i]!.result as Address) === getAddress(wallet));
  if (BigInt(mine.length) < balance) throw new Error("NamiCards scan is incomplete.");
  return Promise.all(
    mine.map(async (id) => ({
      tokenId: id.toString(),
      editionId: await client.readContract({ ...c, functionName: "editionOf", args: [id] }),
      serial: await client.readContract({ ...c, functionName: "serialOf", args: [id] }),
    })),
  );
};

export class ZeroLink {
  private cache: { wallet: Address; at: number; cards: ZeroCard[] | null } | null = null;

  constructor(private readonly rpcUrl: string, private readonly read: ZeroReader = readCardsOnChain) {}

  async view(wallet: Address | null, now = Date.now()): Promise<ZeroView> {
    const out = (status: ZeroView["status"], owned: ZeroCard[] = []): ZeroView => ({
      status,
      wallet: wallet ? `${wallet.slice(0, 6)}…${wallet.slice(-4)}` : null,
      contract: NAMI_CARDS_ADDRESS,
      owned,
    });
    if (!wallet) return out("no_wallet");
    const hit = this.cache;
    if (!hit || hit.wallet !== wallet || now - hit.at > (hit.cards ? TTL_MS : RETRY_MS)) {
      const cards = await this.read(wallet, this.rpcUrl).catch(() => null);
      this.cache = { wallet, at: now, cards };
    }
    return this.cache!.cards ? out("ok", this.cache!.cards) : out("unreadable");
  }
}
