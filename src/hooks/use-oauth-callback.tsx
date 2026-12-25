import { useEffect, useState, useContext, useRef } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { exchangeAuthCodeForApiKey } from '@/lib/openrouter-oauth';
import { OpenRouterApiKeyContext } from '@/context/OpenRouterApiKeyContext';
import { useTranslation } from '@/hooks/use-translation';

const REDIRECT_DELAY_MS = 2000;

interface UseOAuthCallbackResult {
  status: 'loading' | 'success' | 'error';
  errorMessage: string | null;
}

interface Attempt {
  code: string;
  state: string;
  completion: Promise<void>;
}

export function useOAuthCallback(): UseOAuthCallbackResult {
  const params = useSearchParams();
  const code = params.get('code');
  const state = params.get('state') ?? '';
  const error = params.get('error');
  const router = useRouter();
  const { setApiKey, isLoading } = useContext(OpenRouterApiKeyContext);
  const { t } = useTranslation();
  const attempt = useRef<Attempt | null>(null);
  const [result, setResult] = useState<UseOAuthCallbackResult>({ status: 'loading', errorMessage: null });

  useEffect(() => {
    if (isLoading) return;
    if (error || !code) {
      setResult({ status: 'error', errorMessage: error || t('noAuthorizationCode') });
      return;
    }

    // Translations and settings can re-render the callback while the one-use code is in flight.
    if (attempt.current?.code !== code || attempt.current.state !== state) {
      const completion = exchangeAuthCodeForApiKey(code, state).then(key => setApiKey(key));
      attempt.current = { code, state, completion };
      setResult({ status: 'loading', errorMessage: null });
    }

    let active = true;
    let redirect: ReturnType<typeof setTimeout> | undefined;
    void attempt.current.completion.then(() => {
      if (!active) return;
      setResult({ status: 'success', errorMessage: null });
      redirect = setTimeout(() => router.replace('/'), REDIRECT_DELAY_MS);
    }, reason => {
      if (!active) return;
      const message = reason instanceof Error ? reason.message : 'Unknown error';
      setResult({
        status: 'error',
        errorMessage: message === 'Failed to exchange auth code: 403' ? t('openRouterAuthRejected') : message,
      });
    });

    return () => {
      active = false;
      clearTimeout(redirect);
    };
  }, [code, state, error, isLoading, setApiKey, router, t]);

  return result;
}
