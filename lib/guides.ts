import fs from 'fs';
import path from 'path';
import matter from 'gray-matter';
import type { ContentLink } from './content-links';

const guidesDirectory = path.join(process.cwd(), 'guides');

export interface GuideMetadata {
  title: string;
  description: string;
  seoTitle?: string;
  date?: string;
  slug: string;
  path: string;
  relatedLinks: ContentLink[];
}

export interface Guide extends GuideMetadata {
  content: string;
}

export function getGuideBySlug(slug: string): Guide {
  const filePath = path.join(guidesDirectory, `${slug}.mdx`);
  
  if (!fs.existsSync(filePath)) {
    throw new Error(`Guide not found: ${slug}`);
  }

  const fileContent = fs.readFileSync(filePath, 'utf8');
  const { data, content } = matter(fileContent);

  return {
    slug,
    path: `/mentorship/${slug}`,
    title: data.title || 'Untitled',
    description: data.description || '',
    seoTitle: data.seoTitle || data.title || 'Untitled',
    date: data.date,
    relatedLinks: data.relatedLinks || [],
    content,
  };
}

export function getAllGuides(): GuideMetadata[] {
  if (!fs.existsSync(guidesDirectory)) {
    return [];
  }

  const files = fs.readdirSync(guidesDirectory);
  const guides = files
    .filter((file) => file.endsWith('.mdx'))
    .map((file) => {
      const guide = getGuideBySlug(file.replace(/\.mdx$/, ''));
      return {
        slug: guide.slug,
        path: guide.path,
        title: guide.title,
        description: guide.description,
        seoTitle: guide.seoTitle,
        date: guide.date,
        relatedLinks: guide.relatedLinks,
      };
    });

  return guides.sort((a, b) => {
    if (a.date && b.date) {
      return new Date(b.date).getTime() - new Date(a.date).getTime();
    }
    return 0;
  });
}
