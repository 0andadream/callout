// Railway entry: next start on $PORT (keeper runs inside via instrumentation.ts).
const { spawn } = require("child_process");
const port = process.env.PORT || "3000";
const p = spawn("npx", ["next", "start", "-p", port, "-H", "0.0.0.0"], { stdio: "inherit" });
p.on("exit", (c) => process.exit(c ?? 0));
