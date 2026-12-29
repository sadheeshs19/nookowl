# Nooks Owl

A quiet corner to talk with kind strangers. Post a topic, swipe through people who are open to calls, send call requests, and keep chatting with text and voice notes.

Built with Expo (SDK 58) + Expo Router, Supabase (auth, database, realtime, storage) and Agora (voice calls).

## What's in this first version

- **Owl splash**: "nooks" appears, the two o's blink into the owl's eyes, and the owl settles into its nest.
- **Sign up** with an email magic link that opens the app, then a nickname, birth year (18+ only), languages and interests.
- **Topics**: scrolling feed with search, trending tags, likes and comments. No calls from topics, only messages.
- **People**: two sections. **Discover**: swipe right to send a call request, left to pass, or tap Call now. Only people who switched on "Open to calls" appear. **Requests**: call requests people sent you (requests you've sent stay private). They expire after 15 minutes. Accepting rings the sender, and their minutes only start when they pick up.
- **Alerts**: likes and comments on your topics, call requests people accepted, and missed calls. Likes on the same topic are grouped, and opening the tab marks them as seen.
- **Inbox**: chats and message requests (a stranger's first message waits until you accept). Text and hold-to-record voice notes.
- **Voice calls** over Agora with mute, speaker, talk prompts, report, and a rating plus "stay in touch?" after the call.
- **Gender** is shown on profiles. Each person chooses **Who can call me**: Everyone, Only women, or Only people I chat with — enforced by the database, and people who can't call you don't see you in People.
- **Profile**: profile picture and cover image (tap to change), open-to-calls switch, your topics with their likes and comments, light/dark/system appearance.
- **Safety**: 18+ check in the database, report and block, row level security on every table, calls only allowed when the other person opted in.
- **Call minutes**: 15 free minutes every day (India time). Watch a rewarded ad for +5 minutes (up to 10 a day; ad minutes never expire). Only the caller spends minutes; answering is free. Calls end when the caller's minutes run out (enforced by the call token, not just the app). After calls of 2 minutes or more, a full-screen ad may show as the person leaves the after-call screen (at most once every 15 minutes).
- **Hoots**: a “free to talk?” nudge between people with an active chat, like a Facebook poke. After you hoot, you wait for them to hoot back. Hoots show at the top of Inbox with Hoot back and Call.
- **Gifts**: stickers, bookmarks, medals and a trophy that people give each other from a chat or a profile. Gold Star and Bookmark are free (one free gift a day); the others are bought one at a time as consumables (`gift_…` products, no coins). They arrive in the chat and in Notifications, and can go on the wooden shelf on your profile or be worn beside your name. The note only goes with a gift between people who already chat.
- **Push notifications**: incoming calls, call requests, accepted requests and messages arrive when the app is closed. Message requests don't show the message text.

Not built yet: voice rooms (planned for version 2), premium subscription.

## Setup

### 1. Install

```bash
npm install
cp .env.example .env
```

### 2. Supabase

1. Create a project at [supabase.com](https://supabase.com).
2. Run the schema: open **SQL Editor**, paste `supabase/migrations/20261027000000_init.sql`, and run it. (Or with the Supabase CLI: `supabase link` then `supabase db push`.)
3. **Authentication → Sign In / Providers → Email**: keep Email enabled.
4. **Authentication → URL Configuration → Redirect URLs → Add URL**: add `nooksowl://**`. This lets the sign-in email link open the app. (No email template changes are needed; the default Magic Link email works.)
5. Copy **Project URL** and **anon public key** (Project Settings → API) into `.env`.

Sign-in works by magic link: the app emails a link, and tapping it **on the same phone** opens Nooks Owl signed in. Supabase's built-in email sender only sends a few emails per hour, so connect your own SMTP (Authentication → Emails → SMTP Settings) before launch.

Then run the other migrations the same way, in order: `20261029000000_credits_and_push.sql` (credits, call-time rules and push notifications) `20261029120000_request_calls_ring.sql` (an accepted call request rings the sender; minutes start only when they pick up) `20261030000000_free_minutes_30.sql` (30 free minutes a day) `20261030010000_profile_images.sql` (profile pictures and cover images) `20261030020000_hoots.sql` (hoots) `20261030030000_moderation.sql` (word filter, moderators, suspensions) `20261102000000_free_minutes_15.sql` (15 free minutes a day) and `20261102010000_gender_and_who_can_call.sql` (gender on profiles and “Who can call me”), the later ones in the folder by date, `20261111010000_notifications.sql` (the Alerts tab) `20261119010000_topic_notes.sql` (notes on topics, shown in Inbox → Notes) `20261119020000_profile_visits.sql` (Profile → Profile visitors) `20261119030000_incognito_and_plus_visitors.sql` (Nooks Plus incognito, visitors for Nooks Plus) and `20261119040000_split_owl_plus.sql` (invite reward = free calls only; Nooks Plus is separate, via `credits.plus_until`) `20261119050000_plus_unlimited_calls.sql` (Nooks Plus includes unlimited calls) `20261119060000_five_star_minutes.sql` (5-star calls earn 5 minutes) `20261120010000_free_friend_calls.sql` (calls between friends are free) `20261120020000_hide_personal_details.sql` (private profile only hides city, bio and cover) `20261120030000_online_status.sql` (online and open-to-calls-since status) `20261120040000_opt_in_notes.sql` (authors choose whether a topic takes notes) `20261120050000_country.sql` (optional country flag) and `20261120060000_delete_chats.sql` (delete a chat for yourself).

### 3. Agora

1. Create a project at [console.agora.io](https://console.agora.io) with **App ID + Token** authentication.
2. Put the **App ID** in `.env` as `EXPO_PUBLIC_AGORA_APP_ID`.
3. Deploy the token function (the App Certificate must stay on the server):

```bash
npx supabase login
npx supabase link --project-ref YOUR-PROJECT-REF
npx supabase secrets set AGORA_APP_ID=your-app-id AGORA_APP_CERTIFICATE=your-app-certificate
npx supabase functions deploy agora-token
```

### 4. Ads (AdMob)

The app uses Google's **test ads** until you add your own:

1. Create an app in [AdMob](https://admob.google.com) for Android and one for iOS, and a **Rewarded** ad unit in each.
2. Put the two **app IDs** (`ca-app-pub-…~…`) in `app.json` under the `react-native-google-mobile-ads` plugin (`androidAppId`, `iosAppId`).
3. Put the two **rewarded ad unit IDs** (`ca-app-pub-…/…`) in `.env` as `EXPO_PUBLIC_ADMOB_REWARDED_ANDROID` and `EXPO_PUBLIC_ADMOB_REWARDED_IOS`, and add them to EAS environment variables for store builds.
4. Rebuild the app. Development builds always use test ads.

No ad is requested until the consent step has finished. The rewarded ad loads when the call minutes sheet opens; the after-call ad loads after a minute of talking. The rules are in `src/lib/adRules.ts` (`npm test`).

### 5. Push notifications

- **iOS**: nothing extra. EAS sets up the push key when it builds with your Apple account.
- **Android**: create a Firebase project, add an Android app with package `com.nooksowl.app`, download `google-services.json` to the project root and add `"googleServicesFile": "./google-services.json"` under `android` in `app.json`. Then upload the FCM V1 service account key with `npx eas-cli@latest credentials` (Android → Push Notifications). Rebuild.

### 6. Run it on your phone

Agora uses native code, so the app needs a **development build** (Expo Go won't work):

```bash
npx eas-cli@latest login
npx eas-cli@latest build --profile development --platform android
```

Install the build on your phone, then start the dev server:

```bash
npx expo start --dev-client
```

To test calls you need two accounts on two phones (or a phone and an emulator).

### 7. Nooks Plus subscriptions (RevenueCat)

Nooks Plus (unlimited calls, see who visited, incognito, gender and age filters, no ads) is sold as a monthly and a yearly subscription through Google Play and the App Store, managed by [RevenueCat](https://www.revenuecat.com). Until it's set up, the Nooks Plus screen says "coming soon".

1. **Stores.** Play Console: set up a payments profile, then Monetize → Subscriptions → create `nooks_plus` with two base plans, `monthly` and `yearly`. App Store Connect: sign the Paid Apps agreement (banking and tax), then create a subscription group "Nooks Plus" with `nooks_plus_monthly` and `nooks_plus_yearly`.
2. **RevenueCat.** Create a project with the Android app (`com.nooksowl.app`, upload a Play service account key) and the iOS app (App Store Connect API key). Add the products, an entitlement called **`plus`** containing them, and a default offering with **Monthly** and **Annual** packages.
3. **App keys.** Put the public SDK keys in `.env` and the EAS environment as `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY` and `EXPO_PUBLIC_REVENUECAT_IOS_KEY`.
4. **Server.** `supabase secrets set REVENUECAT_SECRET_KEY=sk_... REVENUECAT_WEBHOOK_AUTH=<long random string>` and `supabase functions deploy owl-plus --no-verify-jwt`.
5. **Webhook.** RevenueCat → Integrations → Webhooks: URL `https://<project>.supabase.co/functions/v1/owl-plus`, Authorization header = the same `REVENUECAT_WEBHOOK_AUTH` value.
6. Rebuild the app (the subscription SDK is native). App user IDs are Supabase user IDs, so Nooks Plus follows the account across phones.

**Prices (decided 20 Nov 2026):** India ₹399/month and ₹1,999/year (about ₹167/month, 58% off); elsewhere a base of $7.99/month and $39.99/year, converted by the stores. Offer a 3-day free trial on the yearly plan. The app shows whatever the stores charge, in local currency, and works out the yearly saving itself.

To give someone Nooks Plus by hand (testing, support): `update credits set plus_until = now() + interval '30 days' where user_id = '<id>';`

### 8. Gifts

1. Run `20261224010000_gifts.sql`.
2. Create the ten `gift_…` consumables (see `gift_types` in that file) in App Store Connect and Play Console, and add them to RevenueCat.
3. `supabase functions deploy send-gift --no-verify-jwt`. It uses the same `REVENUECAT_SECRET_KEY` as `owl-plus` and checks every purchase before the gift is created.

To add a gift: a row in `gift_types`, an entry in `src/lib/gifts.ts`, a picture in `assets/gifts` (`scripts/make-gifts.py`) and a store product.

## Store review essentials

- **Delete account**: Profile → Delete account. Deploy the function: `npx supabase functions deploy delete-account` (Verify JWT off; it checks the login itself).
- **Review login**: reviewers can't open a sign-in email, so create review accounts with a password (Supabase → Authentication → Users → Add user → Create new user, tick Auto Confirm). The Welcome screen has “Have a password? Sign in with it”.
- **Terms, Privacy, Support**: in the app under Profile → Help and account, and on the web from `docs/` (GitHub Pages). Edit `src/legal/content.json`, then run `npm run legal` to rebuild the web pages.

## Moderation

- **Word filter**: topics, comments, messages, nicknames, bios and request notes are checked against `public.banned_words` in the database. Add words in the Table Editor (lower case).
- **Moderators**: add yourself with `insert into public.admins (user_id) values ('<your user id>');` in the SQL Editor. Moderators get a notification for every new report and see **Moderation: review reports** in Profile, with Dismiss, Hide topic / Delete comment, and Suspend. Handle reports within 24 hours.
- **Ads consent**: the app asks for consent with Google's UMP message before starting ads. Create a GDPR message and an iOS IDFA explainer message in AdMob → Privacy & messaging.

## Project layout

```
src/app/            screens (Expo Router)
  (tabs)/           Topics, People (Discover + Requests), Inbox, Alerts, Profile
  topic/            new topic, comments
  chat/[id].tsx     chat with voice notes
  call/[id].tsx     voice call + after-call rating
src/components/     UI pieces, owl splash, call watcher, voice note player
src/lib/            Supabase client, data functions, auth, Agora hook
src/theme/          light and dark colours
supabase/           database schema and the Agora token function
```

## Checks

```bash
npx tsc --noEmit
npx expo lint
```
