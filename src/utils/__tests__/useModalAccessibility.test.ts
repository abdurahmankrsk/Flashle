import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const refs: Array<{ current: unknown }> = [];
let refIndex = 0;

interface EffectSlot {
  deps?: unknown[];
  cleanup?: () => void;
}
const effectSlots: EffectSlot[] = [];
let effectIndex = 0;

vi.mock('react', () => ({
  useRef: (initialValue: unknown) => {
    if (!refs[refIndex]) {
      refs[refIndex] = { current: initialValue };
    }
    return refs[refIndex++];
  },
  useEffect: (effect: () => void | (() => void), deps?: unknown[]) => {
    const idx = effectIndex++;
    const slot = effectSlots[idx] ?? (effectSlots[idx] = {});
    const depsChanged =
      !slot.deps ||
      !deps ||
      deps.length !== slot.deps.length ||
      deps.some((dep, i) => !Object.is(dep, slot.deps![i]));

    if (depsChanged) {
      slot.cleanup?.();
      slot.cleanup = undefined;
      slot.deps = deps ? [...deps] : undefined;
      const nextCleanup = effect();
      if (typeof nextCleanup === 'function') {
        slot.cleanup = nextCleanup;
      }
    }
  },
}));

import { useModalAccessibility } from '../useModalAccessibility';

const originalWindowDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'window');
const originalDocumentDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'document');

describe('useModalAccessibility', () => {
  let keydownListener: ((e: KeyboardEvent) => void) | undefined;
  let triggerFocus: ReturnType<typeof vi.fn>;
  let firstButtonFocus: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    refs.length = 0;
    refIndex = 0;
    effectSlots.length = 0;
    effectIndex = 0;
    keydownListener = undefined;

    triggerFocus = vi.fn();
    firstButtonFocus = vi.fn();

    Object.defineProperty(globalThis, 'document', {
      value: {
        activeElement: { focus: triggerFocus },
      },
      configurable: true,
      writable: true,
    });

    Object.defineProperty(globalThis, 'window', {
      value: {
        addEventListener: vi.fn((event: string, listener: (e: KeyboardEvent) => void) => {
          if (event === 'keydown') {
            keydownListener = listener;
          }
        }),
        removeEventListener: vi.fn((event: string, listener: (e: KeyboardEvent) => void) => {
          if (event === 'keydown' && keydownListener === listener) {
            keydownListener = undefined;
          }
        }),
      },
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    for (const slot of effectSlots) {
      slot.cleanup?.();
    }
    if (originalWindowDescriptor) {
      Object.defineProperty(globalThis, 'window', originalWindowDescriptor);
    }
    if (originalDocumentDescriptor) {
      Object.defineProperty(globalThis, 'document', originalDocumentDescriptor);
    }
  });

  function prepareRender(modalEl?: unknown) {
    refIndex = 0;
    effectIndex = 0;
    if (modalEl !== undefined && !refs[0]) {
      refs[0] = { current: modalEl };
    }
  }

  function ModalHarness(props: { isOpen: boolean; onClose: () => void }) {
    return useModalAccessibility(props.isOpen, props.onClose);
  }

  it('does not reset focus when parent re-renders with a new onClose callback while open', () => {
    const firstClose = vi.fn();
    const secondClose = vi.fn();
    const modalEl = {
      focus: vi.fn(),
      querySelectorAll: vi.fn(() => [{ focus: firstButtonFocus }]),
    };

    // Initial open
    prepareRender(modalEl);
    ModalHarness({ isOpen: true, onClose: firstClose });
    expect(firstButtonFocus).toHaveBeenCalledTimes(1);
    expect(triggerFocus).not.toHaveBeenCalled();

    // Parent re-renders (e.g. countdown tick) with a new inline onClose function
    prepareRender();
    ModalHarness({ isOpen: true, onClose: secondClose });
    expect(firstButtonFocus).toHaveBeenCalledTimes(1);
    expect(triggerFocus).not.toHaveBeenCalled();

    // Pressing Escape invokes the latest onClose callback
    const preventDefault = vi.fn();
    keydownListener?.({ key: 'Escape', preventDefault } as unknown as KeyboardEvent);
    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(firstClose).not.toHaveBeenCalled();
    expect(secondClose).toHaveBeenCalledTimes(1);

    // Closing the modal restores focus to the original trigger element
    prepareRender();
    ModalHarness({ isOpen: false, onClose: secondClose });
    expect(triggerFocus).toHaveBeenCalledTimes(1);
  });
});
