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
        <li>The class you choose and, if you tell us, which subjects you have to pass again</li>
        <li>Your answers, whether they were right, and how long each one took</li>
        <li>Your practice sessions, the questions you flag, and the mistakes you report</li>
        <li>The study parties you create or join, and the messages you write in them</li>
        <li>If you turn notifications on, an address your browser gives us for sending them to that device</li>
        <li>When something on the site breaks for you: the error, the page and your browser type. It is not saved with your name.</li>
        <li>When you were last online</li>
        <li>Technical records of your sign-ins, such as IP address and browser type, which keep accounts secure</li>
      </ul>
      <h2>What we use it for</h2>
      <p>We use it to sign you in, show you your progress, run study parties, fix questions and keep the site working. We do not show ads, sell your information, or use the information from your Google account for anything else.</p>
      <h2>Who can see it</h2>
      <ul>
        <li><b>Other students</b> see your name and practice statistics if you are in the same party. Everyone in a party can read its messages. If you are in the top 3 of the weekly board, every student sees your number of correct answers and your percentage, with a nickname or your real name. You choose which, and it is a nickname until you do. People in your parties also see your real name and numbers there, so they may guess whose nickname it is.</li>
        <li><b>The admins of {SITE.name}</b> can see your name, email, class, practice statistics, which questions you answered and how, and when you were last online. The owner of the site can also see which parties exist and who is in them. The site has no page where they can read party messages. The person who runs the database could, and would only do so if a message was reported to us or the law requires it.</li>
        <li><b>The companies that run our systems</b> process it for us: Supabase stores the accounts and the database, and Vercel delivers the website. Google sends our admins their alert emails, which can include the text of a mistake you report. It also sends party members an email when someone writes while they are away. That email has the sender’s name and the party’s name, not the message, and you can turn it off. If you turn notifications on, your browser’s maker (Google, Apple, Mozilla or Microsoft) delivers them. Their computers may be outside Egypt.</li>
      </ul>
      <p>We share it with nobody else, unless the law requires it.</p>
      <h2>Cookies</h2>
      <p>We use only the cookies that keep you signed in. There are no advertising or tracking cookies. The video on our first page comes from YouTube, and nothing is loaded from there until you press play. After that, YouTube’s own privacy policy applies to it.</p>
      <h2>Keeping and deleting it</h2>
      <p>We keep your information while you have an account. You can change your name and delete your account yourself on the Account page. Deleting removes your answers and messages at once, and a party you own passes to its next member. If an admin deletes an account for breaking the rules, we keep its name, email, Google or Microsoft account number and the reason, only to stop it from joining again. To see what we have or to correct it, write to <Contact /> from the email address you sign in with. You can also remove {SITE.name} from your Google or Microsoft account settings at any time, which stops future sign-ins but does not delete what is saved here.</p>
      <h2>Changes and questions</h2>
      <p>If this policy changes, we update this page and its date. For any question, write to <Contact />.</p>
    </Legal>
  )
}
