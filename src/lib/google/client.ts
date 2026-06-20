import { google } from "googleapis";
import { db } from "../db";
import { oauthTokens } from "../db/schema";
import { eq } from "drizzle-orm";
import { decrypt, encrypt } from "../crypto/tokens";

/**
 * Gets a fresh access token for the given user ID.
 * If the current cached token is expired or expires within 5 minutes,
 * it refreshes the token against Google APIs and caches the new token in the database.
 * This function is wrapped in a database transaction to prevent concurrent refresh races on serverless.
 */
export async function getGoogleAccessToken(userId: string): Promise<string> {
  return await db.transaction(async (tx) => {
    // 1. Fetch token record
    // In Drizzle SQLite, we use select().from().where() then retrieve the first element
    const results = await tx
      .select()
      .from(oauthTokens)
      .where(eq(oauthTokens.userId, userId))
      .limit(1);

    const record = results[0];

    if (!record) {
      throw new Error(`No OAuth tokens found for user ${userId}`);
    }

    const now = new Date();
    // Expiry threshold is now + 5 minutes
    const threshold = new Date(now.getTime() + 5 * 60 * 1000);

    // 2. If token is valid and not close to expiring, return cached version
    if (record.accessTokenExpiresAt > threshold) {
      return record.accessToken;
    }

    // 3. Otherwise, decrypt refresh token and call Google to refresh
    if (!record.encryptedRefreshToken) {
      throw new Error(`No refresh token cached for user ${userId} to perform token refresh.`);
    }

    const refreshToken = decrypt(record.encryptedRefreshToken);

    const oauth2Client = new google.auth.OAuth2(
      process.env.GOOGLE_CLIENT_ID,
      process.env.GOOGLE_CLIENT_SECRET
    );

    oauth2Client.setCredentials({
      refresh_token: refreshToken,
    });

    try {
      const { credentials } = await oauth2Client.refreshAccessToken();
      const newAccessToken = credentials.access_token;
      const newExpiryDate = credentials.expiry_date; // Epoch milliseconds

      if (!newAccessToken || !newExpiryDate) {
        throw new Error("Google did not return an access token or expiry date during refresh.");
      }

      // 4. Prepare updates
      const updateData: Record<string, unknown> = {
        accessToken: newAccessToken,
        accessTokenExpiresAt: new Date(newExpiryDate),
        updatedAt: new Date(),
      };

      // Google only returns a new refresh token occasionally (e.g. if revoked/re-auth).
      // If returned, encrypt and update it.
      if (credentials.refresh_token) {
        updateData.encryptedRefreshToken = encrypt(credentials.refresh_token);
      }

      await tx.update(oauthTokens).set(updateData).where(eq(oauthTokens.userId, userId));

      return newAccessToken;
    } catch (error) {
      console.error(`Failed to refresh Google access token for user ${userId}:`, error);
      throw new Error("Unable to refresh Google access token. Please re-authenticate.");
    }
  });
}

/**
 * Factory function to retrieve an authenticated Google OAuth2Client for the given user.
 */
export async function getGoogleOAuth2Client(userId: string) {
  const oauth2Client = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET
  );

  const accessToken = await getGoogleAccessToken(userId);

  // We set credentials so the client is ready to make API calls immediately.
  // Note: we can omit the refresh token here since getGoogleAccessToken handles rotation.
  oauth2Client.setCredentials({
    access_token: accessToken,
  });

  return oauth2Client;
}
