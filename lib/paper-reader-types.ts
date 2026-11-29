export type PaperMention = {
  id: string;
  start: number;
  end: number;
  evidence: 'archive_link' | 'pdb_label' | 'verified_id';
};
export type PaperBlock = {
  id: string;
  kind: 'heading' | 'paragraph' | 'caption' | 'table';
  text: string;
  section: string;
  sourceUrl: string;
  mentions: PaperMention[];
};
export type PaperReading = {
  status: 'full_text' | 'abstract' | 'unavailable';
  sourceUrl: string;
  license: { text: string; url: string | null } | null;
  blocks: PaperBlock[];
  truncated: boolean;
  notes: string[];
  withheldIds?: string[];
};
