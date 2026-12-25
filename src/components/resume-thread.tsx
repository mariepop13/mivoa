'use client';

import { useCallback, useContext, useState } from 'react';
import { format } from 'date-fns';
import { useStorage } from '@/repositories/storage-provider';
import { OpenRouterApiKeyContext } from '@/context/OpenRouterApiKeyContext';
import { LanguageContext } from '@/context/LanguageContext';
import { useSummaryOperations } from '@/hooks/use-summary-operations';
import { useThreadEntries } from '@/hooks/use-thread-entries';
import { useModel } from '@/context/ModelContext';
import { useChatConversation } from '@/hooks/use-chat-conversation';
import { prepareThreadSources, formatThreadMessage } from '@/ai/utils/thread-context';
import { saveConversationDraft } from '@/app/handlers/journal-handlers';
import { convertTimestampToDate } from '@/utils/journal-utils';
import { ChatMessagesList } from '@/components/chat-messages-list';
import { ChatInputForm } from '@/components/chat-input-form';
import { MemoryDialog } from './memory-dialog';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import type { ChatMessage, ThreadSource } from '@/ai/types/chat';

interface ThreadOptions {
  onContinue?: (content: string, sources: ThreadSource[]) => Promise<void>;
  manual?: boolean;
  busy?: boolean;
  entryId?: string | null;
}

function ThreadSession({ onContinue, busy, entryId }: ThreadOptions): React.JSX.Element {
  const { backend, user } = useStorage();
  const entries = useThreadEntries();
  const { language } = useContext(LanguageContext);
  const { selectedModel } = useModel();
  const { apiKey } = useContext(OpenRouterApiKeyContext);
  const lang = language === 'fr' ? 'fr' : 'en';
  const [ids, setIds] = useState<string[]>([]);
  const [preview, setPreview] = useState<{ sources: ThreadSource[]; content: string } | null>(null);
  const [started, setStarted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dateKey = format(new Date(), 'yyyy-MM-dd');
  const saveDraft = useCallback(async (messages: ChatMessage[], draftId: string | null) => {
    if (!backend || !user) throw new Error('Sources unavailable');
    return saveConversationDraft({
      backend, draftId, entryDateKey: dateKey,
      conversationHistory: messages.map((message) => ({
        ...message, timestamp: convertTimestampToDate(message.timestamp),
      })),
    });
  }, [backend, user, dateKey]);
  const chat = useChatConversation({ dateKey, onDraftSave: saveDraft });
  const [summary, setSummary] = useState<string | null>(null);
  const [summarizing, setSummarizing] = useState(false);
  const { handleSummarizeConversation } = useSummaryOperations({
    dateKey,
    updateEntryState: (_, content) => setSummary(content),
    setIsGeneratingSummary: setSummarizing,
    setSaveError: setError,
  });
  const summarize = () => {
    if (!chat.draftId || summarizing || chat.isTyping) return;
    const history = chat.messages.map((message) => ({
      ...message, timestamp: convertTimestampToDate(message.timestamp),
    }));
    return handleSummarizeConversation(history, chat.draftId);
  };
  const validPreview = preview && (() => {
    try {
      return JSON.stringify(prepareThreadSources(entries, ids)) === JSON.stringify(preview.sources);
    } catch { return false; }
  })();

  const toggleSource = (id: string) => {
    setPreview(null);
    setError(null);
    setIds((current) => current.includes(id) ? current.filter((sourceId) => sourceId !== id) : [...current, id].slice(0, 3));
  };
  const preparePreview = () => {
    try {
      const sources = prepareThreadSources(entries, ids);
      setPreview({ sources, content: formatThreadMessage(sources, lang) });
      setError(null);
    } catch { setError(lang === 'fr' ? 'Sélectionne à nouveau les sources.' : 'Select sources again.'); }
  };
  const sendPreview = async () => {
    if (!preview || !validPreview || !apiKey || chat.isTyping) return;
    setStarted(true);
    await chat.sendMessage(preview.content, preview.sources);
  };

  if (summary !== null) return (
    <div>
      <h3>{lang === 'fr' ? 'Résumé enregistré dans le journal' : 'Summary saved to journal'}</h3>
      <p className="whitespace-pre-wrap">{summary}</p>
    </div>
  );
  if (started) return (
    <div className="flex flex-col h-[52dvh] min-h-[16rem] [@media(max-height:500px)]:h-[calc(96dvh-6.5rem)] [@media(max-height:500px)]:min-h-[12rem]">
      <ChatMessagesList messages={chat.messages} isTyping={chat.isTyping || summarizing} error={error || chat.error}
        isRegenerating={chat.isRegenerating} onEdit={chat.editMessage} onDelete={chat.deleteMessage}
        onRegenerate={chat.regenerateFrom} onUndoEdit={chat.undoEdit} />
      <ChatInputForm onSend={chat.sendMessage} isTyping={chat.isTyping || summarizing}
        canSummarize={Boolean(chat.draftId && !chat.isTyping && !chat.error)}
        onSummarize={summarize} isLoadingSummary={summarizing} />
    </div>
  );
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{lang === 'fr'
        ? 'Choisis 1 à 3 entrées ou Échos. Vérifie les extraits avant de les envoyer (600 caractères par source).'
        : 'Choose 1 to 3 entries or Echoes. Review the excerpts before sending (600 characters per source).'}</p>
      <div className="max-h-48 overflow-y-auto space-y-2">
        {entries.map((entry) => (
          <label key={entry.id} className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={ids.includes(entry.id)}
              disabled={!ids.includes(entry.id) && ids.length >= 3} onChange={() => toggleSource(entry.id)} />
            <span className="min-w-0">{entry.title || entry.date} ({entry.date}){entry.linkedEntryIds?.length ? ' · Écho' : ''}</span>
          </label>
        ))}
      </div>
      <Button onClick={preparePreview} disabled={!ids.length || !user}>{lang === 'fr' ? 'Prévisualiser' : 'Preview'}</Button>
      {preview && <>
        <p className="text-sm">{lang === 'fr' ? 'Modèle choisi' : 'Selected model'}: {selectedModel}</p>
        <pre className="whitespace-pre-wrap break-words text-sm max-h-64 overflow-y-auto border rounded p-3">{preview.content}</pre>
        {!validPreview && <p role="alert">{lang === 'fr' ? 'Une source a changé. Prévisualise à nouveau.' : 'A source changed. Preview again.'}</p>}
        {onContinue && <>
          <p className="text-sm">{lang === 'fr'
            ? "Continuer envoie aussi les messages du chat ouvert à OpenRouter. Un nouveau chat envoie seulement les extraits."
            : "Continuing also sends the open chat history to OpenRouter. A new chat sends only the excerpts."}</p>
          {entryId && ids.includes(entryId) ? (
            <p role="alert">{lang === 'fr' ? 'Retire le résumé du chat ouvert pour continuer ici.' : 'Unselect this chat summary to continue here.'}</p>
          ) : (
            <Button className="h-auto w-full whitespace-normal" disabled={busy || !validPreview || !user || !apiKey}
              onClick={() => void onContinue(preview.content, preview.sources)}>
              {lang === 'fr' ? 'Continuer dans ce chat' : 'Continue in this chat'}
            </Button>
          )}
        </>}
        <Button variant="outline" className="h-auto w-full whitespace-normal" onClick={sendPreview} disabled={!validPreview || !user || !apiKey}>{lang === 'fr' ? 'Envoyer dans un nouveau chat' : 'Send in a new chat'}</Button>
      </>}
      {!apiKey && <p role="alert">{lang === 'fr' ? 'Configure ta clé API dans les paramètres pour envoyer.' : 'Configure your API key in settings to send.'}</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

export function ResumeThread({ onContinue, busy, entryId, manual }: ThreadOptions = {}): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const { language } = useContext(LanguageContext);
  const { user } = useStorage();
  const title = language === 'fr' ? 'Reprendre un fil' : 'Resume a thread';
  return (
    <div className="flex flex-wrap items-center gap-1 border-b px-2 py-1.5">
      <MemoryDialog manual={manual} />
      <Button variant="ghost" className="h-9 px-2 text-xs" disabled={busy} onClick={() => setOpen(true)}>{title}</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl max-h-[90dvh] overflow-y-auto [overflow-wrap:anywhere] [@media(max-height:500px)]:max-h-[96dvh] [@media(max-height:500px)]:gap-2 [@media(max-height:500px)]:p-3">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="[@media(max-height:500px)]:sr-only">{language === 'fr' ? 'Ajoute des extraits au chat ouvert ou démarre un nouveau chat.' : 'Add excerpts to this chat or start a new one.'}</DialogDescription>
          {open && <ThreadSession key={user?.uid || 'signed-out'} busy={busy} entryId={entryId}
            onContinue={onContinue && ((content, sources) => {
              setOpen(false);
              return onContinue(content, sources);
            })} />}
          <Button variant="ghost" onClick={() => setOpen(false)}>{language === 'fr' ? 'Fermer / Annuler' : 'Close / Cancel'}</Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
