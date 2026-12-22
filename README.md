This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Daily digest

The digest is pushed to LINE. Send a real one to yourself (it uses one message of the Official Account's monthly quota):

1. In `.env.local`, set the `LINE_*` variables, `APP_URL=http://localhost:3000` and `CRON_SECRET` ([docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) sections 2 and 3.7).
2. `docker compose up -d && pnpm dev`, sign in, link LINE on the settings page, and create a reminder due today.
3. Run the job: `curl -H "Authorization: Bearer <CRON_SECRET>" http://localhost:3000/api/cron/digest`. The response holds counts only (`sent`, `failed`, `skipped`, `held`, `outOfTime`).

A digest is sent at most once per user per day. Each digest has its own `retry_key`, sent as `X-Line-Retry-Key`, which stops LINE from delivering it twice for 24 hours. To try again the same day, delete today's row in `digests` (`pnpm db:studio`; its `digest_nodes` go with it): the job then records a new digest with a new key.

The retry job (`/api/cron/digest-retry`, 03:00 UTC = 11:00 in Taiwan) sends today's digests that are still pending, with the same key, and marks failed those it still cannot send. Signed-in users then see a notice above every page. To see it locally, set `LINE_MESSAGING_ACCESS_TOKEN` to a wrong value after linking, restart `pnpm dev`, and run both jobs:

```bash
curl -H "Authorization: Bearer <CRON_SECRET>" http://localhost:3000/api/cron/digest
curl -H "Authorization: Bearer <CRON_SECRET>" http://localhost:3000/api/cron/digest-retry
```

With no `LINE_MESSAGING_ACCESS_TOKEN` at all, nothing is really tried, so the digest stays pending and no notice shows.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deployment

Production runs on Vercel (functions in Singapore, `sin1`) with Neon Postgres in Singapore. Only `main` is built: pull requests get no Preview deployment, since Google sign-in cannot work on their changing URLs; the CI Playwright job checks them instead. Migrations are run by hand against Neon's direct URL before merging.

Setup steps, environment variables and the post-deployment checklist are in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).
