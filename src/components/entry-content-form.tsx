'use client';

import { memo } from 'react';
import { AiPromptSuggestion } from '@/components/ai-prompt-suggestion';
import { WordCountBadge } from '@/components/word-count-badge';
import { useTranslation } from '@/hooks/use-translation';
import ReactMarkdown from 'react-markdown';
import type { Components } from 'react-markdown';
import type { RecentEntry } from '@/ai/types/journal';

const TEXTAREA_MIN_HEIGHT = '400px';

const markdownComponents: Components = {
  p: ({ children }) => <span>{children}</span>,
  strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
  em: ({ children }) => <em className="italic">{children}</em>,
};

const EntryTitle = memo(function EntryTitle({ title }: { title: string }) {
  return (
    <div className="pt-6 sm:pt-8 lg:pt-10 pb-6 sm:pb-8 lg:pb-10 border-b border-border/40">
      <h2 className="text-lg sm:text-xl lg:text-2xl font-headline font-semibold text-foreground">
        <ReactMarkdown
          components={markdownComponents}
          allowedElements={['p', 'strong', 'em']}
          unwrapDisallowed
        >
          {title}
        </ReactMarkdown>
      </h2>
    </div>
  );
});

interface EntryContentFormProps {
  content: string;
  title?: string;
  recentEntries: RecentEntry[];
  onContentChange: (content: string) => void;
}

export function EntryContentForm({
  content,
  title,
  recentEntries,
  onContentChange,
}: EntryContentFormProps): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <div className="flex-1 flex flex-col px-4 sm:px-6 lg:px-8 max-w-3xl w-full mx-auto">
      {title && <EntryTitle title={title} />}
      <div className="flex-1 pt-5 sm:pt-6 lg:pt-8">
        {!content.trim() && (
          <div className="mb-5 sm:mb-6">
            <AiPromptSuggestion
              localOnly={process.env.NEXT_PUBLIC_STORAGE_BACKEND === 'local'}
              recentEntries={recentEntries}
              onPromptSelected={(prompt) => {
                onContentChange(prompt);
              }}
            />
          </div>
        )}
        <textarea
          value={content}
          onChange={(e) => onContentChange(e.target.value)}
          placeholder={t('writeYourThoughts')}
          aria-label={t('writeYourThoughts')}
          className="flex-1 w-full resize-none bg-transparent text-foreground
            placeholder:text-muted-foreground focus:outline-none focus-visible:ring-2
            focus-visible:ring-ring text-base sm:text-[1.125rem]
            leading-[1.85] font-serif py-2 tracking-[0.01em]"
          style={{ minHeight: process.env.NEXT_PUBLIC_STORAGE_BACKEND === 'local' ? 'clamp(9rem, 23dvh, 20rem)' : TEXTAREA_MIN_HEIGHT }}
        />
        <div className="mt-2">
          <WordCountBadge content={content} />
        </div>
      </div>
    </div>
  );
}
