// Keeper loop: settles any market past its deadline from the Pyth on-chain price.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.KEEPER_DISABLED !== "1") {
    await import("./instrumentation-node");
  }
}
