// Synthetic text in the public Nature article HTML layout. No publisher scripts
// or full copyrighted article text are checked into the fixture.
export const NATURE_DOI = '10.1038/s41467-024-51801-z';
export const NATURE_URL = 'https://www.nature.com/articles/s41467-024-51801-z';
export const NATURE_IMAGE =
  'https://media.springernature.com/lw685/springer-static/image/art%3A10.1038%2Fs41467-024-51801-z/MediaObjects/41467_2024_51801_Fig1_HTML.png';
export const natureHtml = () => `<!doctype html><html><head>
<meta name="citation_doi" content="${NATURE_DOI}">
<meta name="prism.doi" content="doi:${NATURE_DOI}">
<meta name="citation_fulltext_world_readable" content="">
<meta name="citation_reference" content="PDB 9ZZZ">
<script>window.secret = 'PDB 9ZZZ';</script></head><body>
<nav>Related Article: PDB 9ZZZ</nav><article>
<section data-title="Abstract"><div class="c-article-section__content" id="Abs1-content"><p>An abstract about protein conformations.</p></div></section>
<section data-title="Results"><div class="c-article-section__content" id="Sec2-content">
<p id="p1">Inspect <a href="https://www.rcsb.org/structure/2OUG">the helical structure</a> and PDB 2LCL. A &amp; B use H<sub>2</sub>O.</p>
<div class="c-article-section__figure" data-test="figure" id="figure-1">
<figure><figcaption><b data-test="figure-caption-text">Fig. 1: Two conformations.</b></figcaption>
<picture><source srcset="//untrusted.example/image.png"><img src="${NATURE_IMAGE}" alt="Two protein conformations" width="685" height="400"></picture>
<div class="c-article-section__figure-description" id="figure-1-desc"><p>PDB 2OUG and 2LCL are shown together.</p></div></figure></div>
<h3 id="subsection">Coordinates</h3><p>The distance is 4 Å.<script>PDB 9ZZZ</script><iframe src="https://untrusted.example"></iframe></p>
<table id="table-1"><tbody><tr><th>Structure</th><th>Region</th></tr><tr><td>PDB 2OUG</td><td>Domain</td></tr></tbody></table>
</div></section>
<section data-title="Data availability"><div class="c-article-section__content" id="data-availability-content"><p>The deposited coordinates are PDB 2LCL.</p></div></section>
<section data-title="References"><div class="c-article-section__content"><p>Other paper: PDB 9ZZZ.</p></div></section>
<section data-title="Rights and permissions"><div class="c-article-section__content" id="rightslink-content"><p>Open Access. Creative Commons Attribution. <a href="https://creativecommons.org/licenses/by/4.0/" rel="license">License</a></p></div></section>
</article></body></html>`;
