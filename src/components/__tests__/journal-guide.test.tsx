import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { JournalGuide } from '../journal-guide';
import { journalReflection } from '@/lib/journal-guide';

vi.mock('@/hooks/use-translation', () => ({ useTranslation: () => ({ language: 'fr' }) }));

describe('local journal reflection', () => {
  it('asks a contextual question and appends an answer to the latest text without rewriting it', () => {
    const onChange = vi.fn();
    const props = { onChange, entryId: 'a', content: 'Mon aquarelle.' };
    const { rerender } = render(<JournalGuide {...props} />);
    fireEvent.click(screen.getByText('Répondre'));
    const answer = screen.getByRole('textbox');
    expect(screen.getByText('Ajouter au journal')).toBeDisabled();
    fireEvent.change(answer, { target: { value: 'Les reflets.' } });
    const updated = 'Mon aquarelle. Je suis fatiguée.';
    rerender(<JournalGuide {...props} content={updated} />);
    fireEvent.click(screen.getByText('Ajouter au journal'));
    expect(onChange).toHaveBeenCalledWith(`${updated}\n\nQuel détail aimerais-tu explorer la prochaine fois que tu créeras ?\nLes reflets.`);
  });

  it('does not move unsent answers between entries', () => {
    const props = { content: 'Une journée.', onChange: vi.fn() };
    const { rerender } = render(<JournalGuide {...props} entryId="old" />);
    fireEvent.click(screen.getByText('Répondre'));
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Privé.' } });
    rerender(<JournalGuide {...props} entryId="new" />);
    fireEvent.click(screen.getByText('Répondre'));
    expect(screen.getByRole('textbox')).toHaveValue('');
  });

  it('allows passing and reviewing exact statements without changing the entry', () => {
    const onChange = vi.fn();
    render(<JournalGuide entryId={null} onChange={onChange}
      content="Le lac. Je suis fière du résultat. Je remarque les reflets." />);
    fireEvent.click(screen.getByText('Passer'));
    fireEvent.click(screen.getByText('Terminer'));
    expect(screen.getByText('Le lac.')).toBeVisible();
    expect(screen.getByText('Je suis fière du résultat.')).toBeVisible();
    expect(screen.getByText('Je remarque les reflets.')).toBeVisible();
    fireEvent.click(screen.getByText('Continuer à écrire'));
    expect(onChange).not.toHaveBeenCalled();
  });

  it('quotes negation and avoids attributing third-party emotions to the writer', () => {
    expect(journalReflection('I am not sad.', 'en').emotions).toBe('I am not sad.');
    expect(journalReflection('My friend is tired.', 'en').emotions).toBeUndefined();
    expect(journalReflection('I finished my painting.', 'en').question).toContain('create');
  });
});
