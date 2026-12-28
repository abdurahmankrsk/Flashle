import type { FlashCharacter } from '../types/character';

export interface SearchMatch {
  character: FlashCharacter;
  score: number;
  matchedAlias?: string;
}

/**
 * Normalizes text for lenient searching:
 * - Lowercases and strips diacritics
 * - Normalizes stylized inline "%" (e.g. "Kilg%re" -> "kilgore")
 * - Removes periods so "H.R." becomes "hr" and "Dr." becomes "dr"
 * - Replaces remaining punctuation (parentheses, hyphens, quotes, slashes) with spaces
 */
export function cleanText(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/([a-z])%([a-z])/g, '$1o$2')
    .replace(/\./g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\bdoctor\b/g, 'dr')
    .replace(/\bprofessor\b/g, 'prof')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Strips all non-alphanumeric characters for compact prefix/initials matching
 */
export function compactText(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/([a-z])%([a-z])/g, '$1o$2')
    .replace(/\bdoctor\b/g, 'dr')
    .replace(/\bprofessor\b/g, 'prof')
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Robust character search with prioritized ranking:
 * 1. Exact full name / alias match (Score 100)
 * 2. Exact full name match ignoring leading "The " (Score 98 - e.g. "flash" -> "The Flash")
 * 3. Exact word match on initials / name / alias token (Score 95 - e.g. "hr" -> "H.R. Wells")
 * 4. Prefix match on full name (Score 90) or after leading "The " (Score 88)
 * 5. Prefix match on alias (Score 85 - e.g. "harr" matches "Harrison Wells of Earth-19")
 * 6. Prefix match on any word in name (Score 80)
 * 7. Prefix match on any word in alias (Score 75)
 * 8. Initials match (Score 70 - e.g. "hrw" -> H.R. Wells)
 * 9. Multi-token match across name / alias words (Score 65-60 - e.g. "original wells", "dr light earth 2")
 * 10. Substring matches on name, alias, actor, role (Score 40-10)
 */
export function searchCharacters(
  characters: FlashCharacter[],
  query: string,
  excludedIds: string[] = [],
  limit = 8
): SearchMatch[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];

  const cleanQ = cleanText(query);
  const compactQ = compactText(query);
  if (!cleanQ && !compactQ) return [];

  const queryTokens = cleanQ.split(' ').filter(Boolean);
  const excludedSet = new Set(excludedIds);
  const scored: (SearchMatch & {
    matchedPrimaryName: boolean;
    aliasRank: number;
    matchedTextLength: number;
  })[] = [];

  for (const c of characters) {
    if (excludedSet.has(c.id)) continue;

    const cleanName = cleanText(c.name);
    const compactName = compactText(c.name);
    const nameWords = cleanName.split(' ').filter(Boolean);

    const cleanAliases = c.aliases.map(cleanText);
    const compactAliases = c.aliases.map(compactText);
    const allAliasWords = cleanAliases.flatMap((a) => a.split(' ').filter(Boolean));
    const identityWords = [...nameWords, ...allAliasWords];

    const cleanActor = cleanText(c.actor);
    const cleanRole = cleanText(c.role);

    let score = 0;
    let matchedPrimaryName = false;

    // 1. Exact match on full name or alias
    if (cleanName === cleanQ || compactName === compactQ) {
      score = 100;
      matchedPrimaryName = true;
    } else if (cleanAliases.some((a) => a === cleanQ) || compactAliases.some((a) => a === compactQ)) {
      score = 100;
    }
    // 2. Exact name match ignoring leading "the " (e.g. "flash" -> "The Flash", "atom" -> "The Atom")
    else if (cleanName === `the ${cleanQ}`) {
      score = 98;
      matchedPrimaryName = true;
    }
    // 3. Exact word match on name word or alias word (e.g. typing "hr" matches "H.R." in "H.R. Wells")
    else if (nameWords.some((w) => w === cleanQ || w === compactQ)) {
      score = 95;
      matchedPrimaryName = true;
    } else if (allAliasWords.some((w) => w === cleanQ || w === compactQ)) {
      score = 95;
    }
    // 4. Name starts with query (directly or after leading "the ")
    else if (cleanName.startsWith(cleanQ) || compactName.startsWith(compactQ)) {
      score = 90;
      matchedPrimaryName = true;
    } else if (cleanName.startsWith(`the ${cleanQ}`)) {
      score = 88;
      matchedPrimaryName = true;
    }
    // 5. Alias starts with query
    else if (cleanAliases.some((a) => a.startsWith(cleanQ)) || compactAliases.some((a) => a.startsWith(compactQ))) {
      score = 85;
    }
    // 6. Any word in name starts with query
    else if (nameWords.some((w) => w.startsWith(cleanQ))) {
      score = 80;
      matchedPrimaryName = true;
    }
    // 7. Any word in alias starts with query
    else if (allAliasWords.some((w) => w.startsWith(cleanQ))) {
      score = 75;
    }
    // 8. Initials match (e.g. "hrw" -> H.R. Wells)
    else if (nameWords.length > 1 && nameWords.map((w) => w[0]).join('') === compactQ) {
      score = 70;
      matchedPrimaryName = true;
    }
    // 9. Multi-token match across name or name+alias words (e.g. "original wells", "nora speed", "dr light earth 2")
    else if (
      queryTokens.length > 1 &&
      queryTokens.every((token) => nameWords.some((w) => w.startsWith(token)))
    ) {
      score = 65;
      matchedPrimaryName = true;
    } else if (
      queryTokens.length > 1 &&
      queryTokens.every((token) => identityWords.some((w) => w.startsWith(token)))
    ) {
      score = 60;
    }
    // 10. Substring match
    else if (cleanName.includes(cleanQ) || compactName.includes(compactQ)) {
      score = 40;
      matchedPrimaryName = true;
    } else if (cleanAliases.some((a) => a.includes(cleanQ)) || compactAliases.some((a) => a.includes(compactQ))) {
      score = 35;
    } else if (cleanActor.includes(cleanQ)) {
      score = 20;
    } else if (cleanRole.includes(cleanQ)) {
      score = 10;
    }

    if (score > 0) {
      let matchedAlias: string | undefined;
      let aliasRank = 4;
      let matchedTextLength = cleanName.length;

      // Only surface a specific matched alias when the query didn't already match the main name,
      // so direct primary-name searches keep showing the character's default subtitle (aliases[0]).
      if (!matchedPrimaryName) {
        const aliasOnlyTokens =
          queryTokens.length > 1
            ? queryTokens.filter((token) => !nameWords.some((w) => w.startsWith(token)))
            : [];

        for (let i = 0; i < c.aliases.length; i++) {
          const ca = cleanAliases[i];
          const compA = compactAliases[i];
          const aliasWords = ca.split(' ').filter(Boolean);

          const directMatch = ca.includes(cleanQ) || compA.includes(compactQ);
          const tokenMatch =
            !directMatch &&
            aliasOnlyTokens.length > 0 &&
            aliasOnlyTokens.every((token) => aliasWords.some((w) => w.startsWith(token)));

          if (!directMatch && !tokenMatch) continue;

          const startsAtFirstWord =
            ca.startsWith(cleanQ) ||
            compA.startsWith(compactQ) ||
            (aliasWords.length > 0 && (aliasWords[0] === cleanQ || aliasWords[0] === compactQ));

          // Prefer primary civilian/canonical subtitle (aliases[0]) and leading-word matches
          // over secondary aliases or trailing-word matches (e.g. "barry" -> "Barry Allen" over "Time Remnant Barry").
          const candidateRank = (i === 0 ? 0 : 2) + (startsAtFirstWord ? 0 : 1);
          const candidateLen = ca.length;

          if (
            candidateRank < aliasRank ||
            (candidateRank === aliasRank && candidateLen < matchedTextLength) ||
            !matchedAlias
          ) {
            matchedAlias = c.aliases[i];
            aliasRank = candidateRank;
            matchedTextLength = candidateLen;
          }
        }
      }

      scored.push({
        character: c,
        score,
        matchedAlias,
        matchedPrimaryName,
        aliasRank,
        matchedTextLength,
      });
    }
  }

  return scored
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.matchedPrimaryName !== b.matchedPrimaryName) {
        return a.matchedPrimaryName ? -1 : 1;
      }
      if (!a.matchedPrimaryName && !b.matchedPrimaryName) {
        if (a.aliasRank !== b.aliasRank) {
          return a.aliasRank - b.aliasRank;
        }
        if (a.matchedTextLength !== b.matchedTextLength) {
          return a.matchedTextLength - b.matchedTextLength;
        }
      }
      // Stable secondary sort: alphabetical by display name
      return a.character.name.localeCompare(b.character.name);
    })
    .slice(0, limit)
    .map(({ character, score, matchedAlias }) => ({ character, score, matchedAlias }));
}
