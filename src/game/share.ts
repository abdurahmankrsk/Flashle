import type { GuessComparison } from '../types/character';

export function generateShareText(
  dayNumber: number,
  comparisons: GuessComparison[],
  isWon: boolean,
  maxGuesses: number = 8,
  difficulty?: string,
  mode: 'daily' | 'practice' | 'archive' = 'daily'
): string {
  const guessCount = comparisons.length;
  const score = isWon ? `${guessCount}/${maxGuesses}` : `X/${maxGuesses}`;
  const formattedDay = String(dayNumber).padStart(4, '0');

  const diffTag = difficulty ? ` [${difficulty}]` : '';
  let header = `⚡ Flashle #${formattedDay}${diffTag} — ${score}`;
  if (mode === 'practice') {
    header = `⚡ Flashle Practice${diffTag} — ${score}`;
  } else if (mode === 'archive') {
    header = `⚡ Flashle Archive #${formattedDay}${diffTag} — ${score}`;
  }

  const grid = comparisons
    .map((comp) => {
      const gEmoji = comp.gender.status === 'correct' ? '🟩' : '🟥';
      const spEmoji =
        comp.species.status === 'correct'
          ? '🟩'
          : comp.species.status === 'partial'
          ? '🟨'
          : '🟥';
      const powEmoji =
        (comp.power || comp.speedster).status === 'correct'
          ? '🟩'
          : (comp.power || comp.speedster).status === 'partial'
          ? '🟨'
          : '🟥';
      const aEmoji =
        comp.alignment.status === 'correct'
          ? '🟩'
          : comp.alignment.status === 'partial'
          ? '🟨'
          : '🟥';

      let sEmoji = '🟥';
      if (comp.firstSeason.status === 'correct') {
        sEmoji = '🟩';
      } else if (comp.firstSeason.direction === 'higher') {
        sEmoji = '⬆️';
      } else if (comp.firstSeason.direction === 'lower') {
        sEmoji = '⬇️';
      }

      const eEmoji =
        comp.earth.status === 'correct'
          ? '🟩'
          : comp.earth.status === 'partial'
          ? '🟨'
          : '🟥';

      const tEmoji =
        comp.teams.status === 'correct'
          ? '🟩'
          : comp.teams.status === 'partial'
          ? '🟨'
          : '🟥';

      return `${gEmoji}${spEmoji}${powEmoji}${aEmoji}${sEmoji}${eEmoji}${tEmoji}`;
    })
    .join('\n');

  const outcome = isWon
    ? `Tachyons synchronized in ${guessCount} ${guessCount === 1 ? 'guess' : 'guesses'}! ⚡`
    : `Ran out of tachyons! 🥀`;

  return `${header}\n\n${grid}\n\n${outcome}\nThink you know The Flash?\nhttps://flashle-game.vercel.app/`;
}

export interface ShareResult {
  success: boolean;
  method: 'native' | 'clipboard';
  canceled?: boolean;
  error?: string;
}

export async function shareResult(shareText: string): Promise<ShareResult> {
  if (typeof navigator !== 'undefined' && navigator.share) {
    try {
      await navigator.share({
        title: 'Flashle',
        text: shareText,
      });
      return { success: true, method: 'native' };
    } catch (e: unknown) {
      if ((e as Error)?.name === 'AbortError') {
        return { success: false, method: 'native', canceled: true, error: 'Share canceled' };
      }
      // Fallback to clipboard if share failed
    }
  }

  // Clipboard fallback
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(shareText);
      return { success: true, method: 'clipboard' };
    } else if (typeof document !== 'undefined') {
      // Legacy fallback
      const textArea = document.createElement('textarea');
      textArea.value = shareText;
      textArea.style.position = 'fixed';
      textArea.style.opacity = '0';
      document.body.appendChild(textArea);
      textArea.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(textArea);
      if (!copied) {
        return { success: false, method: 'clipboard', error: 'Copy command failed' };
      }
      return { success: true, method: 'clipboard' };
    } else {
      return { success: false, method: 'clipboard', error: 'Clipboard unavailable' };
    }
  } catch (err) {
    return { success: false, method: 'clipboard', error: String(err) };
  }
}
