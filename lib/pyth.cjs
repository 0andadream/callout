// Pyth price reads straight from Solana: the sponsored "push feed" accounts
// (PriceUpdateV2, owned by the Pyth Push Oracle program) are public and need no API key.
const { Connection, PublicKey } = require("@solana/web3.js");
const FEEDS = require("./feedmap.json");

const PUSH_ORACLE = new PublicKey("pythWSnswVUd12oZpeFP8e9CVaEqJg25g1Vtc2biRsT");
const PRICE_RPC = process.env.PYTH_RPC_URL || "https://api.mainnet-beta.solana.com";
let _conn;
const conn = () => (_conn ||= new Connection(PRICE_RPC, "confirmed"));

function feedAccount(feedIdHex, shard = 0) {
  const s = Buffer.alloc(2); s.writeUInt16LE(shard);
  return PublicKey.findProgramAddressSync([s, Buffer.from(feedIdHex.replace(/^0x/, ""), "hex")], PUSH_ORACLE)[0];
}

function decode(data) {
  let o = 8 + 32;
  const vl = data[o]; o += vl === 0 ? 2 : 1;
  const feedId = data.subarray(o, o + 32).toString("hex"); o += 32;
  const price = data.readBigInt64LE(o); o += 8;
  const conf = data.readBigUInt64LE(o); o += 8;
  const expo = data.readInt32LE(o); o += 4;
  const publishTime = Number(data.readBigInt64LE(o)); o += 8;
  o += 8 + 8 + 8;
  const postedSlot = Number(data.readBigUInt64LE(o));
  const scale = Math.pow(10, expo);
  return { feedId, price: Number(price) * scale, conf: Number(conf) * scale, expo, publishTime, postedSlot, verification: vl === 1 ? "full" : "partial" };
}

async function readPrice(asset) {
  const id = FEEDS[asset.toUpperCase()];
  if (!id) throw new Error(`no Pyth feed for ${asset}`);
  const acct = feedAccount(id);
  const info = await conn().getAccountInfo(acct, "confirmed");
  if (!info) throw new Error(`Pyth push account missing for ${asset}`);
  if (!info.owner.equals(new PublicKey("rec5EKMGg6MxZYaMdyBfgwp4d5rB9T1VQH5pJv5LtFJ"))) throw new Error("unexpected owner " + info.owner.toBase58());
  return { asset: asset.toUpperCase(), account: acct.toBase58(), ...decode(info.data) };
}

async function readPrices(assets) {
  const list = [...new Set(assets.map((a) => a.toUpperCase()))].filter((a) => FEEDS[a]);
  const accts = list.map((a) => feedAccount(FEEDS[a]));
  const infos = await conn().getMultipleAccountsInfo(accts, "confirmed");
  const out = {};
  infos.forEach((info, i) => { if (info) out[list[i]] = { asset: list[i], account: accts[i].toBase58(), ...decode(info.data) }; });
  return out;
}

module.exports = { FEEDS, feedAccount, readPrice, readPrices, decode };
