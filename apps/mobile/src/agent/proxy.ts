import { type HttpFetch, LlmReasoner, ProxyClient } from '@baqueano/core';
import * as SecureStore from 'expo-secure-store';

const TOKEN_KEY = 'baqueano.deviceToken';

/** Production proxy unless overridden at build time (e.g. a preview deployment). */
export const PROXY_URL = process.env.EXPO_PUBLIC_PROXY_URL ?? 'https://baqueano-proxy.vercel.app';

/** The device token lives only in the Android Keystore-backed secure store. */
export const deviceToken = {
  get: () => SecureStore.getItemAsync(TOKEN_KEY),
  set: (token: string) => SecureStore.setItemAsync(TOKEN_KEY, token),
  clear: () => SecureStore.deleteItemAsync(TOKEN_KEY),
};

// Plain JSON requests: React Native's global fetch is enough (no streaming yet).
const rnFetch: HttpFetch = (url, init) => fetch(url, init);

export const proxyClient = new ProxyClient({
  baseUrl: PROXY_URL,
  fetch: rnFetch,
  getToken: deviceToken.get,
});

export const llmReasoner = new LlmReasoner(proxyClient);

/** Exchanges an invitation code for a device token and stores it. */
export async function signIn(code: string): Promise<void> {
  const { token } = await proxyClient.redeem(code.trim());
  await deviceToken.set(token);
}
