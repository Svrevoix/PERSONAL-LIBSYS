# RII // ARCHIVE

A SvelteKit port of the RII Archive interactive library. It includes a 3D bookshelf, paginated reader, local archive storage, and the author studio.

## Developing

Install dependencies and start a development server:

```sh
npm install
npm run dev
```

Run the Svelte checks and production build with:

```sh
npm run check
npm run build
```

## Supabase

The app falls back to browser `localStorage` (`rii.books`) when Supabase is not configured. To connect a Supabase project, set these public environment variables:

```env
PUBLIC_SUPABASE_URL=https://your-project.supabase.co
PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

Run [`supabase/schema.sql`](./supabase/schema.sql) in the Supabase SQL editor. Configure authenticated author write policies separately; the local `rii-archive` passphrase is only a UI gate and is not a security boundary.

## Author Studio

Open `/studio` to manage drafts and published volumes. Use **Preview Volume** to read the current draft without publishing it. Optional subtitle, author, and acknowledgement fields appear in the front matter; the table of contents is generated from chapter parts and `§ Scene` headings.
