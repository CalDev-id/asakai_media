import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { getPrismaClient } from "@/lib/prisma";

function createAuthInstance() {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("BETTER_AUTH_SECRET must contain at least 32 characters.");
  }

  const baseURL = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
  const secureCookies = baseURL.startsWith("https://");
  const configuredOrigins = (process.env.BETTER_AUTH_TRUSTED_ORIGINS ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
  const trustedOrigins = Array.from(new Set([
    new URL(baseURL).origin,
    "https://asakai.id",
    ...configuredOrigins,
  ]));

  return betterAuth({
    appName: "Asakai Media",
    baseURL,
    trustedOrigins,
    secret,
    database: prismaAdapter(getPrismaClient(), {
      provider: "postgresql",
    }),
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      autoSignIn: false,
      requireEmailVerification: false,
      revokeSessionsOnPasswordReset: true,
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7,
      updateAge: 60 * 60 * 12,
      cookieCache: {
        enabled: false,
      },
    },
    rateLimit: {
      enabled: true,
      window: 60,
      max: 100,
      storage: "memory",
      customRules: {
        "/sign-in/email": {
          window: 60 * 15,
          max: 5,
        },
      },
    },
    advanced: {
      ipAddress: {
        // Vercel overwrites x-real-ip with the visitor IP before its rewrite.
        // Direct API requests fall back to Cloudflare's origin IP header.
        ipAddressHeaders: ["x-real-ip", "cf-connecting-ip"],
      },
      useSecureCookies: secureCookies,
      defaultCookieAttributes: {
        httpOnly: true,
        sameSite: "lax",
        secure: secureCookies,
        path: "/",
      },
    },
    telemetry: {
      enabled: false,
    },
    logger: {
      level: "warn",
    },
  });
}

let authInstance: ReturnType<typeof createAuthInstance> | undefined;

export function getAuth() {
  if (!authInstance) {
    authInstance = createAuthInstance();
  }
  return authInstance;
}
