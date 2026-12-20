import { spawn } from "node:child_process";
import { connect } from "node:net";
import { resolve } from "node:path";

const launcher = resolve(
  "dist/multi-chain-edition/key-derivation/Wallet_Key_Derivation_Tool_Desktop-linux-x86_64",
);
const child = spawn(launcher, ["--no-browser"], { stdio: ["ignore", "pipe", "pipe"] });
let output = "";
try {
  const port = await new Promise((resolvePort, reject) => {
    const timer = setTimeout(() => reject(new Error(`No port: ${output}`)), 10_000);
    child.stdout.on("data", (chunk) => {
      output += chunk;
      const match = /Open http:\/\/127\.0\.0\.1:(\d+)\//u.exec(output);
      if (match) {
        clearTimeout(timer);
        resolvePort(Number(match[1]));
      }
    });
    child.on("error", reject);
    child.on("exit", (code) => reject(new Error(`Launcher exited ${code}: ${output}`)));
  });
  const answer = await new Promise((resolveAnswer, reject) => {
    const socket = connect(port, "127.0.0.1", () =>
      socket.end(`GET / HTTP/1.1\r\nHost: 127.0.0.1:${port}\r\n\r\n`),
    );
    const chunks = [];
    socket.on("data", (chunk) => chunks.push(chunk));
    socket.on("end", () => resolveAnswer(Buffer.concat(chunks)));
    socket.on("error", reject);
  });
  const head = answer.subarray(0, answer.indexOf("\r\n\r\n")).toString("latin1");
  console.log(head);
  if (!head.includes("\r\nCache-Control: no-store\r\n")) process.exitCode = 1;
} finally {
  child.kill();
}
