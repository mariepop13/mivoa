import { generatePKCEPair, type PKCEPair } from './pkce';

const OPENROUTER_AUTH_BASE_URL = 'https://openrouter.ai';
const STORAGE_KEY_PKCE = 'openrouter_oauth_pkce';
const STORAGE_KEY_STATE = 'openrouter_oauth_state';
const STORAGE_KEY_PENDING_GENERATION = 'openrouter_oauth_pending_generation';
const STORAGE_KEY_LOGOUT_GENERATION = 'mivoa:openrouter:logout-generation';
const STATE_BYTE_LENGTH = 16;

export interface ExchangeResponse {
  key: string;
  user_id: string | null;
}

export function clearPendingOAuth(): void {
  sessionStorage.removeItem(STORAGE_KEY_PKCE);
  sessionStorage.removeItem(STORAGE_KEY_STATE);
  sessionStorage.removeItem(STORAGE_KEY_PENDING_GENERATION);
}

function readLogoutGeneration(): string {
  return localStorage.getItem(STORAGE_KEY_LOGOUT_GENERATION) ?? '';
}

export function syncOAuthLogout(key: string | null): void {
  if (key !== STORAGE_KEY_LOGOUT_GENERATION && key !== null) return;
  // Ignore a delayed storage event if a new authorization has already started.
  const pending = sessionStorage.getItem(STORAGE_KEY_PENDING_GENERATION);
  if (pending === null || pending !== readLogoutGeneration()) clearPendingOAuth();
}

export function invalidatePendingOAuth(): void {
  localStorage.setItem(STORAGE_KEY_LOGOUT_GENERATION, generateRandomState());
  clearPendingOAuth();
}

export async function initiateOAuthFlow(callbackUrl: string): Promise<void> {
  if (typeof callbackUrl !== 'string' || callbackUrl.trim() === '') {
    throw new TypeError('callbackUrl must be a non-empty string');
  }

  let url: URL;
  try {
    url = new URL(callbackUrl);
  } catch {
    throw new TypeError(`Invalid callback URL: ${callbackUrl}`);
  }
  const isLocalhost = url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '[::1]';
  const isHttps = url.protocol === 'https:';
  const isHttpLocalhost = url.protocol === 'http:' && isLocalhost;

  if (!isHttps && !isHttpLocalhost) {
    throw new TypeError('callbackUrl must be an HTTPS URL (or http://localhost for local development)');
  }

  const generation = readLogoutGeneration();
  const pkce = await generatePKCEPair();
  validateLogoutGeneration(generation);
  const state = generateRandomState();

  try {
    sessionStorage.setItem(STORAGE_KEY_PKCE, JSON.stringify(pkce));
    sessionStorage.setItem(STORAGE_KEY_STATE, state);
    sessionStorage.setItem(STORAGE_KEY_PENDING_GENERATION, generation);

    const params = new URLSearchParams({
      callback_url: callbackUrl,
      code_challenge: pkce.codeChallenge,
      code_challenge_method: pkce.codeChallengeMethod,
      state,
    });

    const authUrl = `${OPENROUTER_AUTH_BASE_URL}/auth?${params.toString()}`;
    window.location.href = authUrl;
  } catch (error) {
    console.error('Failed to initiate OAuth flow:', {
      error,
      callbackUrl,
      hasPkce: Boolean(pkce),
    });
    throw error;
  }
}

function validateAuthCode(code: string): void {
  if (typeof code !== 'string' || code.trim() === '') {
    throw new TypeError('code must be a non-empty string');
  }
}

function validateState(state: string | undefined, storedState: string | null): void {
  if (!state || !storedState || storedState !== state) {
    throw new Error('Invalid state parameter');
  }
}

function validateLogoutGeneration(generation: string): void {
  if (readLogoutGeneration() !== generation) {
    throw new Error('OpenRouter authorization cancelled');
  }
}

function parseStoredPKCE(storedPKCE: string | null): PKCEPair {
  if (!storedPKCE) {
    throw new Error('PKCE data not found. Please restart the OAuth flow.');
  }

  try {
    return JSON.parse(storedPKCE);
  } catch {
    throw new Error('Failed to parse stored PKCE data. Please restart the OAuth flow.');
  }
}

async function exchangeCodeWithAPI(code: string, pkce: PKCEPair): Promise<string> {
  const response = await fetch(`${OPENROUTER_AUTH_BASE_URL}/api/v1/auth/keys`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      code,
      code_verifier: pkce.codeVerifier,
      code_challenge_method: pkce.codeChallengeMethod,
    }),
  });

  if (!response.ok) {
    throw new Error(`Failed to exchange auth code: ${response.status}`);
  }

  const data: ExchangeResponse = await response.json();
  return data.key;
}

export async function exchangeAuthCodeForApiKey(
  code: string,
  state: string
): Promise<string> {
  validateAuthCode(code);

  const storedState = sessionStorage.getItem(STORAGE_KEY_STATE);
  const storedPKCE = sessionStorage.getItem(STORAGE_KEY_PKCE);
  const generation = sessionStorage.getItem(STORAGE_KEY_PENDING_GENERATION) ?? '';

  validateState(state, storedState);
  const pkce = parseStoredPKCE(storedPKCE);

  try {
    validateLogoutGeneration(generation);
    const apiKey = await exchangeCodeWithAPI(code, pkce);
    validateLogoutGeneration(generation);

    if (sessionStorage.getItem(STORAGE_KEY_STATE) !== storedState ||
        sessionStorage.getItem(STORAGE_KEY_PKCE) !== storedPKCE) {
      throw new Error('OpenRouter authorization cancelled');
    }
    clearPendingOAuth();

    return apiKey;
  } catch (error) {
    if (sessionStorage.getItem(STORAGE_KEY_STATE) === storedState &&
        sessionStorage.getItem(STORAGE_KEY_PKCE) === storedPKCE) {
      clearPendingOAuth();
    }
    throw error;
  }
}

function generateRandomState(): string {
  const array = new Uint8Array(STATE_BYTE_LENGTH);
  crypto.getRandomValues(array);
  return Array.from(array, (byte) => byte.toString(16).padStart(2, '0')).join('');
}
