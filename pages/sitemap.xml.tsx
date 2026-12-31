import type { GetServerSideProps } from 'next';
import { getAllPosts } from '../lib/posts';
import { getAllGuides } from '../lib/guides';
import { SITE_URL } from '../components/Seo';
import dataset from '../data/research-opportunities.json';

export default function Sitemap() {
  return null;
}

export const getServerSideProps: GetServerSideProps = async ({ res }) => {
  const paths = [
    '/',
    '/experience',
    '/posts',
    '/mentorship',
    '/books',
    '/contact',
    '/privacy',
    '/road-to-10000',
    '/tools',
    '/games/neon-district',
    '/tools/cell-atlas',
    '/tools/protein-sequence-alignment',
    '/tools/amyloid-inspector',
    '/tools/protein-annotations',
    '/tools/paper-structures',
    '/resources',
    '/resources/lab-search-tracker',
    '/resources/phd-essay-bundle',
    '/resources/biology/amino-acids',
    '/resources/biology/protein-folding',
    '/resources/biology/fold-switching',
    '/resources/biology/protein-structure',
    ...(dataset.opportunities.length ? ['/research-opportunities'] : []),
    ...getAllPosts().map((post) => `/posts/${encodeURIComponent(post.slug)}`),
    ...getAllGuides().map((guide) => guide.path),
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${paths.map((path) => `<url><loc>${SITE_URL}${path}</loc></url>`).join('')}</urlset>`;
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader(
    'Cache-Control',
    'public, s-maxage=3600, stale-while-revalidate=86400'
  );
  res.write(xml);
  res.end();
  return { props: {} };
};
