import { ensureDataDirs } from "../server/lib/paths.js";
import { ensureDemoPack } from "../server/lib/demo.js";

ensureDataDirs();
const pack = await ensureDemoPack();
console.log(`Demo pack ready: ${pack.layers.length} layers`);
