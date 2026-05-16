#!/usr/bin/env node
import { createProgram } from "../program.js";

try {
  await createProgram().parseAsync(process.argv);
} catch (error) {
  if (error instanceof Error) {
    console.error(error.message);
  } else {
    console.error("命令执行失败。");
  }
  process.exitCode = 1;
}
