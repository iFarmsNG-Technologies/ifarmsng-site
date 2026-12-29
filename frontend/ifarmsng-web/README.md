# iFarmsNG web (Next.js)

Your static `index.html` + `css/styles.css`, converted to a Next.js (App Router, TypeScript) app.
In production it is built to plain static files (`out/`) that the Rust backend serves.
No Node.js runs in production.

## Run it (Windows 11 / PowerShell)
```powershell
npm install
npm run dev          # http://localhost:3001  (proxies /api/* to Rust on :3000)
npm test             # form tests
npm run lint:types   # TypeScript check
npm run build        # writes the static site to .\out
```
Run the Rust server in another terminal (`cargo run`) so the contact form has a backend.
Without it, the page works but submitting shows "We could not reach the server".

## Structure
```
src/app/            layout.tsx, page.tsx, globals.css (your CSS, unchanged + a small additions block),
                    privacy/, terms/, not-found.tsx
src/components/     Header, Hero, Intro, Services, Approach, Why, Impact, Partnership, Contact,
                    ContactForm (client component), Footer, ...
src/data/content.ts all repeated content (services, pillars, impact, inquiry options)
```
Content that was repeated markup (service cards, pillars, process steps, impact items) is data in
`content.ts` rendered with `.map()`, so copy changes happen in one place.

## What changed from your HTML (on purpose)
- **Form fields renamed** to match the Rust API: `name` -> `full_name`, `inquiry` -> `inquiry_type`.
- **Added a Subject field and a required privacy-consent checkbox** (the Rust API requires both).
- **Inquiry options carry slugs** (`commodity`, `investment`, ...). To add one, update `content.ts` and
  `INQUIRY_TYPES` in `backend/src/inquiry.rs`.
- Form posts **JSON to `/api/inquiries`** and shows server validation errors per field.
- Footer: "Social links coming soon" replaced by Privacy Policy and Terms links (new draft pages).
- CSS additions at the bottom of `globals.css`: visible keyboard focus, form error styles,
  checkbox styling, legal pages.
- Desktop nav is forced open (a closed `<details>` hides its content in current browsers).
- Footer year is computed at build time.

## The 3D scenes
Both are drawn with Three.js, which is downloaded only when needed. Visitors on data saver or 2G, and devices
that cannot run a scene smoothly, get the page without it. `sceneRunner.ts` and `useScene.ts` handle this.

- **Rice field** (top of the page): text in `Hero.tsx`, drawing in `riceFieldScene.ts`. The still picture
  `public/images/rice-field.jpg` shows while it loads or where 3D is not available.
- **Grains** ("Who we are" to the footer): `GrainDrift.tsx` and `grainDriftScene.ts`. The grains take a new
  arrangement for each section, in order, so adding a section there needs an arrangement too.

## Before launch
- The "Why" photo is hot-linked from Unsplash. Download a licensed copy into `public/images/` and update
  the URL in `components/Why.tsx`; this is faster and lets you keep a strict `img-src 'self'`.
- Check the rice-season wording in `content.ts` (`season`) against how your farm actually works.
- Set `NEXT_PUBLIC_SITE_URL` (e.g. `https://yourdomain.com`) at build time for correct social metadata.
  Add an `og:image` once you have a share image.
- The Terms are a draft: have them reviewed, then remove `draft` in `src/app/terms/page.tsx`.
- Fonts load from Google Fonts. To self-host them, use `next/font/google` (downloads at build time).

See `RUST-INTEGRATION.md` for the backend changes.
