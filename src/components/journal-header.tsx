import { Feather } from 'lucide-react';
import { SettingsMenu } from './settings-menu';
import { UserMenu } from './user-menu';

export function JournalHeader(): React.JSX.Element {
  return <header className="shrink-0 border-b bg-card">
    <div className="mx-auto flex h-12 max-w-5xl items-center gap-2 px-3 sm:px-6">
      <Feather className="size-5 text-orange-900 dark:text-orange-200" />
      <span className="flex-1 font-serif text-xl">Mivoa</span>
      <UserMenu />
      <SettingsMenu />
    </div>
  </header>;
}
