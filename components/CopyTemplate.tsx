import { useState } from 'react';
import { recordAction } from './ActionLink';
import styles from '../styles/CopyTemplate.module.css';

const templates = {
  general: `Subject: <SUBJECT>\n\nHi <NAME>,\n\nMy name is <YOUR NAME>, and I'm reaching out to ask <YOUR REQUEST IN ONE SENTENCE>.\n\nI was especially interested in <their paper/project>. <1 sentence showing you read it + why it connects to your interests>.\n\nA bit about me: <1 sentence: who you are + current status>. I've worked on <1 or 2 relevant projects/internships>, and I'm interested in <interest area>.\n\nIf you're open to it, would you have 15 to 20 minutes for a quick chat next week? I'm available <2 or 3 windows or a general range>.\n\nI've attached my resume/CV for context.\n\nThank you,\n<YOUR NAME>`,
  professor: `Subject: Prospective PhD student: <research area>, <entry year>\n\nDear Professor <LAST NAME>,\n\nI'm <NAME>, a <current role> at <INSTITUTION>. Are you considering new PhD students for <ENTRY YEAR>?\n\nI read your paper on <TOPIC>, and I was particularly interested in <SPECIFIC METHOD OR FINDING>. My work on <YOUR PROJECT> involved <RELEVANT SKILL>, and I'd like to explore <RELATED RESEARCH QUESTION>.\n\nI've attached my CV. If my interests fit your lab, could you let me know which program or application route I should use?\n\nThank you,\n<NAME>`,
  internship: `Subject: <TERM> internship inquiry: <TEAM OR RESEARCH AREA>\n\nHi <NAME>,\n\nI'm a <YEAR / DEGREE> student at <SCHOOL> interested in internship opportunities with <TEAM> during <DATES>.\n\nYour project on <SPECIFIC TOPIC> connects to my experience building <RELEVANT PROJECT>. I used <SKILL OR TOOL> to <WHAT YOU ACTUALLY DID>.\n\nIs your team recruiting interns for that period, and is there a preferred application process? I've attached my resume and included <RELEVANT PROJECT LINK>.\n\nThank you,\n<NAME>`,
  mentorship: `Subject: Advice on moving from <CURRENT FIELD> into <TARGET FIELD>\n\nHi <NAME>,\n\nI'm <NAME>, currently <BRIEF BACKGROUND>. I found your <TALK / ARTICLE / PROJECT> while learning about <FIELD>.\n\nYour experience with <SPECIFIC TRANSITION OR PROJECT> is relevant to a decision I'm making: <YOUR QUESTION>.\n\nWould you be open to answering that question by email, or to a brief conversation if easier? I appreciate your time.\n\nThank you,\n<NAME>`,
  followup: `Subject: Re: <SAME SUBJECT>\n\nHi <NAME>,\n\nJust following up on the note below in case it got buried. I'd still love to ask <your request>.\n\nThanks again,\n<YOUR NAME>`,
} as const;

type TemplateId = keyof typeof templates;

export default function CopyTemplate({ id }: { id: TemplateId }) {
  const [copied, setCopied] = useState(false);
  const [status, setStatus] = useState('');
  const text = templates[id];

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setStatus(
        'Template copied. Personalize every placeholder before sending.'
      );
      recordAction('cold_email_template_copy', id);
    } catch {
      setCopied(false);
      setStatus(
        'Copy was blocked. Select the text above and copy it manually.'
      );
    }
  }

  return (
    <section className={styles.template} aria-label="Copy-ready email template">
      <div className={styles.toolbar}>
        <span>Copy-ready template</span>
        <button type="button" onClick={copy}>
          {copied ? 'Copied' : 'Copy template'}
        </button>
      </div>
      <pre className={styles.preview}>
        <code>{text}</code>
      </pre>
      <p className={styles.status} aria-live="polite">
        {status}
      </p>
    </section>
  );
}
