import Link from 'next/link';
import Image from 'next/image';
import { useState, useSyncExternalStore, type KeyboardEvent } from 'react';
import type { GetStaticProps } from 'next';
import { useRouter } from 'next/router';
import Seo from '../components/Seo';
import PageIntro from '../components/PageIntro';
import PageIllustration from '../components/PageIllustration';
import ChoiceGroup from '../components/ChoiceGroup';
import GoalsNote from '../components/GoalsNote';
import YouTubeSection from '../components/YouTubeSection';
import VeilrunBanner from '../components/VeilrunBanner';
import useCollectionFilters from '../components/useCollectionFilters';
import ActionLink, { recordAction } from '../components/ActionLink';
import { SUBSTACK_URL } from '../lib/site';
import { youtubeService } from '../lib/youtube-server';
import { YOUTUBE_CHANNEL_URL, type YouTubeFeed } from '../lib/youtube';
import { getAllPosts, type PostMetadata } from '../lib/posts';
import { labelCase } from '../lib/labels';
import ui from '../styles/Interface.module.css';
import styles from '../styles/Posts.module.css';

interface Props {
  posts: (Omit<PostMetadata, 'content'> & { cover: string | null })[];
  youtube: YouTubeFeed;
}
const FEATURED_POST = 'nasa-internship-guide';
// Match server HTML during hydration, but choose the tab immediately on return
// navigation so the router restores scroll against the visible list.
const subscribeToClient = () => () => {};
const clientSnapshot = () => true;
const serverSnapshot = () => false;

function StoryImage({ src, sizes }: { src: string; sizes: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <div className={styles.storyImage}>
      <Image
        src={src}
        alt=""
        width={960}
        height={600}
        sizes={sizes}
        onError={() => setFailed(true)}
      />
    </div>
  );
}

export default function Posts({ posts, youtube }: Props) {
  const router = useRouter();
  const clientReady = useSyncExternalStore(subscribeToClient, clientSnapshot, serverSnapshot);
  const [filters, updateFilters, filterQuery] = useCollectionFilters({ category: 'All posts', q: '', format: 'videos' });
  const format = clientReady && (filters.format === 'essays' ||
    (!router.query.format && router.asPath.split('#')[1] === 'essays')) ? 'essays' : 'videos';
  function selectFormat(next: 'essays' | 'videos') {
    void router.push(
      { pathname: '/posts', query: { ...filterQuery, format: next }, hash: '' },
      undefined,
      { shallow: true, scroll: false }
    );
  }
  function navigateFormats(event: KeyboardEvent<HTMLButtonElement>) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const next =
      event.key === 'Home'
        ? 'videos'
        : event.key === 'End'
          ? 'essays'
          : event.currentTarget.id === 'format-essays'
            ? 'videos'
            : 'essays';
    selectFormat(next);
    document.getElementById(`format-${next}`)?.focus();
  }
  const categories = [
    'All posts',
    ...new Set(posts.map((post) => post.category)),
  ];
  const category = categories.includes(filters.category) ? filters.category : 'All posts';
  const query = filters.q;
  const setCategory = (value: string) => updateFilters({ category: value, format });
  const setQuery = (value: string) => updateFilters({ q: value, format });
  const visible = posts.filter(
    (post) =>
      (category === 'All posts' || post.category === category) &&
      `${post.title} ${post.description}`
        .toLowerCase()
        .includes(query.trim().toLowerCase())
  );
  return (
    <>
      <Seo
        title="Research Careers, Personal Essays & YouTube Videos"
        description="Read Pramesh Sharma’s essays and watch his YouTube videos about research, computational biology, education, and life, with public video analytics."
        path="/posts"
        schema={{
          '@type': 'CollectionPage',
          name: 'Pramesh Sharma: Essays And YouTube Videos',
          hasPart: youtube.videos.map((video) => ({
            '@type': 'VideoObject',
            name: video.title,
            description: 'A video by Pramesh Sharma, computational biologist.',
            uploadDate: video.publishedAt,
            thumbnailUrl: `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`,
            embedUrl: `https://www.youtube-nocookie.com/embed/${video.id}`,
            url: `https://www.youtube.com/watch?v=${video.id}`,
          })),
        }}
      />
      <main className={`${styles.collectionPage} ${styles.withGoals}`}>
        <noscript>
          <style>{`
            .${styles.formatTabs} { display: none; }
            .${styles.collectionPage} [role='tabpanel'][hidden] { display: block; }
          `}</style>
        </noscript>
        <PageIntro
          className={styles.editorialIntro}
          eyebrow="Essays & Videos"
          title="Notes From"
          accent="The Path."
          description={
            <>
              Research, education, books, and the experiences that connect them.
              These are the things I’ve learned along the way.
            </>
          }
          aside={
            <>
              <svg
                className={styles.substackMark}
                viewBox="0 0 32 24"
                width="42"
                height="32"
                aria-hidden="true"
              >
                <rect
                  x="0"
                  y="1"
                  width="32"
                  height="22"
                  rx="6"
                  fill="currentColor"
                />
                <path d="M13 7v10l9-5z" fill="var(--bg)" />
              </svg>
              <h2>Check Out My YouTube</h2>
              <p>
                Videos about computational biology, research, and life around
                the lab. Watch and subscribe to follow along.
              </p>
              <ActionLink
                href={YOUTUBE_CHANNEL_URL}
                event="youtube_channel_visit"
                source="posts_intro"
                className={ui.textLink}
                target="_blank"
                rel="noopener noreferrer"
              >
                Visit My YouTube Channel <span aria-hidden="true">↗</span>
              </ActionLink>
            </>
          }
          asideAfter={
            <aside
              className={`${ui.aside} ${styles.substackCard}`}
              aria-label="Substack Newsletter"
            >
              <svg
                className={styles.substackMark}
                viewBox="0 0 24 28"
                width="36"
                height="42"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M0 0h24v3H0zm0 6h24v3H0zm0 6h24v16l-12-7-12 7z" />
              </svg>
              <h2>Follow Along On Substack</h2>
              <p>
                Essays on research, books, and finding my way. Subscribe to get
                new essays in your inbox.
              </p>
              <ActionLink
                href={SUBSTACK_URL}
                event="substack_visit"
                source="posts_intro"
                className={ui.textLink}
              >
                Read & Subscribe <span aria-hidden="true">↗</span>
              </ActionLink>
            </aside>
          }
        >
          <PageIllustration topic="posts" className={styles.editorialDrawing} />
        </PageIntro>
        <GoalsNote className={styles.goalsDock} />
        <div
          className={styles.formatTabs}
          role="tablist"
          aria-label="Explore Posts"
        >
          {(['videos', 'essays'] as const).map((item) => (
            <button
              key={item}
              type="button"
              role="tab"
              id={`format-${item}`}
              aria-selected={format === item}
              aria-controls={item === 'essays' ? 'essays' : 'videos-panel'}
              tabIndex={format === item ? 0 : -1}
              onClick={() => selectFormat(item)}
              onKeyDown={navigateFormats}
            >
              {item === 'essays' ? 'Essays' : 'Videos'}
            </button>
          ))}
        </div>
        <div
          id="videos-panel"
          role="tabpanel"
          aria-labelledby="format-videos"
          hidden={format !== 'videos'}
          tabIndex={0}
        >
          <YouTubeSection initialFeed={youtube} active={format === 'videos'} />
          <VeilrunBanner />
        </div>
        <section
          id="essays"
          role="tabpanel"
          aria-labelledby="format-essays"
          hidden={format !== 'essays'}
          tabIndex={0}
          className={styles.newspaper}
        >
          <header className={styles.masthead}>
            <h2>Substack Essays</h2>
            <ActionLink
              href={SUBSTACK_URL}
              event="substack_visit"
              source="posts_heading"
              className={styles.substackBrowse}
            >
              Visit My Substack ↗
            </ActionLink>
          </header>
          <div className={`${ui.toolbar} ${styles.newsToolbar}`}>
            <ChoiceGroup
              label="Filter Posts By Topic"
              value={category}
              onChange={setCategory}
              options={categories.map((value) => ({
                value,
                label: labelCase(value),
                count:
                  value === 'All posts'
                    ? posts.length
                    : posts.filter((post) => post.category === value).length,
              }))}
            />
            <label className={ui.search}>
              Search Essays
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search By Title Or Topic"
              />
            </label>
          </div>
          <p className={styles.newsResults} role="status">
            {visible.length} {visible.length === 1 ? 'Essay' : 'Essays'}
            {category !== 'All posts' && ` · ${labelCase(category)}`}
          </p>
          {visible.length ? (
            <div
              className={styles.newsGrid}
              data-layout={
                visible.length === 1
                  ? 'single'
                  : visible.length === 2
                    ? 'pair'
                    : 'front-page'
              }
            >
              {visible.map((post, index) => (
                <article
                  key={post.slug}
                  className={styles.story}
                  data-position={
                    index === 0 ? 'lead' : index < 3 ? 'support' : 'archive'
                  }
                >
                  <Link
                    href={`/posts/${post.slug}`}
                    className={styles.storyLink}
                    onClick={() => recordAction('essay_open', post.slug)}
                  >
                    {post.cover && (
                      <StoryImage
                        key={post.cover}
                        src={post.cover}
                        sizes={
                          visible.length <= 2
                            ? '(max-width: 600px) 90vw, 50vw'
                            : index === 0
                              ? '(max-width: 900px) 90vw, 740px'
                              : index < 3
                                ? '(max-width: 600px) 90vw, (max-width: 900px) 45vw, 180px'
                                : '(max-width: 600px) 90vw, (max-width: 900px) 45vw, 400px'
                        }
                      />
                    )}
                    <div className={styles.storyCopy}>
                      <div className={styles.storyKicker}>
                        <span>{labelCase(post.category)}</span>
                        {post.slug === FEATURED_POST && <span>Featured</span>}
                      </div>
                      <h3>{post.title}</h3>
                      <p>{post.description}</p>
                      <div className={styles.storyFooter}>
                        {post.date && (
                          <time dateTime={post.date}>
                            {new Date(post.date).toLocaleDateString('en-US', {
                              year: 'numeric',
                              month: 'short',
                              day: 'numeric',
                              timeZone: 'UTC',
                            })}
                          </time>
                        )}
                        <span className={styles.readStory}>
                          Read Essay <span aria-hidden="true">→</span>
                        </span>
                      </div>
                    </div>
                  </Link>
                </article>
              ))}
            </div>
          ) : (
            <div className={styles.newsEmpty}>
              <h2>No Matching Essays</h2>
              <p>Try another word or explore all the topics.</p>
              <button
                className={styles.resetFilters}
                type="button"
                onClick={() => {
                  updateFilters({ category: 'All posts', q: '', format });
                }}
              >
                Reset Filters
              </button>
            </div>
          )}
        </section>
      </main>
    </>
  );
}
export const getStaticProps: GetStaticProps<Props> = async () => ({
  props: {
    youtube: await youtubeService.feed(),
    posts: getAllPosts().map(({ content, ...post }) => {
      const image = content?.match(/^!\[[^\]]*\]\((https?:\/\/[^\s)]+)\)/m);
      return { ...post, cover: post.cover ?? image?.[1] ?? null };
    }),
  },
  revalidate: 60,
});
