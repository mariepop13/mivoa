'use client';

import { useContext, useEffect } from 'react';
import { QuestionContext } from './question-context';
import { Button } from '@/components/ui/button';
import { Send, Sparkles } from 'lucide-react';
import { useTranslation } from '@/hooks/use-translation';
import { useChatInput } from '@/hooks/use-chat-input';

interface ChatInputFormProps {
  onSend: (message: string) => Promise<void>;
  isTyping: boolean;
  canSummarize: boolean;
  onSummarize: () => void;
  isLoadingSummary: boolean;
}

export function ChatInputForm({
  onSend,
  isTyping,
  canSummarize,
  onSummarize,
  isLoadingSummary,
}: ChatInputFormProps): React.JSX.Element {
  const { t } = useTranslation();
  const { inputValue, setInputValue, handleSend, handleKeyDown, canSend } = useChatInput({
    onSend,
    isTyping,
  });

  const { question, setQuestion } = useContext(QuestionContext);
  useEffect(() => {
    if (!question) return;
    setInputValue(inputValue ? inputValue + '\n' + question : question);
    setQuestion('');
  }, [question, setQuestion, inputValue, setInputValue]);

  return (
    <div className="border-t border-border/60 bg-card/50 backdrop-blur-sm px-2 sm:px-6 py-2 sm:py-5 [@media(max-height:500px)]:!py-1">
      <div className="max-w-3xl mx-auto space-y-4 [@media(max-height:500px)]:space-y-1">
        {canSummarize && (
          <div className="flex justify-center pb-1">
            <Button
              type="button"
              variant="outline"
              onClick={onSummarize}
              disabled={isLoadingSummary}
              className="w-full h-auto whitespace-normal sm:w-auto shadow-sm"
            >
              <Sparkles className="h-4 w-4 mr-2" />
              {isLoadingSummary ? t('generatingSummary') : t('summarizeConversation')}
            </Button>
          </div>
        )}
        <div className="flex gap-3">
          <textarea
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={handleKeyDown}
            aria-label={t('typeMessage')}
            placeholder={t('typeMessage')}
            className="min-w-0 flex-1 min-h-[60px] max-h-[200px] resize-none rounded-lg border
              border-input bg-background px-4 py-3 text-sm placeholder:text-muted-foreground focus-visible:outline-none
              focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed 
              disabled:opacity-50"
            disabled={isTyping}
          />
          <Button
            type="button"
            onClick={handleSend}
            disabled={!canSend}
            className="self-end"
            aria-label={t('send')}
          >
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}

