'use client';

import { GitBranch, ChartNoAxesCombined, Library, PenLine, Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useTranslation } from '@/hooks/use-translation';

interface JournalBottomBarProps {
  growth?: 'threads' | 'week' | null;
  onGrowth?: (view: 'threads' | 'week') => void;
  onViewModeChange: (mode: 'chat' | 'summary') => void;
  entriesOpen?: boolean;
  onEntries: () => void;
  shouldShowChat: boolean;
}

interface NavButtonProps {
  icon: React.ReactNode;
  label: string;
  isActive: boolean;
  onClick: () => void;
}

function NavButton({ icon, label, isActive, onClick }: NavButtonProps): React.JSX.Element {
  return (
    <button
      type="button"
      aria-current={isActive ? 'page' : undefined}
      onClick={onClick}
      className={cn(
        'flex flex-col items-center justify-center gap-1 flex-1 py-0 px-1 text-xs font-medium transition-colors',
        isActive
          ? 'text-orange-900 dark:text-primary'
          : 'text-muted-foreground hover:text-foreground'
      )}
    >
      <span className={cn(
        'p-1.5 rounded-lg transition-colors',
        isActive ? 'bg-primary/10' : ''
      )}>
        {icon}
      </span>
      {label}
    </button>
  );
}

export function JournalBottomBar({
  growth, onGrowth, onViewModeChange,
  entriesOpen, onEntries,
  shouldShowChat,
}: JournalBottomBarProps): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <nav
      className={cn('shrink-0 pb-[env(safe-area-inset-bottom)] bg-card/95 backdrop-blur-sm border-t border-border')}
      aria-label={t('bottomNavAriaLabel')}
    >
      <div className="flex items-stretch h-16 [@media(max-height:500px)]:h-12">
        <NavButton icon={<Library className="size-5" />} label={t('bottomNavEntries')}
          isActive={!!entriesOpen} onClick={onEntries} />
        <NavButton
          icon={<PenLine className="h-5 w-5" />}
          label={t('bottomNavJournal')}
          isActive={!entriesOpen && !growth && !shouldShowChat}
          onClick={() => onViewModeChange('summary')}
        />
        {onGrowth && <>
          <NavButton icon={<GitBranch className="size-5" />} label={t('growthThreads')}
            isActive={growth === 'threads'} onClick={() => onGrowth('threads')} />
          <NavButton icon={<ChartNoAxesCombined className="size-5" />} label={t('growthWeek')}
            isActive={growth === 'week'} onClick={() => onGrowth('week')} />
        </>}
        <NavButton
          icon={<Sparkles className="h-5 w-5" />}
          label={t('bottomNavChat')}
          isActive={!entriesOpen && !growth && shouldShowChat}
          onClick={() => onViewModeChange('chat')}
        />
      </div>
    </nav>
  );
}
