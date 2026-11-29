import type { NextApiRequest, NextApiResponse } from 'next';
import {
  createPaperService,
  PaperRequestError,
} from '../../lib/paper-structures-server';
const service = createPaperService();
export const config = { maxDuration: 60 };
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
      .json({ error: 'Use GET to look up a paper or structure.' });
  }
  if (
    typeof req.query.kind !== 'string' ||
    !['paper', 'structure'].includes(req.query.kind) ||
    typeof req.query.id !== 'string'
  )
    return res
      .status(400)
      .json({ error: 'Choose a paper or structure identifier.' });
  try {
    const data =
      req.query.kind === 'paper'
        ? await service.paper(req.query.id)
        : await service.structure(req.query.id);
    if (
      !('warnings' in data) ||
      (!data.warnings.length &&
        !data.unresolved.length &&
        data.checks.mentions !== 'unavailable' &&
        data.checks.primary === 'complete')
    )
      res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=3600');
    return res.status(200).json(data);
  } catch (error) {
    return res
      .status(error instanceof PaperRequestError ? error.status : 502)
      .json({
        error:
          error instanceof PaperRequestError
            ? error.message
            : 'The public data could not be retrieved. Please try again.',
      });
  }
}
