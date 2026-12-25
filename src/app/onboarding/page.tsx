'use client';

import { useContext, useEffect } from 'react';
import { useTranslation } from '@/hooks/use-translation';
import { useRouter } from 'next/navigation';
import { OpenRouterApiKeyContext } from '@/context/OpenRouterApiKeyContext';
import { OpenRouterApiKeySetup } from '@/components/openrouter-api-key-setup';

export default function OnboardingPage(): React.JSX.Element {
  const router = useRouter();
  const { t } = useTranslation();
  const { apiKey, isLoading } = useContext(OpenRouterApiKeyContext);

  useEffect(() => {
    if (!isLoading && apiKey) {
      router.replace('/');
    }
  }, [apiKey, isLoading, router]);

  return (
    <main className="flex min-h-dvh py-6 items-center justify-center bg-background">
      <div className="w-full max-w-md px-4">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-headline font-bold mb-2">{t('welcomeMivoa')}</h1>
          <p className="text-muted-foreground">
            {t('onboardingOpenRouter')}
          </p>
        </div>
        <OpenRouterApiKeySetup onCompletion={() => router.push('/')} />
      </div>
    </main>
  );
}
