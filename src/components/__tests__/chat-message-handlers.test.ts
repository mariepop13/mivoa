import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMessageHandlers } from '../chat-message-handlers';

afterEach(() => vi.restoreAllMocks());

describe('chat message UI callbacks', () => {
  it.each([
    ['handleEditSave', 'Failed to edit message'],
    ['handleDeleteConfirm', 'Failed to delete message'],
    ['handleRegenerateConfirm', 'Failed to regenerate'],
    ['handleUndoEdit', 'Failed to undo edit'],
  ] as const)('settles %s failures without unhandled rejection or error-payload logging', async (handler, notice) => {
    const logger = vi.spyOn(console, 'error').mockImplementation(() => {});
    const closeDialog = vi.fn();
    const renderedError = { message: '' };
    const rejectAfterRendering = vi.fn(async () => {
      renderedError.message = 'Synthetic source unavailable';
      throw new Error('Synthetic failure detail');
    });
    const callbacks = createMessageHandlers({
      messageIndex: 1,
      onEdit: rejectAfterRendering,
      onDelete: rejectAfterRendering,
      onRegenerate: rejectAfterRendering,
      onUndoEdit: rejectAfterRendering,
      onEditDialogClose: closeDialog,
    });

    await expect(callbacks[handler]('Synthetic edited message')).resolves.toBeUndefined();

    expect(renderedError.message).toBe('Synthetic source unavailable');
    expect(logger).toHaveBeenCalledExactlyOnceWith(notice);
    expect(closeDialog).not.toHaveBeenCalled();
  });

  it('preserves successful edit parameters and closes only after completion', async () => {
    const onEdit = vi.fn().mockResolvedValue(undefined);
    const closeDialog = vi.fn();
    const logger = vi.spyOn(console, 'error').mockImplementation(() => {});
    const callbacks = createMessageHandlers({ messageIndex: 2, onEdit, onEditDialogClose: closeDialog });

    await callbacks.handleEditSave('Synthetic edited message');

    expect(onEdit).toHaveBeenCalledExactlyOnceWith(2, 'Synthetic edited message');
    expect(closeDialog).toHaveBeenCalledTimes(1);
    expect(logger).not.toHaveBeenCalled();
  });
});
