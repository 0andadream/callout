import { createRequire } from "module";
import path from "path";
const req = createRequire(path.join(process.cwd(), "package.json"));
req("./lib/keeper.cjs").start();
