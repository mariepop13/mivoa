'use client';

import { useContext, useEffect, useRef } from 'react';
import { OAuthConnectButton } from '@/components/oauth-connect-button';
import { OPENROUTER_UNAUTHORIZED } from '@/ai/services/openrouter-client';
import { ChatMessage } from '@/components/chat-message';
import { ChatEmptyState } from '@/components/chat-empty-state';
import { ChatTypingIndicator } from '@/components/chat-typing-indicator';
import { useTranslation } from '@/hooks/use-translation';
import { OpenRouterApiKeyContext } from '@/context/OpenRouterApiKeyContext';
import type { ChatMessage as ChatMessageType } from '@/ai/types/chat';

interface ChatMessagesListProps {
  messages: ChatMessageType[];
  isTyping: boolean;
  isRegenerating?: boolean;
  error: string | null;
  onEdit?: (messageIndex: number, newContent: string) => Promise<void>;
  onDelete?: (messageIndex: number) => Promise<void>;
  onRegenerate?: (messageIndex: number) => Promise<void>;
  onUndoEdit?: (messageIndex: number) => Promise<void>;
}

function renderApiKeyWarning(t: (key: string) => string): React.JSX.Element {
  return (
    <div role="status" aria-live="polite" className="bg-yellow-500/10 border border-yellow-500/20 text-yellow-600 dark:text-yellow-400 rounded-lg px-4 py-3 text-sm">
      <p className="font-medium mb-1">{t('openRouterApiKeyRequired')}</p>
      <p className="text-xs opacity-90">{t('openRouterApiKeyRequiredDescription')}</p>
    </div>
  );
}

function renderMessages(
  messages: ChatMessagesListProps['messages'],
  isTyping: boolean,
  onEdit?: ChatMessagesListProps['onEdit'],
  onDelete?: ChatMessagesListProps['onDelete'],
  onRegenerate?: ChatMessagesListProps['onRegenerate'],
  onUndoEdit?: ChatMessagesListProps['onUndoEdit']
): React.JSX.Element[] {
  return messages.map((message, index) => {
    const timestampMs = message.timestamp instanceof Date
      ? message.timestamp.getTime()
      : message.timestamp.toMillis();
    return (
      <ChatMessage
        key={`${timestampMs}-${index}`}
        message={message}
        messageIndex={index}
        totalMessages={messages.length}
        isTyping={isTyping}
        onEdit={onEdit}
        onDelete={onDelete}
        onRegenerate={onRegenerate}
        onUndoEdit={onUndoEdit}
      />
    );
  });
}

export function ChatMessagesList({
  messages,
  isTyping,
  isRegenerating = false,
  error,
  onEdit,
  onDelete,
  onRegenerate,
  onUndoEdit,
}: ChatMessagesListProps): React.JSX.Element {
  const { t } = useTranslation();
  const { apiKey, isLoading: isApiKeyLoading } = useContext(OpenRouterApiKeyContext);

  const list = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  useEffect(() => {
    const element = list.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      if (atBottom.current) element.scrollTop = element.scrollHeight;
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    atBottom.current = true;
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [messages, isTyping, error]);

  return (
    <div ref={list} onScroll={({ currentTarget }) => {
      const { scrollTop, scrollHeight, clientHeight } = currentTarget;
      atBottom.current = scrollHeight - scrollTop - clientHeight <= 2;
    }} className="min-h-0 flex-1 overflow-y-auto px-2 sm:px-6 py-3 sm:py-6 lg:py-8">
      <div className="max-w-3xl mx-auto space-y-5">
        {!isApiKeyLoading && !apiKey && renderApiKeyWarning(t)}
        {messages.length === 0 && <ChatEmptyState />}
        {renderMessages(messages, isTyping, onEdit, onDelete, onRegenerate, onUndoEdit)}
        {isTyping && (
          <ChatTypingIndicator
            message={isRegenerating ? t('regeneratingResponse', 'Regenerating response...') : undefined}
          />
        )}
        {error === OPENROUTER_UNAUTHORIZED ? (
          <div className="space-y-3 rounded-lg border bg-background p-3 text-sm text-foreground">
            <p role="alert">{t('openRouterUnauthorized')}</p>
            <OAuthConnectButton />
          </div>
        ) : error && (
          <div className="bg-destructive/10 text-foreground rounded-lg px-4 py-3 text-sm">
            {t('error')} {error}
          </div>
        )}
      </div>
    </div>
  );
}

