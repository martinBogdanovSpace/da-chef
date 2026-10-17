import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { clientIp, isOverLimit } from "@/lib/rateLimit";
import { MAX_PASSWORD_LENGTH, normalizeEmail } from "@/lib/authInput";

const LOGIN_WINDOW_MS = 15 * 60_000;
const LOGIN_LIMIT_PER_EMAIL = 10;
const LOGIN_LIMIT_PER_IP = 30;

// Shows up as `code` on the client's signIn() result.
class RateLimitedSignin extends CredentialsSignin {
  code = "rate_limited";
}

// Accounts made before emails were lowercased may still be stored with capitals.
async function findUserByEmail(email: string) {
  return (
    (await prisma.user.findUnique({ where: { email } })) ??
    (await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } } }))
  );
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: "jwt" },
  pages: {
    signIn: "/login",
  },
  providers: [
    Credentials({
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      authorize: async (credentials, request) => {
        const email = normalizeEmail(credentials?.email);
        const password = credentials?.password;
        if (!email || typeof password !== "string" || !password || password.length > MAX_PASSWORD_LENGTH) {
          return null;
        }

        // Checked before the password, so guessing costs no bcrypt work once over the limit.
        const ip = clientIp(request.headers);
        if (
          (await isOverLimit(`login-ip:${ip}`, LOGIN_LIMIT_PER_IP, LOGIN_WINDOW_MS)) ||
          (await isOverLimit(`login-email:${email}`, LOGIN_LIMIT_PER_EMAIL, LOGIN_WINDOW_MS))
        ) {
          throw new RateLimitedSignin();
        }

        const user = await findUserByEmail(email);
        if (!user) return null;

        const valid = await bcrypt.compare(password, user.passwordHash);
        if (!valid) return null;

        return { id: user.id, email: user.email, name: user.name };
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        // Only set at log-in (unlike `iat`, which renews), so a password reset can end older sessions.
        token.loginAt = Date.now();
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) session.user.id = token.id as string;
      session.loginAt = typeof token.loginAt === "number" ? token.loginAt : 0;
      return session;
    },
  },
});
