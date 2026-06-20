import type { WASocket } from "@whiskeysockets/baileys";

type TcTokenUtils = typeof import("@whiskeysockets/baileys/lib/Utils/tc-token-utils.js");

let tcTokenUtils: TcTokenUtils | null = null;

async function loadTcTokenUtils(): Promise<TcTokenUtils> {
  if (!tcTokenUtils) {
    tcTokenUtils = await import("@whiskeysockets/baileys/lib/Utils/tc-token-utils.js");
  }
  return tcTokenUtils;
}

function getLidMappers(sock: WASocket) {
  return {
    getLIDForPN: sock.signalRepository.lidMapping.getLIDForPN.bind(
      sock.signalRepository.lidMapping
    ),
    getPNForLID: sock.signalRepository.lidMapping.getPNForLID.bind(
      sock.signalRepository.lidMapping
    ),
  };
}

/** True when we hold a valid peer privacy token — required for bot-initiated (cold) outbound. */
export async function contactHasPeerTcToken(sock: WASocket, chatId: string): Promise<boolean> {
  const { resolveTcTokenJid, isTcTokenExpired } = await loadTcTokenUtils();
  const { getLIDForPN } = getLidMappers(sock);
  const storageJid = await resolveTcTokenJid(chatId, getLIDForPN);
  const data = await sock.authState.keys.get("tctoken", [storageJid]);
  const entry = data[storageJid];
  return !!(entry?.token?.length && !isTcTokenExpired(entry.timestamp));
}

/** Issue our trusted-contact token to the peer (mirrors Baileys post-send / 463 recovery). */
export async function issueOurTrustToken(sock: WASocket, chatId: string): Promise<void> {
  if (typeof sock.issuePrivacyTokens !== "function") return;

  const {
    resolveTcTokenJid,
    resolveIssuanceJid,
    shouldSendNewTcToken,
    storeTcTokensFromIqResult,
    buildMergedTcTokenIndexWrite,
  } = await loadTcTokenUtils();
  const { getLIDForPN, getPNForLID } = getLidMappers(sock);

  const tcStorageJid = await resolveTcTokenJid(chatId, getLIDForPN);
  const existing = await sock.authState.keys.get("tctoken", [tcStorageJid]);
  const entry = existing[tcStorageJid];
  if (!shouldSendNewTcToken(entry?.senderTimestamp)) return;

  const issueJid = await resolveIssuanceJid(
    chatId,
    sock.serverProps?.lidTrustedTokenIssueToLid ?? true,
    getLIDForPN,
    getPNForLID
  );
  const timestamp = Math.floor(Date.now() / 1000);
  const result = await sock.issuePrivacyTokens([issueJid], timestamp);

  await storeTcTokensFromIqResult({
    result,
    fallbackJid: tcStorageJid,
    keys: sock.authState.keys,
    getLIDForPN,
  });

  const currentData = await sock.authState.keys.get("tctoken", [tcStorageJid]);
  const currentEntry = currentData[tcStorageJid];
  const indexWrite = await buildMergedTcTokenIndexWrite(sock.authState.keys, [tcStorageJid]);
  await sock.authState.keys.set({
    tctoken: {
      [tcStorageJid]: {
        ...currentEntry,
        token: Buffer.alloc(0),
        senderTimestamp: timestamp,
      },
      ...indexWrite,
    },
  });
}
