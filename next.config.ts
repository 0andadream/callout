import type { NextConfig } from "next";
const nextConfig: NextConfig = {
  serverExternalPackages: ["@pm-amm/sdk", "@anchor-lang/core", "@solana/spl-token", "bs58"],
  async headers() {
    return [{ source: "/actions.json", headers: [
      { key: "Access-Control-Allow-Origin", value: "*" },
      { key: "Access-Control-Allow-Methods", value: "GET,POST,PUT,OPTIONS" },
      { key: "Access-Control-Allow-Headers", value: "Content-Type, Authorization, Content-Encoding, Accept-Encoding, X-Action-Version, X-Blockchain-Ids" },
    ] }];
  },
};
export default nextConfig;
