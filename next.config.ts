import type { NextConfig } from 'next';
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants';

const nextConfig: NextConfig = {
  experimental: { scrollRestoration: true },
  async redirects() {
    return [
      { source: '/games/veilrun', destination: '/veilrun', permanent: true },
      { source: '/games', destination: '/veilrun', permanent: false },
      { source: '/games/neon-district', destination: '/veilrun', permanent: true },
      { source: '/cell-atlas/index.html', destination: '/tools/cell-atlas', permanent: true },
      { source: '/cell-atlas', destination: '/tools/cell-atlas', permanent: true },
      ...['amino-acids', 'protein-folding', 'fold-switching'].map(slug => ({
        source: `/biology/${slug}`,
        destination: `/resources/biology/${slug}`,
        permanent: true,
      })),
      {
        source: '/posts/nsa-internship-guide',
        destination: '/posts/nasa-internship-guide',
        permanent: true,
      },
      {
        source: '/posts/how-i-found-an-nih-postbac-lab',
        destination: '/mentorship/how-i-found-an-nih-postbac-lab',
        permanent: true,
      },
      ...['how-i-found-an-nih-postbac-lab', 'cold-emailing', 'phd-toolkit', 'early-career-programs', 'college-essay'].map(slug => ({
        source: `/resources/${slug}`,
        destination: `/mentorship/${slug}`,
        permanent: true,
      })),
    ];
  },
  async headers() {
    return [
      { source: '/:path*', headers: [{key:'X-Content-Type-Options',value:'nosniff'},{key:'Referrer-Policy',value:'strict-origin-when-cross-origin'}] },
      { source: '/resources/phd-essay-bundle/thanks', headers: [{key:'X-Robots-Tag',value:'noindex, nofollow'},{key:'Referrer-Policy',value:'no-referrer'},{key:'Cache-Control',value:'private, no-store'}] },
      { source: '/downloads/:path*', headers: [{key:'X-Robots-Tag',value:'noindex'}] },
    ];
  },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'i.ytimg.com', pathname: '/vi/**' },
      { protocol: 'https', hostname: 'substackcdn.com', pathname: '/image/fetch/**' },
      { protocol: 'https', hostname: 'substack-post-media.s3.amazonaws.com', pathname: '/public/images/**' },
      { protocol: 'https', hostname: 'images.unsplash.com', pathname: '/photo-**' },
      {
        protocol: 'https',
        hostname: 'covers.openlibrary.org',
      },
      {
        protocol: 'https',
        hostname: 'images.isbndb.com',
      },
    ],
  },
};

// Keep a production build from overwriting a running preview's webpack modules.
export default (phase: string): NextConfig => ({
  ...nextConfig,
  distDir: phase === PHASE_DEVELOPMENT_SERVER ? (process.env.NEXT_DEV_DIR || '.next-dev') : '.next',
});
