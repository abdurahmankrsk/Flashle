export interface ComboboxSelectionState {
  isOpen: boolean;
  selectedIndex: number;
}

export type ComboboxKey = 'ArrowDown' | 'ArrowUp' | 'Enter' | 'Escape';

export interface ComboboxTransitionResult {
  nextState: ComboboxSelectionState;
  submitIndex: number | null;
}

/**
 * Clamps a combobox active option index into valid bounds [0, itemCount - 1].
 * Returns 0 when the list is empty.
 */
export function clampSelectedIndex(selectedIndex: number, itemCount: number): number {
  if (itemCount <= 0) return 0;
  if (selectedIndex < 0) return 0;
  if (selectedIndex >= itemCount) return itemCount - 1;
  return selectedIndex;
}

/**
 * Computes the next combobox open/selection state and optional submission index
 * for keyboard navigation (ArrowDown, ArrowUp, Enter, Escape).
 */
export function reduceComboboxKey(
  state: ComboboxSelectionState,
  key: ComboboxKey,
  itemCount: number
): ComboboxTransitionResult {
  if (key === 'Escape') {
    return {
      nextState: {
        isOpen: false,
        selectedIndex: clampSelectedIndex(state.selectedIndex, itemCount),
      },
      submitIndex: null,
    };
  }

  if (itemCount <= 0) {
    return {
      nextState: { isOpen: false, selectedIndex: 0 },
      submitIndex: null,
    };
  }

  const clampedIndex = clampSelectedIndex(state.selectedIndex, itemCount);

  if (key === 'ArrowDown') {
    if (!state.isOpen) {
      return {
        nextState: { isOpen: true, selectedIndex: clampedIndex },
        submitIndex: null,
      };
    }
    return {
      nextState: { isOpen: true, selectedIndex: (clampedIndex + 1) % itemCount },
      submitIndex: null,
    };
  }

  if (key === 'ArrowUp') {
    if (!state.isOpen) {
      return {
        nextState: { isOpen: true, selectedIndex: itemCount - 1 },
        submitIndex: null,
      };
    }
    return {
      nextState: { isOpen: true, selectedIndex: (clampedIndex - 1 + itemCount) % itemCount },
      submitIndex: null,
    };
  }

  // Enter
  if (state.isOpen) {
    return {
      nextState: { isOpen: true, selectedIndex: clampedIndex },
      submitIndex: clampedIndex,
    };
  }

  if (itemCount === 1) {
    return {
      nextState: { isOpen: false, selectedIndex: 0 },
      submitIndex: 0,
    };
  }

  return {
    nextState: { isOpen: false, selectedIndex: clampedIndex },
    submitIndex: null,
  };
}
