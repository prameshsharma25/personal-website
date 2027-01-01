Welcome to my personal website!

## Git workflow

The website changes are saved on the `website-growth` branch. Run
`sh scripts/git.sh status` to see edits and `sh scripts/git.sh log --oneline -8`
to see saved checkpoints. See [the Git workflow guide](docs/GIT_WORKFLOW.md)
for reviewing changes, creating commits, and backing up the branch on GitHub.

## Local development

This project uses Next.js and Node.js 22. This workspace has a project-local
Node.js installation in `.local/node`; dependencies and the npm cache also stay
inside the project.

Install dependencies from the lockfile:

```sh
sh scripts/local.sh ci
```

Start the development server:

```sh
sh scripts/local.sh
```

Open http://127.0.0.1:3000. Changes reload automatically. Press Ctrl+C to stop.
For a production build, run `sh scripts/local.sh run build`.

On a fresh checkout, install Node.js 22 first; the script also supports Node.js
on your normal PATH. The `.local` directory is ignored by Git.

The contact form requires these values in an untracked `.env.local` file:

```dotenv
USER_EMAIL=prameshsharma25@gmail.com
GMAIL_APP_PASSWORD=
RECIPIENT_EMAIL=prameshsharma25@gmail.com
```

Enable Google 2-Step Verification, then create a dedicated
[Gmail app password](https://support.google.com/accounts/answer/185833?hl=en).
Enter that password as `GMAIL_APP_PASSWORD` in `.env.local`, never in source code
or chat. Do not use your regular Google password. Restart the local dev server
after changing credentials. `RECIPIENT_EMAIL` defaults to the public contact
address if omitted. The authenticated Gmail account sends each message; the
visitor's address is used only for replies.

For the live site, add the same three server environment variables in
[Vercel Project Settings](https://vercel.com/docs/environment-variables), select
the intended environments (Production and Preview if needed), and redeploy.
Do not prefix mail credentials with `NEXT_PUBLIC_`. Changing local settings does
not update Vercel. Merge and deploy the contact form changes as well.

Without valid configuration, the form displays a notice and offers a direct
email link that includes the visitor's draft. Failed submissions preserve the
draft. `GET /api/sendMessage` reports configuration readiness only, without
contacting Gmail or revealing secrets. SMTP authentication and delivery can
still fail after configuration; check the sanitized server error code if that
happens. Tests use mocked SMTP and never send real email. A real delivery check
must be performed manually after setup.

The Substack feed requires internet access.

## VEILRUN: Night Dispatch

VEILRUN: Night Dispatch, rebuilt from the supplied Neon District prototype,
is available at `/games/veilrun` through the Games navigation link. Development and
production builds bundle the game automatically; it runs locally in the
visitor's browser after they choose to play. Desktop keyboard and mouse are
required. See [the game setup and controls](neon-district-app/README.md) and
[the rebuild and release checklist](neon-district-app/REBUILD.md) for validation and remaining
prototype limitations.

## Application essay PDFs

The $5 collection contains the original statement-of-purpose and personal-statement
PDFs plus a reading note. Regenerate the private ZIP with
`python3 scripts/package_essays.py`; see [setup and delivery](docs/WEBSITE_GROWTH_SETUP.md).
Paid documents stay in the ignored `private-products/` folder.

## PhD Opportunities

The `/research-opportunities` page reads `data/research-opportunities.json`.
It covers worldwide PhD recruitment in computational biology, bioinformatics, and all
machine learning, with no fixed entry year. Browsing the page makes no AI calls.
The initial dataset is intentionally empty, with no fabricated listings.

### Enable the weekly scan

1. Create a Gemini API key in [Google AI Studio](https://aistudio.google.com/apikey).
   Use a project eligible for the free tier. Check its model and search quotas;
   a key attached to a paid project can incur charges even at low volume.
2. Add `GEMINI_API_KEY` under repository **Settings → Secrets and variables →
   Actions**. The existing Substack workflow uses the same secret name.
3. Under **Settings → Actions → General → Workflow permissions**, enable
   **Allow GitHub Actions to create and approve pull requests**. This workflow
   only creates updates for review; it does not approve or merge them.
4. Commit and push these files to the default branch. Under **Actions → Research
   Opportunities → Run workflow**, start the first scan. It also runs Mondays
   at 14:23 UTC (10:23 AM Eastern during daylight saving time, 9:23 AM otherwise).
5. Review the generated pull request, then merge to publish on the next site
   deployment. Confirm your hosting provider deploys changes merged to main.
   The workflow also saves the proposed JSON as a 14-day artifact if PR creation
   fails because of repository permissions.

The workflow uses Gemini 2.5 Flash with Google Search grounding, making at most
six generation requests and requesting five candidates per area. Each area uses
one grounded search followed by one tool-free, schema-constrained extraction.
Each search request may perform multiple searches. There are no retries or paid-model fallbacks;
Requests are spaced at least 65 seconds apart within a run to reduce minute-limit
errors. HTTP 429 stops all further API calls and reports available quota identifiers.
If earlier areas produced verified candidates, those results are saved for review
with incomplete-area warnings; otherwise the run fails without changing the dataset.
Other API errors abort without changing the dataset. Pacing cannot fix exhausted
daily quotas or usage from other workflows sharing the same Google project. Blocked, truncated,
or malformed model output skips only that research area, with no retry and no
use of the blocked content. Valid results from other areas can still be reviewed;
`scanWarnings` records incomplete areas and the page displays a notice. If all
areas fail, the dataset is left unchanged and the workflow fails. This bounds work,
but does not enforce a billing-account spending cap. Free quotas and model
availability can change: check [Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing).

### Source checks and review

Candidates must have a public HTTPS HTML source and an exact recruiting excerpt
found on that live page. Sources and redirects are checked for public network
addresses; domains are no longer restricted to `.edu`. The search targets official
universities, research institutes, and labs across all countries. URL safety
checks do not establish institutional ownership: confirm that in the pull request.
PDF/JavaScript-only pages may still be skipped.

Country uses uppercase ISO alpha-2 codes (for example US, GB, DE, IN) and is shown
as a country name with a filter on the page. Existing US records remain compatible.
Original-language recruiting excerpts are preserved, with English summaries;
reviewers should check their meaning rather than relying on English keyword matches.
Before merging, review country, institution, professor/lab, intake, recruiting
status, funding, eligibility (including international and language requirements),
deadline/timezone, and application route. Code checks the country format; reviewers
confirm the actual country. The same six-call budget and five-candidate-per-area
limit apply, so each scan is a worldwide sample, not exhaustive coverage.

An undated invitation is labeled **General invitation**, not a confirmed current
opening. Unknown fields remain null and display as **Not stated**. Existing
listings are never deleted just because a search missed them. Only successfully
checked candidates get a fresh `lastChecked` date. Listings older than 45 days
are labeled **Needs recheck** and hidden from the default view; past deadlines
are labeled **Expired**. Deadline date comparison uses UTC days; applicants
should consult the source for the exact deadline time and timezone.

### Run locally

Python 3.10+ is sufficient; this script has no third-party dependencies. Export
`GEMINI_API_KEY` in your terminal environment (the script does not load `.env.local`),
then run:

```sh
python3 scripts/research_opportunities.py
python3 -m unittest discover -s tests -p 'test_research_opportunities.py'
```

The tests use fixtures and mocks and make no API calls. For a separate review
file, pass `--output /tmp/research-opportunities.json`; the page continues reading
the repository dataset until you copy reviewed results into it.


## Search visibility

Blog posts are published at `/posts/<mdx-filename>`; `/posts` is the index.
Each post and mentorship guide has its own title, description, self-referencing
canonical URL, social metadata, and Article structured data. Website versions of
Substack posts use the website URL as the preferred canonical while retaining the
original Substack attribution. This does not change canonical settings on Substack.

`/sitemap.xml` automatically includes all MDX posts and guides alongside the main
pages. `public/robots.txt` points to it. After deploying, submit
`https://prameshsharma.com/sitemap.xml` in Google Search Console and inspect the
cold-email guide and a new post URL. Compare clicks, impressions, CTR, and average
position by query and page over comparable date ranges. Indexing and rankings
remain Google's decision; metadata changes do not guarantee traffic.

### Draft posts and related topics

Set `draft: true` in a post's frontmatter to preview it with `sh scripts/local.sh`
(`npm run dev`). Drafts appear in the local post index and have a `noindex` tag.
Production builds omit them from the index, article routes, and sitemap.
Standalone guides live in `guides/` and publish under `/mentorship/`. Substack essays
live in `posts/` and publish under `/posts/`. See [content organization](docs/content-organization.md)
for the current mapping and redirects.

Use `relatedLinks` in post frontmatter for the footer's topic links:

```yaml
relatedLinks:
  - label: "Cold email templates for research opportunities"
    href: "/mentorship/cold-emailing"
```

Choose a few relevant destinations and descriptive labels, rather than adding
repetitive keyword lists. Do not link to unpublished drafts from published posts.
# Research resources and essay checkout

The free lab-search tracker, Substack invitations, $5 essay bundle, and SEO updates are documented in [docs/WEBSITE_GROWTH_SETUP.md](docs/WEBSITE_GROWTH_SETUP.md). Start there for Stripe test-mode setup, private file delivery, verification commands, and future AdSense configuration. Full paid essays are stored only in the ignored `private-products/` folder.
