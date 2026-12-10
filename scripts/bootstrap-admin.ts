import { createInterface } from "node:readline";
import { stdin, stdout } from "node:process";
import { PrismaPg } from "@prisma/adapter-pg";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { PrismaClient } from "../src/generated/prisma/client";

const connectionString = process.env.DATABASE_URL;
const secret = process.env.BETTER_AUTH_SECRET;
const baseURL = process.env.BETTER_AUTH_URL ?? "http://127.0.0.1:3004";

if (!connectionString || !secret) {
  throw new Error("DATABASE_URL and BETTER_AUTH_SECRET are required.");
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({
    connectionString,
    max: 2,
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 5_000,
  }),
});

function ask(prompt: string): Promise<string> {
  const readline = createInterface({ input: stdin, output: stdout });
  return new Promise((resolve) => {
    readline.question(prompt, (answer) => {
      readline.close();
      resolve(answer.trim());
    });
  });
}

function askHidden(prompt: string): Promise<string> {
  if (!stdin.isTTY || typeof stdin.setRawMode !== "function") {
    throw new Error("Run this command from an interactive SSH terminal so the password can be hidden.");
  }

  stdout.write(prompt);

  return new Promise((resolve, reject) => {
    let value = "";
    const wasRaw = stdin.isRaw;

    const cleanup = () => {
      stdin.off("data", onData);
      stdin.setRawMode(Boolean(wasRaw));
      stdin.pause();
      stdout.write("\n");
    };

    const onData = (chunk: Buffer) => {
      for (const char of chunk.toString("utf8")) {
        if (char === "\u0003") {
          cleanup();
          reject(new Error("Bootstrap cancelled."));
          return;
        }
        if (char === "\r" || char === "\n") {
          cleanup();
          resolve(value);
          return;
        }
        if (char === "\u007f" || char === "\b") {
          value = value.slice(0, -1);
          continue;
        }
        if (char >= " ") value += char;
      }
    };

    stdin.setRawMode(true);
    stdin.resume();
    stdin.on("data", onData);
  });
}

async function main() {
  const existingUsers = await prisma.user.count();
  if (existingUsers > 0) {
    throw new Error("Bootstrap refused: a user already exists. This one-time setup can only create the first administrator.");
  }

  console.log("Asakai Media — one-time Super Admin bootstrap");
  console.log("Public sign-up remains disabled in the running application.");
  const name = await ask("Administrator name: ");
  const email = (await ask("Administrator email: ")).toLowerCase();

  if (name.length < 2 || name.length > 120) {
    throw new Error("Name must contain between 2 and 120 characters.");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    throw new Error("Enter a valid email address.");
  }

  const password = await askHidden("Password (minimum 8 characters): ");
  const confirmation = await askHidden("Confirm password: ");

  if (password.length < 8 || password.length > 128) {
    throw new Error("Password must contain between 8 and 128 characters.");
  }
  if (password !== confirmation) {
    throw new Error("Password confirmation does not match.");
  }

  if (await prisma.user.count() > 0) {
    throw new Error("Bootstrap stopped: a user was created while this setup was in progress.");
  }

  const bootstrapAuth = betterAuth({
    appName: "Asakai Media Bootstrap",
    baseURL,
    trustedOrigins: [baseURL],
    secret,
    database: prismaAdapter(prisma, { provider: "postgresql" }),
    emailAndPassword: {
      enabled: true,
      disableSignUp: false,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      autoSignIn: false,
      requireEmailVerification: false,
    },
    telemetry: { enabled: false },
  });

  const result = await bootstrapAuth.api.signUpEmail({
    body: { name, email, password },
  });

  if (!result.user?.id) {
    throw new Error("Better Auth did not return a created administrator.");
  }

  await prisma.user.update({
    where: { id: result.user.id },
    data: {
      role: "SUPER_ADMIN",
      emailVerified: true,
    },
  });

  const credential = await prisma.account.findFirst({
    where: { userId: result.user.id, providerId: "credential" },
    select: { password: true },
  });

  if (!credential?.password) {
    throw new Error("Credential account was not stored. Do not use this account until it is repaired.");
  }

  console.log("Super Admin created successfully for " + email + ".");
  console.log("Password was hashed by Better Auth and was not printed or stored in this script.");
  console.log("The public application still has sign-up disabled.");
}

main()
  .catch((error: unknown) => {
    console.error("Admin bootstrap failed:", error instanceof Error ? error.message : "Unknown error");
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
