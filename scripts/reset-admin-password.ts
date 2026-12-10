import { createInterface } from "node:readline";
import { stdin, stdout } from "node:process";
import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "better-auth/crypto";
import { PrismaClient } from "../src/generated/prisma/client";

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL!, max: 2 }),
});

function ask(prompt: string): Promise<string> {
  const rl = createInterface({ input: stdin, output: stdout });
  return new Promise((resolve) => rl.question(prompt, (answer) => {
    rl.close();
    resolve(answer.trim());
  }));
}

function askHidden(prompt: string): Promise<string> {
  if (!stdin.isTTY || typeof stdin.setRawMode !== "function") throw new Error("Run from interactive SSH terminal.");
  stdout.write(prompt);
  return new Promise((resolve, reject) => {
    let value = "";
    const wasRaw = stdin.isRaw;
    const cleanup = () => { stdin.off("data", onData); stdin.setRawMode(Boolean(wasRaw)); stdin.pause(); stdout.write("\n"); };
    const onData = (chunk: Buffer) => {
      for (const char of chunk.toString("utf8")) {
        if (char === "\u0003") { cleanup(); reject(new Error("Cancelled.")); return; }
        if (char === "\r" || char === "\n") { cleanup(); resolve(value); return; }
        if (char === "\u007f" || char === "\b") value = value.slice(0, -1);
        else if (char >= " ") value += char;
      }
    };
    stdin.setRawMode(true); stdin.resume(); stdin.on("data", onData);
  });
}

async function main() {
  const email = (await ask("Super Admin email: ")).toLowerCase();
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, email: true, role: true, disabledAt: true },
  });
  if (!user || user.role !== "SUPER_ADMIN" || user.disabledAt) throw new Error("Active Super Admin account not found.");
  const password = await askHidden("New password (minimum 8 characters): ");
  const confirmation = await askHidden("Confirm new password: ");
  if (password.length < 8 || password.length > 128) throw new Error("Password must be 8–128 characters.");
  if (password !== confirmation) throw new Error("Password confirmation does not match.");

  const hashed = await hashPassword(password);
  await prisma.$transaction(async (tx) => {
    const account = await tx.account.findFirst({ where: { userId: user.id, providerId: "credential" }, select: { id: true } });
    if (!account) throw new Error("Credential account not found; no change made.");
    await tx.account.update({ where: { id: account.id }, data: { password: hashed } });
    await tx.session.deleteMany({ where: { userId: user.id } });
  });
  console.log("Password updated for " + user.email + ". Existing sessions revoked; sign in again.");
  console.log("Password was hashed and never printed.");
}

main().catch((error: unknown) => {
  console.error("Update failed:", error instanceof Error ? error.message : "Unknown error");
  process.exitCode = 1;
}).finally(async () => { await prisma.$disconnect(); });
