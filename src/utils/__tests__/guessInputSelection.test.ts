import { describe, it, expect } from 'vitest';
import { clampSelectedIndex, reduceComboboxKey } from '../guessInputSelection';

describe('GuessInput Combobox Selection & Keyboard Navigation', () => {
  it('clamps out-of-bounds selectedIndex when filtered suggestions shrink', () => {
    expect(clampSelectedIndex(5, 4)).toBe(3);
    expect(clampSelectedIndex(5, 1)).toBe(0);
    expect(clampSelectedIndex(-2, 4)).toBe(0);
    expect(clampSelectedIndex(3, 0)).toBe(0);
    expect(clampSelectedIndex(2, 5)).toBe(2);
  });

  it('submits the clamped last item on Enter instead of silently failing when selectedIndex exceeded list length', () => {
    const result = reduceComboboxKey({ isOpen: true, selectedIndex: 5 }, 'Enter', 3);
    expect(result.submitIndex).toBe(2);
    expect(result.nextState.selectedIndex).toBe(2);
  });

  it('reopens the dropdown on ArrowUp when closed, selecting the last option', () => {
    const result = reduceComboboxKey({ isOpen: false, selectedIndex: 0 }, 'ArrowUp', 5);
    expect(result.nextState).toEqual({ isOpen: true, selectedIndex: 4 });
    expect(result.submitIndex).toBeNull();
  });

  it('reopens the dropdown on ArrowDown when closed, preserving clamped selection', () => {
    const result = reduceComboboxKey({ isOpen: false, selectedIndex: 6 }, 'ArrowDown', 4);
    expect(result.nextState).toEqual({ isOpen: true, selectedIndex: 3 });
    expect(result.submitIndex).toBeNull();
  });

  it('wraps around cleanly on ArrowDown and ArrowUp while open', () => {
    const wrapDown = reduceComboboxKey({ isOpen: true, selectedIndex: 3 }, 'ArrowDown', 4);
    expect(wrapDown.nextState).toEqual({ isOpen: true, selectedIndex: 0 });

    const wrapUp = reduceComboboxKey({ isOpen: true, selectedIndex: 0 }, 'ArrowUp', 4);
    expect(wrapUp.nextState).toEqual({ isOpen: true, selectedIndex: 3 });
  });

  it('submits the sole match on Enter even when the dropdown was dismissed', () => {
    const single = reduceComboboxKey({ isOpen: false, selectedIndex: 0 }, 'Enter', 1);
    expect(single.submitIndex).toBe(0);

    const multiple = reduceComboboxKey({ isOpen: false, selectedIndex: 0 }, 'Enter', 3);
    expect(multiple.submitIndex).toBeNull();
  });

  it('handles empty lists safely without producing NaN', () => {
    expect(reduceComboboxKey({ isOpen: true, selectedIndex: 2 }, 'ArrowDown', 0)).toEqual({
      nextState: { isOpen: false, selectedIndex: 0 },
      submitIndex: null,
    });
    expect(reduceComboboxKey({ isOpen: true, selectedIndex: 2 }, 'ArrowUp', 0)).toEqual({
      nextState: { isOpen: false, selectedIndex: 0 },
      submitIndex: null,
    });
    expect(reduceComboboxKey({ isOpen: true, selectedIndex: 2 }, 'Enter', 0)).toEqual({
      nextState: { isOpen: false, selectedIndex: 0 },
      submitIndex: null,
    });
  });

  it('closes the dropdown on Escape', () => {
    const result = reduceComboboxKey({ isOpen: true, selectedIndex: 2 }, 'Escape', 4);
    expect(result.nextState).toEqual({ isOpen: false, selectedIndex: 2 });
    expect(result.submitIndex).toBeNull();
  });
});
