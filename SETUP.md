# Putting Cusp online

Do these in order. Keep a note open for the values you copy.

## 1. Supabase

1. Create a project at supabase.com. The Frankfurt region is a good choice for Egypt. `vercel.json` runs the site there too (`fra1`); if your project is in another region, change it to the nearest one, because pages are slow when the site and its database are far apart.
2. Open **SQL Editor**, paste all of `supabase/migrations/0001_cusp.sql`, and run it once. Then do the same with each later file in that folder, in number order.
3. Make yourself the owner **before you first sign in**. Run this with your own emails, in lower case:

   ```sql
   insert into public.access_list (email, role) values
     ('you@dent.asu.edu.eg', 'owner'),
     ('you@gmail.com', 'owner');
   ```

   Each email becomes its own account, with its own statistics.
4. In **Project Settings > API keys**, copy the project URL and the publishable key.
5. In **Authentication > Sign In / Providers**, turn the **Email** provider **off**.

Your callback address, needed twice below, is `https://YOUR-PROJECT.supabase.co/auth/v1/callback`.

## 2. Microsoft sign-in (students)

1. Find the faculty's tenant ID: open
   `https://login.microsoftonline.com/dent.asu.edu.eg/v2.0/.well-known/openid-configuration`
   and copy the long ID that appears in `issuer`.
2. At entra.microsoft.com go to **App registrations > New registration**. If your faculty account is not allowed to, use a directory of your own (a free Azure account creates one).
   - Supported account types: accounts in **any organizational directory**
   - Redirect URI: type **Web**, with the callback address above
3. Copy the **Application (client) ID**. Under **Certificates & secrets**, create a client secret and copy its **Value**. Note when it expires: sign-in stops working that day unless you replace it.
4. Under **Token configuration**, add the optional **ID** claim `email`.
5. In Supabase, open the **Azure** provider, turn it on, and enter the client ID, the secret, and this **Azure Tenant URL**:
   `https://login.microsoftonline.com/THE-TENANT-ID`

> **Do not skip the tenant URL or use `common`.** It is what guarantees that an `@dent.asu.edu.eg` address really comes from the faculty. Without it, someone could set up their own Microsoft directory and claim any address, including yours.

**If students see "Need admin approval"**, the university blocks outside apps. The faculty's IT department has to approve Cusp once, for everyone. Test with one classmate before announcing it.

## 3. Google sign-in

1. At console.cloud.google.com, set up the OAuth consent screen (External) and **publish** it. Homepage: `https://YOUR-SITE`. Privacy policy: `https://YOUR-SITE/privacy`. Terms: `https://YOUR-SITE/terms`. Leave the logo empty to publish at once; adding one (`public/logo.png`) makes Google review the app first. While it is in testing, only the test users you list can sign in.
2. Create an **OAuth client ID** of type Web application, with the callback address above as an authorised redirect URI.
3. In Supabase, turn on the **Google** provider with that client ID and secret.

Anyone with a Google account can join as a student. Only accounts in `access_list` can open the admin pages. To stop new Google sign-ups later, run `update public.app_settings set google_open = false;`. People who already joined stay.

When the faculty approves Microsoft sign-in, set `microsoftReady` to `true` in `src/lib/config.ts`.

## 4. Vercel

1. Import this repository at vercel.com.
2. Add two environment variables: `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
3. Optionally add `NEXT_PUBLIC_CONTACT_EMAIL`, the address shown on the privacy and terms pages.
4. Deploy, and copy the site's address.

## 5. Connect the two

In Supabase, **Authentication > URL Configuration**:

- Site URL: `https://YOUR-SITE`
- Redirect URLs: add `https://YOUR-SITE/auth/callback**`

Sign in. You should see **Admin** in the menu.

## 6. Notifications and alert emails (optional)

Everything else works without this part. Add these in Vercel under **Settings > Environment Variables**, then redeploy. All three are secret: never write them in a file, a chat or the repository.

| Name | What it does | Where it comes from |
|---|---|---|
| `SUPABASE_SECRET_KEY` | Notifications, evening reminders, and knowing whom to alert | Supabase, **Project Settings > API keys**, a **secret** key |
| `GMAIL_USER` | The Gmail address that sends the alerts | A Gmail account made for this is best |
| `GMAIL_APP_PASSWORD` | Lets the site send from it | Turn on 2-Step Verification for that Gmail account, then make a password at myaccount.google.com/apppasswords |

Admins get an email when a student reports a question. The owner also gets one for each new error on the site; the same error is sent once a day at most. Students never get email, only notifications they turn on themselves under **Account**. On an iPhone, Cusp has to be on the home screen first.

`vercel.json` runs the evening reminders once a day, between 6 and 7 pm in winter and 7 and 8 pm in summer, Cairo time.

## 7. Backups

Supabase's free plan keeps no backups you can download. In **Admin > Questions**, choose a subject and press **Download all of ...**: the file holds every question and can be imported again. Pictures stay in Supabase. Students' answers are not in the file; a paid Supabase plan backs those up every day.
