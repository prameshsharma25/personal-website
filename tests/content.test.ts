import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { getAllPosts } from '../lib/posts';
import { getAllGuides } from '../lib/guides';
import { prepareArticle } from '../lib/article';
import { pageRelatedLinks } from '../lib/content-links';
import { STARTING_GUIDES } from '../lib/site';
test('Substack essays and standalone guides have separate canonical collections', () => {
  const posts = getAllPosts();
  const guides = getAllGuides();
  assert.ok(posts.every(post => post.substackUrl), 'Posts should contain Substack essays');
  assert.ok(!posts.some(post => post.slug === 'how-i-found-an-nih-postbac-lab'));
  assert.ok(posts.some(post => post.slug === 'nasa-internship-guide'));
  assert.ok(guides.some(guide => guide.path === '/mentorship/how-i-found-an-nih-postbac-lab'));
  assert.ok(!guides.some(guide => guide.slug === 'nasa-internship-guide'));
  const guidePaths = new Set(guides.map(guide => guide.path));
  for (const guide of guides) assert.equal(guide.path, `/mentorship/${guide.slug}`);
  for (const card of STARTING_GUIDES) assert.ok(guidePaths.has(card.href), `Guide card points to an essay: ${card.href}`);
});
test('every published essay and guide has distinct metadata and an existing share image',()=>{
  const titles=new Set();
  for (const [kind,items] of [['posts',getAllPosts()],['guides',getAllGuides()]] as const) for (const item of items) {assert.ok(item.seoTitle);assert.ok(item.description.length>60);assert.ok(item.description.length<200);assert.ok(!titles.has(item.seoTitle));titles.add(item.seoTitle);assert.ok(fs.existsSync(`public/images/social/${kind}-${item.slug}.png`));}
});
test('article headings get stable unique anchors; fenced code is not included',async()=>{
  const result=await prepareArticle('# One\n\n## One\n\n### Detail\n\n```text\n## Not a heading\n```\n\n## Final');
  assert.deepEqual(result.headings,[{id:'one',label:'One'},{id:'one-1',label:'One'},{id:'final',label:'Final'}]);assert.equal(result.readingMinutes,1);
});
test('related reading resolves to published pages and gives every essay and guide an incoming recommendation', () => {
  const articles = [
    ...getAllPosts().map(post => ({ path: `/posts/${post.slug}`, links: post.relatedLinks })),
    ...getAllGuides().map(guide => ({ path: guide.path, links: guide.relatedLinks })),
  ];
  function pagePaths(dir: string): string[] {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
      if (entry.name === 'api' || entry.name.startsWith('_')) return [];
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) return pagePaths(file);
      if (!/\.tsx?$/.test(file) || file.includes('[')) return [];
      return ['/' + path.relative('pages', file).replace(/\.tsx?$/, '').replace(/(^|\/)index$/, '')];
    });
  }
  const published = new Set([...pagePaths('pages'), ...articles.map(article => article.path)]);
  const recommendations = [...articles, ...Object.entries(pageRelatedLinks).map(([page, links]) => ({ path: page, links }))];
  const incoming = new Set<string>();
  for (const page of recommendations) {
    const seen = new Set<string>();
    for (const link of page.links) {
      const target = link.href.split('#')[0];
      assert.ok(link.label.trim(), `Empty link label on ${page.path}`);
      assert.ok(published.has(target), `${page.path} links to unpublished page ${link.href}`);
      assert.notEqual(target, page.path, `Self recommendation on ${page.path}`);
      assert.ok(!seen.has(target), `Duplicate recommendation on ${page.path}: ${target}`);
      seen.add(target);
      incoming.add(target);
    }
  }
  for (const article of articles) assert.ok(incoming.has(article.path), `Add a relevant recommendation to ${article.path} from another page`);
});
test('public tree contains no paid documents or full private essay text',()=>{
  function walk(dir:string):string[]{return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)]);}
  const files=walk('public');assert.ok(!files.some(p=>/statement.of.purpose|personal.statement|PhD_Application_Essays|Pramesh_Sharma_PhD_Essays/.test(p)));
  const needle='I received a travel grant to attend St. Jude';
  for (const file of files) assert.ok(!fs.readFileSync(file).includes(Buffer.from(needle)),file);
  assert.ok(fs.readFileSync('.gitignore','utf8').includes('/private-products/'));
});
