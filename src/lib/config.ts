/** Everything that names the university lives here (and in the app_settings table). */
export const SITE = {
  name: 'Cusp',
  university: 'Ain Shams',
  audience: 'second-year dentistry at Ain Shams',
  domain: 'dent.asu.edu.eg',
  /** Turn on once the faculty's IT has approved Microsoft sign-in. Until then the login page recommends Google. */
  microsoftReady: false,
  subjects: ['Pharmacology', 'Dental biomaterials', 'Dentition', 'General microbiology', 'General pathology'],
  /** The countdown on Home. Names match the subjects, days are YYYY-MM-DD. Past exams hide themselves. */
  examsTitle: 'Mid-year exams',
  exams: [
    { subject: 'General microbiology', day: '2027-01-07' },
    { subject: 'Pharmacology', day: '2027-01-13' },
    { subject: 'Dental biomaterials', day: '2027-01-16' },
    { subject: 'General pathology', day: '2027-01-18' },
  ],
}
