import Seo from '../components/Seo';
import styles from '../styles/Guide.module.css';

export default function PrivacyPolicy() {
  return (
    <div>
      <Seo title="Privacy Policy" description="How prameshsharma.com uses analytics, purchase information, and advertising services." path="/privacy" />

      <main className={styles.container}>
        <div className={styles.header}>
          <h1 className={styles.title}>Privacy Policy</h1>
          <p className={styles.subtitle}>Last updated: December 15, 2026</p>
        </div>

        <article className={styles.content}>
          <h2>Introduction</h2>
          <p>
            Pramesh Sharma (&ldquo;we,&rdquo; &ldquo;us,&rdquo; or &ldquo;our&rdquo;) operates the personal website at prameshsharma.com (the &ldquo;Site&rdquo;).
            This Privacy Policy explains how we collect, use, disclose, and safeguard your information when you visit our Site.
          </p>

          <h2>Information We Collect</h2>
          <h3>1. Automatically Collected Information</h3>
          <p>
            When you visit the Site, we automatically collect certain information about your device and usage patterns, including:
          </p>
          <ul>
            <li>Your IP address</li>
            <li>Browser type and version</li>
            <li>Operating system</li>
            <li>Pages visited and time spent on each page</li>
            <li>Referral sources</li>
          </ul>

          <h3>2. Cookies and Tracking Technologies</h3>
          <p>
            We use cookies, web beacons, and similar technologies to:
          </p>
          <ul>
            <li>Remember your preferences</li>
            <li>Understand how you use the Site</li>
            <li>Deliver personalized advertising through Google AdSense</li>
          </ul>

          <h3>3. Third-Party Services</h3>
          <p>
            This Site uses the following third-party services that may collect information:
          </p>
          <ul>
            <li>
              <strong>Google AdSense:</strong> May display ads when advertising placements are enabled. Google may use cookies to track your activity across websites.
            </li>
            <li>
              <strong>Vercel Analytics:</strong> Tracks website performance and user behavior.
            </li>
          </ul>

          <h2>YouTube Videos And Public Analytics</h2>
          <p>The Posts page displays public videos and view counts from Pramesh Sharma’s YouTube channel. The video player loads from YouTube’s privacy enhanced domain only when you choose to play a video or select a chapter. Playback may share connection and viewing information with YouTube under Google’s privacy policy. Thumbnails are served through this website’s image service. Chapter sharing copies a public YouTube link with a timestamp when you request it. The website does not track your playback position.</p>
          <p>When channel analytics are connected, this page also publishes aggregate video views, watch time, average viewing duration, and search terms reported by YouTube. These reports concern the channel’s videos and do not identify individual viewers. Channel authorization credentials stay on the server. The website does not track repeat video viewers or infer returning viewer counts.</p>

          <h2>Website Article Views</h2>
          <p>When enabled, article pages display a shared total of views recorded on this website since tracking began. A random identifier and a list of counted articles are stored in your browser’s session storage to reduce repeated counts when you reload or reopen an article in the same tab session. The server stores a hash of this identifier for each counted article for up to 30 days in an Upstash Redis database. Aggregate article totals have no automatic expiry. This counter does not store names, email addresses, IP addresses, or browsing history outside this site. If session storage is blocked, the counter can display totals but does not record a visit. These counts are separate from Substack statistics and are not a count of unique people.</p>

          <h2>Navigation Preferences</h2>
          <p>Collection search terms and filters are kept in the page URL so they survive Back, Forward, and reload. Browser session storage keeps page scroll positions for return navigation.</p>
          <h2>Biology Lesson Progress</h2>
          <p>Your last biology lesson, selected topic, and explored topics are saved in your browser’s local storage so you can continue on the same device. Clearing this site’s browser data removes that progress. Lessons still work when local storage is blocked. We also use Vercel Analytics to count lesson-topic selections, essay opens, and Substack link clicks; these events contain the lesson, topic number, article, or link location, without names or email addresses.</p>

          <h2>How We Use Your Information</h2>
          <p>We use collected information to:</p>
          <ul>
            <li>Improve and optimize the Site&apos;s performance</li>
            <li>Display relevant advertisements through Google AdSense</li>
            <li>Understand user preferences and behavior</li>
            <li>Respond to inquiries and support requests</li>
          </ul>

          <h2>Google AdSense and Personalized Ads</h2>
          <p>
            Public pages load the Google AdSense script for site verification and advertising. Ad placement depends on site approval and advertising settings. Google may use cookies and web beacons to:
          </p>
          <ul>
            <li>Serve ads based on your previous visits to this Site and other websites</li>
            <li>Report how ad impressions and interactions with ad services relate to visits to the Site</li>
          </ul>

          <p>
            You can opt out of personalized advertising by visiting{' '}
            <a href="https://adssettings.google.com/" target="_blank" rel="noopener noreferrer">
              Google Ads Settings
            </a>
            {' '}or{' '}
            <a href="https://optout.networkadvertising.org/" target="_blank" rel="noopener noreferrer">
              Network Advertising Initiative opt-out tool
            </a>.
          </p>

          <h2>Free downloads</h2>
          <p>The lab-search tracker can be downloaded without providing an email address. The spreadsheet stays on your device; this site does not receive its contents.</p>
          <h2>Digital purchases</h2>
          <p>On product pages, Gumroad’s embedded product viewer loads from Gumroad. Selecting a purchase link can open a product preview on this site; checkout and file delivery take place on Gumroad. Gumroad collects the information needed to process your order and emails your purchase receipt and download link. See <a href="https://gumroad.com/privacy">Gumroad’s privacy policy</a> for its handling of purchase information.</p>
          <p>When this site’s Stripe checkout is available, Stripe handles payment details. This site does not receive or store your full card number. Your checkout email address is used to deliver files and handle purchase support. Payment status is checked before downloads are released. Private files are stored using Vercel Blob, and transactional emails are sent through the seller’s email service. Stripe checkout metadata records completed email delivery.</p>
          <p>The purchase-download page does not run this site’s analytics. It keeps your purchase reference in browser session storage so you can retry a download in the same browser session. Keep your purchase email and access link private.</p>
          <h2>Public Portfolio</h2>
          <p>The $10K shortcut stores a small preference in your browser after you activate it, so its attention animation stays off on later visits. This preference is not sent to the server. Clearing site data removes it.</p>
          <p>Road To $10,000 shares the site owner’s selected investment account totals, holdings, allocation, position values, cost basis, and unrealized gains. It also shares the dates, types, ticker symbols, company names, and USD cash amounts of stock and fund purchases, sales, dividends, and reinvestments. The server reads these values through SnapTrade and stores daily position value observations in Upstash Redis for public charts covering up to 366 days. Inactive history records expire after 400 days. Account identifiers, raw share counts, transaction descriptions and source IDs, bank transfers, tax lots, and credentials are not included in the public responses. Transaction responses may be cached for up to five minutes. Visitors do not connect their own brokerage accounts. Chart controls and contribution examples do not change the account or place trades.</p>
          <h2>Structure Analysis Tools</h2>
          <p>On My Device calculates structural descriptors, warnings, and optional batch comparisons and clustering in your browser. Coordinate files, filenames, optional confidence metadata, and analysis results are not uploaded. The engine runs in Web Workers. Save Progress On This Device is enabled by default where supported. It stores each saved run’s input files, confidence metadata, settings, completed descriptor artifacts, accepted comparisons, and final results in this browser’s IndexedDB storage for recovery and run history. Pausing stops calculations but keeps saved progress. Delete Saved Run removes only the selected run. Starting another analysis preserves earlier runs. With saving turned off, current calculations use temporary memory and are lost when the page closes. Saved data is not uploaded or shared across devices. Clearing site data, private browsing, browser storage cleanup, or storage limits can remove or prevent checkpoints. Download your reports before leaving. Structure previews and inspection of calculated results also happen locally.</p>
          <p>The on-device engine downloads a pinned Python/WebAssembly runtime and scientific libraries from jsDelivr when you start a calculation. This CDN receives normal connection information, such as your IP address, when serving those public assets; it does not receive your structure files. Ordinary site analytics remain separate from the analysis and are not given filenames, coordinates, or results.</p>
          <p>Hosted Server Analysis is planned for a future release. If this mode becomes available and you explicitly submit a job, coordinates, filenames, settings, and optional confidence metadata are uploaded to that service for analysis and clustering.</p>
          <p>The prepared Server Analysis implementation retains inputs, outputs, and worker diagnostics for up to 24 hours after submission, with periodic cleanup. You can use Cancel Analysis or Delete Job Files to request earlier removal. Results require a randomly generated job-access key, kept in this browser tab’s session storage to allow a refresh. Anyone with that key can access the job until it expires. Files are not added to the public examples.</p>
          <p>That implementation also stores a keyed hash of your IP address for daily usage limits. Hosting providers may process connection information in their infrastructure logs.</p>
          <h2>Structure Prediction And MSA Search</h2>
          <p>Browser structure prediction runs locally on a supported GPU. If you choose Generate MSA and allow the search, your protein sequence is sent directly from your browser to ColabFold’s public MMseqs2 service at api.colabfold.com. That service searches sequence databases and receives your sequence and normal connection information, including your IP address. The website server does not receive the sequence. Search results are cached on this device for up to seven days, with up to ten alignments retained. Clear Saved MSA Cache removes those saved alignments; clearing site data also removes them. Cancel MSA Search stops this browser waiting but does not cancel an already submitted server job. Uploaded A3Ms and generated coordinates remain local. Choosing Sequence Only sends no search request. Public model parameters download from their upstream hosts; authorized AF3 parameters are imported locally.</p>
          <h2>Protein Annotation Explorer</h2>
          <p>Uploaded protein sequences and coordinates, selected residues, and research notes are processed in this browser tab. This tool does not upload them or save them to browser storage. Export Review downloads a local JSON file. Closing or refreshing the page discards the current workspace. Loading annotations sends your chosen UniProt accession to this website and to UniProt and InterPro to retrieve public records. Loading an existing structure also requests public data from AlphaFold DB. The requests contain the accession, not your uploaded sequence or coordinates. Public provider responses may be cached for up to one day. Hosting providers may process request and connection information in their logs.</p>
          <h2>Experimental Paper Insights</h2>
          <p>Submitting the first valid paper in the publication reader starts downloading and preparing a local language model in the background. Opening a protein then starts experimental analysis of its selected passage, unless a completed result is already cached. Stop Preparing or Unload Model releases a model prepared during paper loading. The model runs on your device using GPU or CPU resources; passage text and generated suggestions are not sent to an AI service. Up to ten completed insight results, their exact excerpts, paper and structure identifiers, and generation timing are cached in this browser for up to seven days. This cache is local to your device and is not uploaded. Clear Cached Result removes the selected cached result; clearing site data removes the cache. If browser storage is unavailable, results may be reused only while the current tab stays open. Cached suggestions are checked and mapped again against the currently displayed structure. Model files and runtime assets download from Hugging Face, jsDelivr, and the WebLLM model library. These providers receive normal connection information when serving files. Your browser may cache model files locally. Cancel Analysis or Unload Model releases the running model. Closing the structure view or opening another protein stops unfinished analysis. Switching between the Annotations and Experimental Insights tabs does not stop it. Reanalyze Passage replaces a cached result with a new completed result. Clearing this site’s browser data removes its model cache. Mapping suggestions may also request a public UniProt accession through the annotation service. Suggestions are experimental and can be inaccurate.</p>
          <h2>Data Sharing</h2>
          <p>
            We do not sell your personal information. However, we share information with third-party service providers including Google, Vercel, and analytics platforms to operate the Site and display advertisements.
          </p>

          <h2>Your Rights and Choices</h2>
          <ul>
            <li>You can disable cookies in your browser settings</li>
            <li>You can opt out of personalized advertising through Google Ads Settings</li>
            <li>You can request information about what data we have collected by contacting us</li>
          </ul>

          <h2>Contact Us</h2>
          <p>
            If you have questions about this Privacy Policy or our privacy practices, please contact us at:
          </p>
          <p>
            Email:{' '}
            <a href="mailto:prameshsharma25@gmail.com">prameshsharma25@gmail.com</a>
          </p>

          <h2>Changes to This Privacy Policy</h2>
          <p>
            We may update this Privacy Policy from time to time to reflect changes in our practices or for other operational, legal, or regulatory reasons. We will notify you of any material changes by updating the &ldquo;Last updated&rdquo; date at the top of this page.
          </p>
        </article>
      </main>
    </div>
  );
}
