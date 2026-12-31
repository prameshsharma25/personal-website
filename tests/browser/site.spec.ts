import { test, expect } from '@playwright/test';
test('NASA internship URL redirects correctly and supplies matching discovery metadata',async({page,request})=>{
  const path='/posts/nasa-internship-guide';
  const url=`https://prameshsharma.com${path}`;
  const redirect=await request.get('/posts/nsa-internship-guide?ref=shared',{maxRedirects:0});
  expect(redirect.status()).toBe(308);
  expect(redirect.headers().location).toBe(`${path}?ref=shared`);
  expect((await page.goto(path))?.status()).toBe(200);
  await expect(page.getByRole('heading',{level:1})).toContainText('NASA');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href',url);
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content',url);
  const image=await page.locator('meta[property="og:image"]').getAttribute('content');
  expect(image).toBe('https://prameshsharma.com/images/social/posts-nasa-internship-guide.png');
  expect((await request.get(new URL(image!).pathname)).status()).toBe(200);
  for(const discovery of ['/sitemap.xml','/feed.xml']){
    const xml=await (await request.get(discovery)).text();
    expect(xml).toContain(url);
    expect(xml).not.toContain('/posts/nsa-internship-guide');
  }
  await page.goto('/posts#essays');
  await expect(page.locator(`a[href="${path}"]`).first()).toBeVisible();
  await expect(page.locator('a[href="/posts/nsa-internship-guide"]')).toHaveCount(0);
  expect((await request.get('/posts/interrogated-by-nsa')).status()).toBe(200);
});
test('homepage lab guide leads to a working free download without signup',async({page})=>{
  await page.goto('/');await expect(page.getByRole('heading',{level:1})).toContainText('Hi, I’m Pramesh.');
  await page.getByRole('link',{name:'How I Found My NIH Lab',exact:true}).click();
  await page.getByRole('link',{name:'Get The Lab-Search Tracker',exact:true}).click();
  await expect(page).toHaveURL(/resources\/lab-search-tracker/);
  const downloadPromise=page.waitForEvent('download');await page.getByRole('link',{name:'Download The Excel Tracker'}).click();
  const download=await downloadPromise;expect(download.suggestedFilename()).toBe('lab-search-tracker.xlsx');expect(await download.failure()).toBeNull();
  await expect(page.getByRole('region',{name:'Newsletter signup'})).toHaveCount(0);
  await expect(page.locator('iframe[src*="substack.com"]')).toHaveCount(0);
  await expect(page.locator('a[href*="substack.com/subscribe"]')).toHaveCount(0);
});
test('NIH and cold-email articles have tracker invitations and usable contents links',async({page})=>{
  for(const url of ['/mentorship/how-i-found-an-nih-postbac-lab','/mentorship/cold-emailing']){
    await page.goto(url);await expect(page.getByRole('link',{name:'Get The Lab-Search Tracker'})).toBeVisible();
    await page.getByText('On This Page',{exact:true}).click();const first=page.getByRole('navigation',{name:'Article Contents'}).getByRole('link').first();const href=await first.getAttribute('href');await first.click();expect(await page.locator(href!).count()).toBe(1);
    await expect(page.locator('h1')).toHaveCount(1);await expect(page.locator('head script[src*="adsbygoogle"]')).toHaveCount(1);
  }
});
test('product page offers Gumroad checkout and does not expose paid files',async({page,request})=>{
  await page.goto('/resources/phd-essay-bundle');await expect(page.getByRole('link',{name:'Buy The Essay Bundle For $5'})).toHaveAttribute('href','https://pramesh6.gumroad.com/l/phd-application-essays');await expect(page.getByText('Checkout is not open yet.',{exact:false})).toHaveCount(0);await expect(page.getByRole('button',{name:/Buy The Essay Bundle/})).toHaveCount(0);
  await expect(page.getByText('My PhD Application Essays',{exact:true})).toBeVisible();await expect(page.locator('a[href*="Pramesh_Sharma_PhD_Essays"]')).toHaveCount(0);
  const unavailable=await request.post('/api/checkout',{headers:{Origin:'http://127.0.0.1:3817'}});expect(unavailable.status()).toBe(503);
  const direct=await request.get('/private-products/Pramesh_Sharma_PhD_Essays.zip');expect(direct.status()).toBe(404);
  const download=await request.post('/api/essay-download',{data:{sessionId:'not-paid'}});expect(download.status()).toBe(503);expect(download.headers()['cache-control']).toContain('no-store');
});
test('purchase reference stays out of server URLs and analytics',async({page})=>{
  const analytics:string[]=[];page.on('request',r=>{if(r.url().includes('/_vercel/insights'))analytics.push(r.url());});
  await page.goto('/resources/phd-essay-bundle/thanks#session_id=cs_test_1234567890abcdef1234567890abcdef');
  await expect(page).toHaveURL(/\/thanks$/);await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content','noindex, nofollow');await expect(page.getByRole('button',{name:'Download My Essay Bundle'})).toBeVisible();expect(analytics).toHaveLength(0);
});
test('indexed pages fit a small mobile viewport and expose descriptive metadata',async({page,request})=>{
  await page.setViewportSize({width:390,height:844});
  const xml=await (await request.get('/sitemap.xml')).text();
  const urls=[...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>new URL(m[1]).pathname);
  for(const url of urls){
    await page.goto(url);await expect(page.locator('h1')).toHaveCount(1);
    const dimensions=await page.evaluate(()=>({width:window.innerWidth,body:document.documentElement.scrollWidth}));expect(dimensions.body,url).toBeLessThanOrEqual(dimensions.width+1);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href',`https://prameshsharma.com${url}`);
    const image=await page.locator('meta[property="og:image"]').getAttribute('content');expect(image).toContain('/images/social/');
  }
  await page.goto('/');await page.screenshot({path:'.local/home-mobile.png',fullPage:true});
  await page.setViewportSize({width:1440,height:1000});await page.screenshot({path:'.local/home-desktop.png',fullPage:true});
});
test('sitemap, feed, ad authorization and rendered book content are served',async({page,request})=>{
  const sitemap=await request.get('/sitemap.xml');expect(sitemap.status()).toBe(200);const xml=await sitemap.text();expect(xml).toContain('/resources/lab-search-tracker');expect(xml).not.toContain('/thanks');
  const feed=await request.get('/feed.xml');expect(feed.status()).toBe(200);expect(await feed.text()).toContain('<rss version="2.0"');
  const ads=await request.get('/ads.txt');expect(ads.status()).toBe(200);expect(await ads.text()).toContain('pub-2651199811728382');
  const books=await request.get('/books');expect(await books.text()).toContain('Snow Crash');
  await page.goto('/posts#essays');await page.getByRole('button',{name:'Research Careers',exact:true}).click();await expect(page.getByRole('heading',{name:/I interned at NASA/})).toBeVisible();await expect(page.getByRole('heading',{name:/doppelg/})).toHaveCount(0);
});
