import { spawn } from "node:child_process";

const children = [
  ["npx", ["tsx", "watch", "src/server/main.ts"]],
  ["npx", ["vite"]],
].map(([command, args]) => spawn(command, args, { stdio: "inherit" }));

let stopping = false;
const stop = (code = 0) => {
  if (stopping) {
    return;
  }
  stopping = true;
  for (const child of children) {
    child.kill("SIGTERM");
  }
  process.exitCode = code;
};

process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));
for (const child of children) {
  child.on("exit", (code) => code && stop(code));
}
