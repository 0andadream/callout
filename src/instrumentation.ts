// Keeper loop: settles any market past its deadline from the Pyth on-chain price.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.KEEPER_DISABLED === "1") return;
  const { createRequire } = await import("module");
  const path = await import("path");
  const req = createRequire(path.join(process.cwd(), "package.json"));
  const keeper = req("./lib/keeper.cjs");
  keeper.start();
}
