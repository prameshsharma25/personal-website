import fs from 'fs';
import path from 'path';
import matter from 'gray-matter';
import type { ContentLink } from './content-links';

const postsDirectory = path.join(process.cwd(), 'posts');

export interface PostMetadata {
  title: string;
  description: string;
  seoTitle?: string;
  category: string;
  date?: string;
  substackUrl?: string;
  cover?: string | null;
  slug: string;
  content?: string;
  draft: boolean;
  relatedLinks: ContentLink[];
}

export interface Post extends PostMetadata {
  content: string;
}

export function getPostBySlug(slug: string): Post {
  const filePath = path.join(postsDirectory, `${slug}.mdx`);
  
  if (!fs.existsSync(filePath)) {
    throw new Error(`Post not found: ${slug}`);
  }

  const fileContent = fs.readFileSync(filePath, 'utf8');
  const { data, content } = matter(fileContent);

  return {
    slug,
    title: data.title || 'Untitled',
    description: data.description || '',
    seoTitle: data.seoTitle || data.title || 'Untitled',
    category: data.category || 'Personal essays',
    date: data.date || null,
    substackUrl: data.substackUrl || null,
    cover: typeof data.cover === 'string' ? data.cover : null,
    draft: data.draft === true,
    relatedLinks: data.relatedLinks || [],
    content,
  };
}

export function getAllPosts(): PostMetadata[] {
  if (!fs.existsSync(postsDirectory)) {
    return [];
  }

  const files = fs.readdirSync(postsDirectory);
  const posts = files
    .filter((file) => file.endsWith('.mdx'))
    .map((file) => getPostBySlug(file.replace(/\.mdx$/, '')))
    .filter((post) => !post.draft || process.env.NODE_ENV === 'development')
    .sort((a, b) => {
      const dateA = new Date(a.date || '').getTime();
      const dateB = new Date(b.date || '').getTime();
      return dateB - dateA;
    });

  return posts;
}
