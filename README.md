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

## Daily digest email

Preview the template with sample data (no database, no sending):

```bash
pnpm email:dev   # http://localhost:3001
```

Send a real digest to yourself:

1. Create an API key at [Resend](https://resend.com). Without a verified domain, use `EMAIL_FROM=onboarding@resend.dev`: it only delivers to the email address of your Resend account, so sign in to the app with that Google account.
2. In `.env.local`, set `RESEND_API_KEY`, `EMAIL_FROM`, `APP_URL=http://localhost:3000` and `CRON_SECRET`.
3. `docker compose up -d && pnpm dev`, sign in, and create a reminder due today.
4. Run the job: `curl -H "Authorization: Bearer <CRON_SECRET>" http://localhost:3000/api/cron/digest`. The response holds counts only (`sent`, `failed`, `skipped`, `held`).

A digest is sent at most once per user per day, and the idempotency key `digest:{user_id}:{date}` stops Resend from delivering a second one for 24 hours. Deleting today's row in `digests` (`pnpm db:studio`; its `digest_nodes` go with it) lets the job record and try again, but Resend will not send a second email: it returns the first one, or reports a key conflict, which the job counts as sent. To see a new email, try again the next day.

The retry job (`/api/cron/digest-retry`, 03:00 UTC = 11:00 in Taiwan) sends today's digests that are still pending, with the same key, and marks failed those it still cannot send. Signed-in users then see a notice above every page. To see it locally, set `RESEND_API_KEY` to a key Resend rejects (such as `re_invalid`), restart `pnpm dev`, and run both jobs:

```bash
curl -H "Authorization: Bearer <CRON_SECRET>" http://localhost:3000/api/cron/digest
curl -H "Authorization: Bearer <CRON_SECRET>" http://localhost:3000/api/cron/digest-retry
```

With no `RESEND_API_KEY` at all, nothing is really tried, so the digest stays pending and no notice shows.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
