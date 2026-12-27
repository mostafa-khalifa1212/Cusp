import type { Metadata } from 'next'
import { Contact, Legal } from '@/components/Legal'
import { SITE } from '@/lib/config'

export const metadata: Metadata = { title: 'Privacy policy' }
export default function Privacy() {
  return (
    <Legal title="Privacy policy">
      <p>{SITE.name} is a free question practice site for {SITE.audience}. It is made and run by a student. This page says what it knows about you, who can see it, and how to have it deleted.</p>
      <h2>What we get when you sign in</h2>
      <p>You sign in with Google or Microsoft. They send us your name, your email address, an account number and, if you have one, a link to your profile picture. We never see your password, and we cannot read your email, files, contacts or calendar.</p>
      <h2>What we save while you use {SITE.name}</h2>
      <ul>
        <li>Your answers, whether they were right, and how long each one took</li>
        <li>Your practice sessions, the questions you flag, and the mistakes you report</li>
        <li>The study parties you create or join</li>
        <li>When you were last online</li>
        <li>Technical records of your sign-ins, such as IP address and browser type, which keep accounts secure</li>
      </ul>
      <h2>What we use it for</h2>
      <p>We use it to sign you in, show you your progress, run study parties, fix questions and keep the site working. We do not show ads, sell your information, or use the information from your Google account for anything else.</p>
      <h2>Who can see it</h2>
      <ul>
        <li><b>Other students</b> see your name and practice statistics only if you are in the same party.</li>
        <li><b>The admins of {SITE.name}</b> can see your name, email, practice statistics and when you were last online.</li>
        <li><b>The companies that run our systems</b> process it for us: Supabase stores the accounts and the database, and Vercel delivers the website. Their computers may be outside Egypt.</li>
      </ul>
      <p>We share it with nobody else, unless the law requires it.</p>
      <h2>Cookies</h2>
      <p>We use only the cookies that keep you signed in. There are no advertising or tracking cookies.</p>
      <h2>Keeping and deleting it</h2>
      <p>We keep your information while you have an account. To see it, correct it or have it deleted, write to <Contact /> from the email address you sign in with. We delete your account, your answers and any party you own within 30 days. You can change your name yourself on the Account page. You can also remove {SITE.name} from your Google or Microsoft account settings at any time, which stops future sign-ins but does not delete what is saved here.</p>
      <h2>Changes and questions</h2>
      <p>If this policy changes, we update this page and its date. For any question, write to <Contact />.</p>
    </Legal>
  )
}
