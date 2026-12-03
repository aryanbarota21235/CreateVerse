# CreateVerse

Growth & Digital Acquisition Partner — Next.js production web application.

## Tech Stack
- Next.js (App Router)
- React 19
- TypeScript
- Tailwind CSS
- Framer Motion & Lucide Icons

## Getting Started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Google review replies

In **Admin → Clients**, choose **Review QR only**, **Google replies only**, or **Review QR and replies**. Existing clients start with Review QR only. The QR keeps its payment and pause settings. Auto-replies have their own switch and can run independently of the QR.

1. Run `supabase/schema.sql` in Supabase to add the unique Google location index. The script can be run again on an existing database.
2. Get [Google Business Profile API approval](https://developers.google.com/my-business/content/prereqs) and [enable Google My Business, My Business Account Management, and My Business Business Information](https://developers.google.com/my-business/content/basic-setup). Confirm the client-connected workflow with Google if the API application described agency Manager access. Configure an **External** Google OAuth web client for the `https://www.googleapis.com/auth/business.manage` scope. Register `https://www.createverse.in/api/reviews/google/callback` and complete Google’s production publishing and verification steps as applicable.
3. Set `GBP_CLIENT_ID`, `GBP_CLIENT_SECRET`, a random `GBP_CONNECTION_SECRET` of at least 32 characters, and a random `CRON_SECRET` in the server environment. `GBP_APP_ORIGIN` can override the production origin for testing. Keep `GBP_CONNECTION_SECRET` stable to retain existing Google connections. Installations that already manage client profiles can continue using `GBP_REFRESH_TOKEN` as a fallback. For AI mode, set `REPLY_AI_API_KEY` and `REPLY_AI_MODEL`. `REPLY_AI_BASE_URL` can point to another OpenAI-compatible provider with suitable data handling.
4. In **Admin → Clients → Reply settings**, select **Create client link** and share it privately with the business. The business signs into Google with an owner or manager account and grants access. Then choose **Refresh connection → Load profiles**, select the client’s verified location, and choose a reply mode. Record the client’s explicit approval before enabling replies. Google access and approval to post are separate. Reconnecting or disconnecting invalidates the previously approved reply rule. The business can also revoke access in their Google account.

Vercel checks daily around 10 a.m. India time. **Check now** runs an on-demand check from the client’s settings. Both reply to new, unanswered Google reviews across all five ratings from the time the current rule was enabled. Edit the template for each rating in the client’s settings. AI mode uses those templates when the provider is unavailable or a review calls for a generic response. Any earlier 5-star-only rule requires new client approval before it can reply to all ratings. To stop the service, disable auto-replies or unlink the location.
