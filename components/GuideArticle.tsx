import Link from 'next/link';
import { MDXRemote, type MDXRemoteSerializeResult } from 'next-mdx-remote';
import Seo from './Seo';
import WebsitePostViews from './WebsitePostViews';
import ReadingProgress from './ReadingProgress';
import ArticleContents from './ArticleContents';
import LabTrackerInvitation from './LabTrackerInvitation';
import AdSlot from './AdSlot';
import ActionLink from './ActionLink';
import CopyTemplate from './CopyTemplate';
import EssayAnnotationsOffer from './EssayAnnotationsOffer';
import RelatedContent from './RelatedContent';
import SubstackInvitation from './SubstackInvitation';
import type { Heading } from '../lib/article';
import type { GuideMetadata } from '../lib/guides';
import styles from '../styles/Guide.module.css';
import resource from '../styles/Resources.module.css';
export interface GuideArticleProps { guide: GuideMetadata; source: MDXRemoteSerializeResult; headings: Heading[]; readingMinutes: number; annotationsUrl: string | null }
export default function GuideArticle({guide,source,headings,readingMinutes,annotationsUrl}: GuideArticleProps) {
  const parentPath = '/mentorship';
  const parentLabel = 'Mentorship';
  const labGuide = guide.slug === 'how-i-found-an-nih-postbac-lab';
  const components = {
    h2: (props: Record<string, unknown>) => <h2 className={styles.h2} {...props} />,
    h3: (props: Record<string, unknown>) => <h3 className={styles.h3} {...props} />,
    p: (props: Record<string, unknown>) => <p className={styles.p} {...props} />,
    ul: (props: Record<string, unknown>) => <ul className={styles.ul} {...props} />,
    ol: (props: Record<string, unknown>) => <ol className={styles.ol} {...props} />,
    li: (props: Record<string, unknown>) => <li className={styles.li} {...props} />,
    blockquote: (props: Record<string, unknown>) => <blockquote className={styles.blockquote} {...props} />,
    code: (props: Record<string, unknown>) => <code className={styles.code} {...props} />,
    pre: (props: Record<string, unknown>) => <pre className={styles.pre} {...props} />,
    a: (props: Record<string, unknown>) => <a className={styles.a} {...props} />,
    ActionLink,
    CopyTemplate,
  };
  return <><Seo title={guide.seoTitle || guide.title} description={guide.description} path={guide.path} date={guide.date} article image={`/images/social/guides-${guide.slug}.png`} breadcrumbs={[{name:'Home',path:'/'},{name:parentLabel,path:parentPath},{name:guide.title,path:guide.path}]} />
    <main className={styles.container}><nav className={resource.breadcrumb} aria-label="Breadcrumb"><Link href="/">Home</Link><span>/</span><Link href={`${parentPath}#guides`}>{parentLabel}</Link><span>/ Guide</span></nav>
      <article className={styles.article}><header className={styles.header}><p className={resource.eyebrow}>RESEARCH & APPLICATION GUIDES</p><h1 className={styles.title}>{guide.title}</h1><p className={styles.description}>{guide.description}</p><p className={resource.meta}>By <Link href="/experience">Pramesh Sharma</Link> · {readingMinutes} min read{guide.date && <> · <time dateTime={guide.date}>{new Date(guide.date).toLocaleDateString('en-US',{year:'numeric',month:'long',day:'numeric',timeZone:'UTC'})}</time></>}</p></header>
      {(guide.slug === 'cold-emailing' || labGuide) && <LabTrackerInvitation source={`guide_${guide.slug}`} />}<ReadingProgress /><ArticleContents headings={headings}/><div className={styles.content}><MDXRemote {...source} components={components}/></div>{labGuide && <WebsitePostViews slug={guide.slug} />}</article>
      {guide.slug === 'college-essay' && <EssayAnnotationsOffer purchaseUrl={annotationsUrl} />}
      {guide.slug === 'phd-toolkit' && <aside className={resource.callout}><p className={resource.eyebrow}>FROM MY APPLICATION WRITING / $5</p><h2>Read my statement of purpose and personal statement.</h2><p>Two complete essays in PDF, with a reading note on research, motivation, and the choices behind an application.</p><Link href="/resources/phd-essay-bundle" className={resource.textLink}>Explore The Essay Bundle →</Link></aside>}
      <RelatedContent links={guide.relatedLinks} source={guide.path} />
      <p><Link href={`${parentPath}#guides`} className={resource.textLink}>Browse All {parentLabel} →</Link></p>
      <SubstackInvitation source={guide.path} />
      <AdSlot />
    </main></>;
}
