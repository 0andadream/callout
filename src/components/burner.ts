"use client";
import { Buffer } from "buffer";
import { Keypair, Transaction } from "@solana/web3.js";
import bs58 from "bs58";
if (typeof window !== "undefined") (window as any).Buffer ||= Buffer;
const KEY = "callout-burner-v1";

export function getBurner(): Keypair {
  const s = localStorage.getItem(KEY);
  if (s) return Keypair.fromSecretKey(bs58.decode(s));
  const kp = Keypair.generate();
  localStorage.setItem(KEY, bs58.encode(kp.secretKey));
  return kp;
}
export function exportBurner() { return localStorage.getItem(KEY); }

async function post(url: string, body: any) {
  const r = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json();
  if (!r.ok || j.error || j.message && r.status >= 400) throw new Error(j.error || j.message || `HTTP ${r.status}`);
  return j;
}
export const api = { post };

export async function signAndSend(kp: Keypair, b64: string, meta?: any) {
  const tx = Transaction.from(Buffer.from(b64, "base64"));
  tx.partialSign(kp);
  return post("/api/tx/submit", { tx: tx.serialize().toString("base64"), meta });
}

export async function placeBet(kp: Keypair, market: string, side: "yes" | "no", amount: number) {
  const pubkey = kp.publicKey.toBase58();
  const built = await post("/api/burner/bet", { pubkey, market, side, amount });
  const res = await signAndSend(kp, built.tx, { kind: "bet", market, side, amount, user: pubkey });
  return { ...res, expectedShares: built.expectedShares };
}
export async function claim(kp: Keypair, market: string) {
  const built = await post("/api/burner/claim", { pubkey: kp.publicKey.toBase58(), market });
  return signAndSend(kp, built.tx, { kind: "claim", market });
}
