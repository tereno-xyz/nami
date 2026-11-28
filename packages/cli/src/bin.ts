#!/usr/bin/env node
import { createNamiProgram } from "./program.js";

const program = createNamiProgram();
program.parseAsync(process.argv).catch((err) => {
  console.error(`[nami error] ${err instanceof Error ? err.message : String(err)}`);
  process.exitCode = 1;
});
