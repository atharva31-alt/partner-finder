# Partner-Finder search visibility

## What changed

The original homepage supplied social tags and an empty React root. A crawler needed JavaScript to see the product. There were no individual sport documents, canonical link, structured data or sitemap. The new Vite build renders the anonymous homepage at build time and hydrates it in the browser. Existing session and registration routes use a fresh client render. Private screens stay behind authentication and load in separate chunks. Never add profiles, conversations, API endpoints, query parameters or hash routes to the public inventory.

The other nine pages are HTML with local CSS, fonts and inline decorative sports icons. They do not execute application JavaScript or contact Render. The homepage remains readable without the API. When Google login is enabled, opening the app can start one health check. Only an active login retries health checks. A failed account POST is never replayed.

| Public path | Visitor intent |
| --- | --- |
| / | Sports partner finder in India, nearby games and entry to the app |
| /sports | Compare sports and choose a guide |
| /sports/cricket | Net rotation, equipment and missing roles |
| /sports/football | Five-a-side teams and substitutes |
| /sports/badminton | Doubles partners, level and shared court time |
| /sports/basketball | Half-court runs and rotations |
| /sports/tennis | Hitting partners and rally expectations |
| /sports/running | Pace, distance and regrouping |
| /how-it-works | Find players, join and coordinate a game |
| /about | Purpose, privacy and who can use the platform |

[Playo](https://playo.co/) combines sports discovery and venues. [Squadd](https://squadd.in/find-players) focuses on nearby players. [StapuBox](https://www.stapubox.com/guides) and [Picapool](https://picapool.com/badminton/) illustrate guide and sport-specific intent. Our pages address the practical next step of arranging play with example invitations. Examples are fictional, never live listings. Defer Lucknow and Dehradun pages until there is verified local information such as accessible facilities, venue rules and recurring public sessions with permission. Follow Google's [spam policies](https://developers.google.com/search/docs/essentials/spam-policies).

## Publishing and checks

Edit client/seo/guides.mjs and client/seo/render.jsx. Keep the homepage links and client/seo.test.mjs inventory in sync. Vite emits clean HTML paths, a custom 404, [robots.txt](https://partner-finder-chi.vercel.app/robots.txt) and the [sitemap](https://partner-finder-chi.vercel.app/sitemap.xml). Vercel uses [clean URLs](https://vercel.com/docs/project-configuration/vercel-json) without an app fallback. Public canonicals use HTTPS on partner-finder-chi.vercel.app. Set VERCEL_ENV on hosted builds. Previews emit noindex and omit the sitemap and verification tag. Keep crawler access open so noindex is visible. Protect any private deployment separately.

The public Google verification meta tag must stay on the production homepage. It does not grant API access. See [ownership verification](https://support.google.com/webmasters/answer/9008080). After deployment verify the exact URL-prefix property, submit sitemap.xml, inspect the homepage and important guide URLs, test live and request indexing where available. Check Google-selected canonicals, Page indexing, Performance and Core Web Vitals. Submission does not establish indexing.

The homepage describes the site, publisher and software. Each guide uses visible [breadcrumbs](https://developers.google.com/search/docs/appearance/structured-data/breadcrumb) with absolute items and consecutive positions. Compare [site names](https://developers.google.com/search/docs/appearance/site-names), [software requirements](https://developers.google.com/search/docs/appearance/structured-data/software-app), [JavaScript SEO](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics) and [sitemap rules](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap). No reviews, prices or ratings are asserted for rich results. Test live URLs in the [Rich Results Test](https://search.google.com/test/rich-results) after publishing.

Install dependencies in both packages. Run npm test --prefix client, then from client run node seo.browser.mjs and node journey.mjs with Chromium installed. CI checks generated metadata, schema shape, discovery files, links, browser layouts at 320, 390, 768 and 1366 pixels, anonymous navigation, authentication and private workflows. Check Vercel response codes independently. To revert the frontend, restore the prior Vercel production deployment and revert the merge through review. No database migration is involved.

## Local measurements

One mobile Lighthouse 13.9.1 run per path, local built files in Chrome, relative /api and no Google client ID. Baseline f446ace. These are lab samples. Network, third-party login and field performance vary.

| Metric | Original / | Updated / | /sports | /sports/badminton |
| --- | ---: | ---: | ---: | ---: |
| Performance | 86 | 100 | 100 | 100 |
| Accessibility | 98 | 100 | 100 | 100 |
| Best practices | 100 | 100 | 100 | 100 |
| SEO | 100 | 100 | 100 | 100 |
| LCP (ms) | 4142 | 1208 | 754 | 753 |
| FCP (ms) | 1471 | 1208 | 754 | 753 |
| CLS | 0 | 0 | 0 | 0 |
| Total blocking time (ms) | 67 | 0 | 0 | 0 |
| Total bytes | 535091 | 418537 | 134249 | 135442 |

Entry JS fell from 274.90 to 237.15 kB (91.84 to 81.57 gzip). The Google-enabled test build shipped 241.73 kB. The favicon fell from 140 to 54 kB and the share image from 813 to 104 kB. Paired local Chrome navigation load events measured 56 and 52 ms. The longest observed Event Timing duration across four login/register clicks was 528 and 16 ms respectively. A subsequent updated run measured 144 ms. These synthetic interactions cannot establish field INP. Review the 75th percentile after sufficient real traffic.

## First 30 days

1. Days 1–7. Verify Search Console, submit the sitemap and check successful fetches and canonicals. Record impressions, clicks, CTR and average position by page, query, country and device. Separate brand searches from sport and local intent.
2. Days 8–14. Review real queries and player questions. Improve the two guides with the clearest unanswered questions. Confirm venue information before adding any location content.
3. Days 15–21. Invite local clubs and campus sports groups to review useful guides and share voluntarily. Collect feedback with consent. Avoid paid links and private player details.
4. Days 22–30. Compare weekly query groups and mobile experience. Investigate excluded URLs and low CTR for pages with meaningful impressions. Prioritise the next guide from observed demand. Rankings and field metrics may take longer to appear.
