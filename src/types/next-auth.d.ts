import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
    } & DefaultSession["user"];
    // When this session's log-in happened (ms); 0 for sessions from before it was recorded.
    loginAt: number;
  }
}
