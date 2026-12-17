import { describe, it, expect, vi, afterEach } from 'vitest';
import { shareResult } from '../share';

const originalNavigatorDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator');

function mockNavigator(value: Partial<Navigator>) {
  Object.defineProperty(globalThis, 'navigator', {
    value,
    configurable: true,
    writable: true,
  });
}

afterEach(() => {
  vi.restoreAllMocks();
  if (originalNavigatorDescriptor) {
    Object.defineProperty(globalThis, 'navigator', originalNavigatorDescriptor);
  }
});

describe('shareResult', () => {
  it('returns canceled: true on native share AbortError without falling back to clipboard', async () => {
    const abortError = new Error('User canceled share');
    abortError.name = 'AbortError';
    const writeText = vi.fn().mockResolvedValue(undefined);

    mockNavigator({
      share: vi.fn().mockRejectedValue(abortError),
      clipboard: { writeText } as unknown as Clipboard,
    });

    const result = await shareResult('Flashle test share');

    expect(result).toEqual({
      success: false,
      method: 'native',
      canceled: true,
      error: 'Share canceled',
    });
    expect(writeText).not.toHaveBeenCalled();
  });

  it('falls back to clipboard when native share throws a non-abort error', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);

    mockNavigator({
      share: vi.fn().mockRejectedValue(new Error('Share unavailable')),
      clipboard: { writeText } as unknown as Clipboard,
    });

    const result = await shareResult('Flashle test share');

    expect(result).toEqual({
      success: true,
      method: 'clipboard',
    });
    expect(writeText).toHaveBeenCalledWith('Flashle test share');
  });

  it('returns success: true for native share completion', async () => {
    const share = vi.fn().mockResolvedValue(undefined);

    mockNavigator({ share });

    const result = await shareResult('Flashle test share');

    expect(result).toEqual({
      success: true,
      method: 'native',
    });
    expect(share).toHaveBeenCalledWith({
      title: 'Flashle',
      text: 'Flashle test share',
    });
  });

  it('returns failure without canceled flag when clipboard copy fails', async () => {
    mockNavigator({
      clipboard: {
        writeText: vi.fn().mockRejectedValue(new Error('Permission denied')),
      } as unknown as Clipboard,
    });

    const result = await shareResult('Flashle test share');

    expect(result.success).toBe(false);
    expect(result.method).toBe('clipboard');
    expect(result.canceled).toBeUndefined();
    expect(result.error).toContain('Permission denied');
  });
});
