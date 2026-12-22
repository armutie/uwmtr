# MedTech Robotics website

The site for UW MedTech Robotics, a University of Waterloo student design team. It's a static [Astro](https://astro.build) site with a [three.js](https://threejs.org) scene. There's no backend, analytics or cookies.

## Run it

You need Node 22.12 or newer.

```sh
npm install
npm run dev        # http://localhost:4321
npm run build      # writes dist/
npm run preview    # serves dist/
```

## Change things

| To change | Edit |
| --- | --- |
| Home page text and photos | `src/pages/index.astro` |
| Project pages | `src/pages/projects/` |
| Links and where the contact form sends | `src/data/site.ts` |
| Colours, type and layout | `src/styles/global.css` |
| Header and footer logos | `src/components/Lockup.astro` |
| Camera position for each scroll stop | `STOPS` in `src/scene/home.ts` |
| Water, lighting and how the boat comes apart | `src/scene/stage.ts`, `src/scene/shaders.ts` |
| Part labels on the project pages | `parts` in each page (text, label height, part the line points to) |
| Camera view for each part | `BOAT` and `TRUCK` in `src/scene/explorer.ts` |
| Rescue concept animation | `src/scene/rescue.ts` |
| Truck simulation | `src/rover/` |

If you add a page, add it to `public/sitemap.xml` too.

## 3D models

- `public/models/boat.glb` is built by `models/build_boat.py`, which has the commands at the top. Its dimensions are estimated from photos, so correct them there once the boat is measured.
- `public/models/truck.glb` is built by `models/build_truck.py`. Both scripts share `models/kit.py`.
- The LiDAR on the boat is planned, not built. Component positions inside the box are estimates.
- `public/models/thruster-board.glb` is exported from the KiCad layout in the `uwmtr-ti-mcf8316a-evaluation-board` repo and recoloured violet.
- The power and sonar boards inside the boat are placeholders. Swap in KiCad exports when their layouts exist.

`public/images/poster.jpg` (`poster-phone.jpg` on phones) shows while the scene loads and on devices without WebGL. `share.jpg` is the link preview. All are renders of the opening view, so render them again if that view changes.

## University of Waterloo logo

`public/images/uwaterloo-reversed.svg` is the file uwaterloo.ca uses, for dark backgrounds. `uwaterloo-colour.svg` is the same art with black lettering, matching the official colour version. The logo belongs to the university: keep it at least 28px tall, leave clear space around it, and don't recolour or crop it. See the [logo rules](https://uwaterloo.ca/brand/how-express-our-brand/waterloo-logo).

## Contact form

The form posts to FormSubmit using the alias in `src/data/site.ts`. The team's email address isn't in the page.

## Deploy

`wrangler.jsonc` and `public/_headers` are set up for Cloudflare. Any static host can serve `dist/`.

For a preview, `.github/workflows/preview.yml` publishes every push to `main` to GitHub Pages, hidden from search engines. Delete that file once the real site is live.

## Earlier version

`archive/october-site/` is the first draft of this site. It isn't part of the build.
