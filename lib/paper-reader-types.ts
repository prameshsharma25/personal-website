export type PaperFigure = {
  label: string;
  images: {
    file: string;
    alt: string;
    url: string | null;
    width?: number;
    height?: number;
  }[];
  truncated?: boolean;
};
export type PaperMention = {
  id: string;
  start: number;
  end: number;
  evidence: 'archive_link' | 'pdb_label' | 'verified_id' | 'pdf_reference';
};
export type PaperBlock = {
  id: string;
  kind: 'heading' | 'paragraph' | 'caption' | 'table';
  text: string;
  section: string;
  sourceUrl: string;
  mentions: PaperMention[];
  figure?: PaperFigure;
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
