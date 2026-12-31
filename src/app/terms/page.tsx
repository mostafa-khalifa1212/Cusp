import type { Metadata } from 'next'
import Link from 'next/link'
import { Contact, Legal } from '@/components/Legal'
import { SITE } from '@/lib/config'

export const metadata: Metadata = { title: 'Terms of service' }
export default function Terms() {
  return (
    <Legal title="Terms of service">
      <p>By using {SITE.name} you agree to these terms. If you do not agree, please do not use it.</p>
      <h2>What {SITE.name} is</h2>
      <p>{SITE.name} is a free study aid for {SITE.audience}, made by a student. It is not an official {SITE.university} University service, and the university does not run or endorse it.</p>
      <h2>Questions can be wrong</h2>
      <p>The questions are written for practice, some of them with the help of AI. They may contain mistakes, and they do not predict what an exam will ask. When a question disagrees with your lectures, follow your lectures and use “Report a mistake”. Nothing here is medical or dental advice for treating patients.</p>
      <h2>Your account</h2>
      <ul>
        <li>Use your own account and keep it to yourself.</li>
        <li>Use a name that is not offensive and does not pretend to be someone else.</li>
        <li>You can stop using {SITE.name} at any time and delete your account on the Account page.</li>
      </ul>
      <h2>Fair use</h2>
      <p>Please do not try to break into the site, get around its limits, open other people’s accounts, copy the questions in bulk, or sell them. Be kind in party messages. We may ban an account that breaks these rules for some days, or delete it and keep it from joining again.</p>
      <h2>Content</h2>
      <p>The questions and the design belong to the people who made them. You may use them for your own study. If you believe something here uses your work without permission, tell us and we will look into it.</p>
      <h2>No guarantees</h2>
      <p>{SITE.name} is provided as it is. It may change, lose data, go offline or close. As far as the law allows, we are not responsible for any loss that comes from using it, including exam results.</p>
      <h2>Privacy, changes and contact</h2>
      <p>The <Link className="link" href="/privacy">privacy policy</Link> explains what we save about you. If these terms change, we update this page and its date. The laws of Egypt apply. For any question, write to <Contact />.</p>
    </Legal>
  )
}
