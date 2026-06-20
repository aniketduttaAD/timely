import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { DrizzleAdapter } from "@auth/drizzle-adapter";
import { db } from "../db";
import { oauthTokens } from "../db/schema";
import { encrypt } from "../crypto/tokens";

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: DrizzleAdapter(db),
  session: { strategy: "database" },
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET,
      authorization: {
        params: {
          access_type: "offline",
          prompt: "consent",
          scope: "openid profile email https://www.googleapis.com/auth/calendar",
        },
      },
    }),
  ],
  callbacks: {
    async signIn() {
      return true;
    },
    async session({ session, user }) {
      if (session.user && user) {
        session.user.id = user.id;
      }
      return session;
    },
  },
  events: {
    async signIn({ user, account }) {
      if (account?.provider === "google" && user.id) {
        const refreshToken = account.refresh_token;
        const accessToken = account.access_token;
        const expiresAt = account.expires_at; // unix timestamp in seconds
        const scopes = account.scope;

        if (accessToken && expiresAt && scopes) {
          if (refreshToken) {
            const encrypted = encrypt(refreshToken);
            await db
              .insert(oauthTokens)
              .values({
                userId: user.id,
                encryptedRefreshToken: encrypted,
                accessToken: accessToken,
                accessTokenExpiresAt: new Date(expiresAt * 1000),
                scopes: scopes,
              })
              .onConflictDoUpdate({
                target: oauthTokens.userId,
                set: {
                  encryptedRefreshToken: encrypted,
                  accessToken: accessToken,
                  accessTokenExpiresAt: new Date(expiresAt * 1000),
                  scopes: scopes,
                  updatedAt: new Date(),
                },
              });
          } else {
            // Update cached access token if refresh token wasn't returned this time
            await db
              .insert(oauthTokens)
              .values({
                userId: user.id,
                encryptedRefreshToken: "", // temporary value, will conflict and update
                accessToken: accessToken,
                accessTokenExpiresAt: new Date(expiresAt * 1000),
                scopes: scopes,
              })
              .onConflictDoUpdate({
                target: oauthTokens.userId,
                set: {
                  accessToken: accessToken,
                  accessTokenExpiresAt: new Date(expiresAt * 1000),
                  scopes: scopes,
                  updatedAt: new Date(),
                },
              });
          }
        }
      }
    },
  },
});
