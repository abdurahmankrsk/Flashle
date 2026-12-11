import { ArrowDown, ArrowUp, Check, Minus, X } from 'lucide-react';
import type { AttributeComparison } from '../types/character';

interface AttributeTileProps {
  label?: string;
  comparison: AttributeComparison;
  delayIndex?: number;
  isNew?: boolean;
  compact?: boolean;
}

const matchIndicators = {
  correct: { Icon: Check, label: 'Exact match' },
  partial: { Icon: Minus, label: 'Partial match' },
  incorrect: { Icon: X, label: 'No match' },
};

export function AttributeTile({
  label,
  comparison,
  delayIndex = 0,
  isNew = false,
  compact = false,
}: AttributeTileProps) {
  const { status, value, direction } = comparison;
  const { Icon, label: statusLabel } = matchIndicators[status];
  const DirectionIcon = direction === 'higher' ? ArrowUp : direction === 'lower' ? ArrowDown : null;
  const directionLabel = direction === 'higher' ? 'Debuted in a later season' : 'Debuted in an earlier season';
  const animationClass = isNew ? `tile-flip tile-delay-${Math.min(delayIndex, 7)}` : '';
  const sizeClass = compact ? 'clue-tile-compact' : value.length > 28 ? 'clue-tile-square clue-tile-long' : 'clue-tile-square';
  const detail = [value, statusLabel, DirectionIcon && directionLabel, comparison.label].filter(Boolean).join(' · ');

  return (
    <div
      role="cell"
      title={detail}
      className={`game-tile game-tile-${status} ${animationClass} clue-tile ${sizeClass}`}
    >
      <Icon aria-hidden="true" className="match-symbol clue-match-icon" strokeWidth={2.5} />
      <span className="clue-tile-value">
        {value}
        {DirectionIcon && <DirectionIcon aria-hidden="true" className="clue-season-arrow" strokeWidth={2.5} />}
      </span>
      <span className="sr-only">
        {label ? `(${label}) ` : ''}{statusLabel}{DirectionIcon ? `, ${directionLabel}` : ''}{comparison.label ? `, ${comparison.label}` : ''}
      </span>
    </div>
  );
}
