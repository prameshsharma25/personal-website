import type { GetStaticPaths, GetStaticProps } from 'next';
import GuideArticle, { type GuideArticleProps } from '../../components/GuideArticle';
import { getAllGuides, getGuideBySlug } from '../../lib/guides';
import { prepareArticle } from '../../lib/article';
import { gumroadProductUrl } from '../../lib/gumroad';

export default GuideArticle;

export const getStaticProps: GetStaticProps<GuideArticleProps> = async ({ params }) => {
  const { content, ...guide } = getGuideBySlug(params?.slug as string);
  if (!guide.path.startsWith('/mentorship/')) return { notFound: true };
  return { props: { guide, annotationsUrl: guide.slug === 'college-essay' ? gumroadProductUrl('uc-annotations') : null, ...await prepareArticle(content) }, revalidate: 3600 };
};

export const getStaticPaths: GetStaticPaths = async () => ({
  paths: getAllGuides().filter(guide => guide.path.startsWith('/mentorship/')).map(guide => ({ params: { slug: guide.slug } })),
  fallback: false,
});
