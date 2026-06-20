import path from "path";
import {
  makeCacheableSignalKeyStore,
  useMultiFileAuthState,
  type AuthenticationState,
} from "@whiskeysockets/baileys";
import { baileysLogger } from "./logger";

export function getAuthDir(): string {
  const dir = process.env.BAILEYS_AUTH_DIR;
  if (!dir) {
    throw new Error("BAILEYS_AUTH_DIR environment variable is required.");
  }
  return path.resolve(process.cwd(), dir);
}

export async function loadAuthState(): Promise<{
  state: AuthenticationState;
  saveCreds: () => Promise<void>;
}> {
  // eslint-disable-next-line react-hooks/rules-of-hooks
  const { state, saveCreds } = await useMultiFileAuthState(getAuthDir());

  return {
    state: {
      creds: state.creds,
      keys: makeCacheableSignalKeyStore(state.keys, baileysLogger),
    },
    saveCreds,
  };
}
