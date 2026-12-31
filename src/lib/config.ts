/** Everything that names the university lives here (and in the app_settings table). */
export const SITE = {
  name: 'Cusp',
  university: 'Ain Shams',
  audience: 'dentistry students at Ain Shams',
  domain: 'dent.asu.edu.eg',
  /** Turn on once the faculty's IT has approved Microsoft sign-in. Until then the login page recommends Google. */
  microsoftReady: false,
  subjects: ['Pharmacology', 'Dental biomaterials', 'Dentition', 'General microbiology', 'General pathology'],
  /** YouTube links of the showcase video, shown on the first page. A language without a link is left out. */
  videos: { ar: 'https://youtu.be/PaDZWkKmjnA', en: '' },
  /** Shown on Home only until migration 0003 has run. After that, admins edit the dates under Subjects. */
  exams: [
    { subject: 'General microbiology', day: '2027-01-07' },
    { subject: 'Pharmacology', day: '2027-01-13' },
    { subject: 'Dental biomaterials', day: '2027-01-16' },
    { subject: 'General pathology', day: '2027-01-18' },
  ],
}
