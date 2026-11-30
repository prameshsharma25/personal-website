import { pdbIdentifier } from './paper-structures';
import type { PaperMention } from './paper-reader-types';

export function textMentions(
  text: string,
  existing: PaperMention[] = [],
  verified: string[] = []
): PaperMention[] {
  const found = [...existing];
  function add(raw: string, start: number, evidence: PaperMention['evidence']) {
    const id = pdbIdentifier(raw);
    if (
      id &&
      /[a-z]/i.test(raw) &&
      !found.some((m) => start < m.end && start + raw.length > m.start)
    )
      found.push({ id, start, end: start + raw.length, evidence });
  }
  for (const match of text.matchAll(
    /\b10\.2210\/pdb([a-z0-9]{4}|_[a-z0-9]{8})\/pdb\b/gi
  )) {
    const raw = match[1].startsWith('_') ? `pdb${match[1]}` : match[1];
    const id = pdbIdentifier(raw);
    if (
      id &&
      !found.some(
        (m) => match.index! < m.end && match.index! + match[0].length > m.start
      )
    )
      found.push({
        id,
        start: match.index!,
        end: match.index! + match[0].length,
        evidence: 'archive_link',
      });
  }
  const identifier = '(?:[1-9][a-z0-9]{3}|pdb_[a-z0-9]{8})\\b';
  // A caption can introduce PDB once, then list explicitly labeled states,
  // for example "PDB ID: 8URV; Mature: 3WO2". Do not scan arbitrary prose.
  const separator =
    '(?:\\s*[,;/]\\s*|\\s+and\\s+|;\\s*(?:mature|native|mutant|wild[ -]type|pro[ -]form|apo|holo)\\s*:\\s*)';
  for (const match of text.matchAll(
    new RegExp(
      `\\bPDB\\s*(?:structures?\\s*)?(?:(?:ID|code|accession|entry|entries)s?\\s*)?[:#=]?\\s*(${identifier}(?:${separator}${identifier})*)`,
      'gi'
    )
  )) {
    const start = match.index! + match[0].lastIndexOf(match[1]);
    for (const id of match[1].matchAll(
      /\b(?:[1-9][a-z0-9]{3}|pdb_[a-z0-9]{8})\b/gi
    ))
      add(id[0], start + id.index!, 'pdb_label');
  }
  const known = new Set(verified.map((id) => id.toUpperCase()));
  for (const match of text.matchAll(
    /\b(?:[1-9][a-z0-9]{3}|pdb_[a-z0-9]{8})\b/gi
  )) {
    const id = pdbIdentifier(match[0]);
    if (id && known.has(id.toUpperCase()))
      add(match[0], match.index!, 'verified_id');
  }
  return found.sort((a, b) => a.start - b.start);
}
