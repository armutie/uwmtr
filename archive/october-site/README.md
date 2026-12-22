# UW MedTechRobotics

A portable Astro static website for University of Waterloo MedTechRobotics. All site source and original team image assets are owned locally; no GoDaddy builder, hosted CMS, database, or backend is required.

## Preview and build

Use Node.js 22.12 or newer (Node 24 LTS recommended).

```sh
npm install
npm run dev
```

Open the local address printed in the terminal. For the production version:

```sh
npm run build
npm run preview
```

The finished static site is in `dist/`. You can host this directory with any static web host.

## Edit content

- `src/data/site.ts`: team details, email, social and press URLs, mission, past project descriptions and awards.
- `src/pages/index.astro`: section copy, layout, navigation, search concept illustration, contact links and metadata.
- `src/styles/global.css`: colors, typography, spacing, responsive styles.
- `public/images/`: original logo and robotics photo downloaded from the existing team's public site.
- `public/sitemap.xml`, `public/robots.txt`, and the canonical/social URLs in the page: update if the final domain changes.

The fonts are fetched from Google Fonts, with system font fallbacks. Images are local and no longer depend on GoDaddy's asset servers. To make typography fully offline, self-host licensed font files and replace the CSS import.

## Contact behavior

Member and sponsor links open an email draft addressed to `medtechrobotics@outlook.com`, with an appropriate subject. Visitors can add attachments in their email client. There is deliberately no form that pretends to send a message. A future form needs a real email delivery endpoint and spam protection. This version uses no analytics, cookies, or tracking scripts.

## Future Cloudflare deployment

Nothing has been published and no DNS settings were changed.

1. Create your own GitHub repository and push this project (there are no commits or remotes yet).
2. In Cloudflare Workers & Pages, create a Worker connected to that repository.
3. Set the build command to `npm run build` and deployment command to `npx wrangler deploy`.
4. The included `wrangler.jsonc` serves `dist/` using Workers Static Assets. Wrangler may be installed as a dev dependency (`npm install -D wrangler`) before connecting CI; keep the updated lockfile in Git.
5. Verify the workers.dev preview before connecting `uwmedtechrobotics.ca`. Replace the existing domain redirect only when ready. Keep domain/email records unchanged until you intentionally migrate hosting.

Alternatively, upload `dist/` to a static host. Astro produces standard HTML/CSS/JS files.

## Content provenance and limits

Source inspected 2026-10-25: https://uwmedtechrobotics.ca resolved to the existing https://uwmedtechresolve.ca site. Its public content was one page: vision, Form & Function results, RCareWorld result, current drowning-search project, member/sponsor contact, logo, robotics photo, email and LinkedIn. The linked CTV coverage was checked and retained. No public sponsor names, roster, recruitment form or additional internal pages were present. None were invented. The open-water graphic is explicitly a conceptual illustration, not a photograph of the new robot.

Original assets:
- `https://img1.wsimg.com/isteam/ip/a44f2e8a-503c-4cdb-9dcb-739ad4e41b5f/MedTechResolve2.jpeg`
- `https://img1.wsimg.com/isteam/ip/a44f2e8a-503c-4cdb-9dcb-739ad4e41b5f/logo192.png`

Review team claims, image permissions and current recruitment status before public launch.
