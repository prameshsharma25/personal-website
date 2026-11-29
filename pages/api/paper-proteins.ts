import type { NextApiRequest, NextApiResponse } from 'next';
import { createProteinStructureSearch } from '../../lib/paper-protein-search-server';
import { PaperRequestError } from '../../lib/paper-structures-server';
const search = createProteinStructureSearch();
export const config = { maxDuration: 40 };
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Robots-Tag', 'noindex');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res
      .status(405)
      .json({ error: 'Use GET to search for protein structures.' });
  }
  if (
    typeof req.query.q !== 'string' ||
    (req.query.organism !== undefined &&
      typeof req.query.organism !== 'string') ||
    (req.query.start !== undefined &&
      (typeof req.query.start !== 'string' || !/^\d+$/.test(req.query.start)))
  )
    return res
      .status(400)
      .json({ error: 'Enter a protein name or UniProt accession.' });
  try {
    const result = await search(
      req.query.q,
      req.query.organism || '',
      req.query.start || 0
    );
    if (!result.partial)
      res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=900');
    return res.status(200).json(result);
  } catch (e) {
    return res
      .status(e instanceof PaperRequestError ? e.status : 502)
      .json({
        error:
          e instanceof PaperRequestError
            ? e.message
            : 'RCSB structure search is temporarily unavailable. Please try again.',
      });
  }
}
