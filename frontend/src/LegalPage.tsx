import type { ReactNode } from 'react'

type LegalPageProps = {
  type: 'privacy' | 'terms'
}

type Section = {
  title: string
  content: ReactNode
}

const effectiveDate = 'August 31, 2026'

const privacySections: Section[] = [
  {
    title: '1. Information we collect',
    content: <>
      <p>We collect information you provide, such as your name, email address, account details, support messages, and billing information. Payment card details are processed by our payment provider and are not stored by Narrial.</p>
      <p>When you use Narrial, we may process content you upload or connect, including videos, images, captions, brand materials, social account identifiers, publishing instructions, and performance data. We also collect technical data such as device and browser type, IP address, log data, pages viewed, and cookie or similar identifiers.</p>
    </>,
  },
  {
    title: '2. How we use information',
    content: <p>We use information to provide, secure, and improve Narrial; authenticate users; analyze and generate content at your direction; publish to services you connect; measure content performance; process payments; provide support; communicate service updates; prevent abuse; and comply with legal obligations.</p>,
  },
  {
    title: '3. AI and your content',
    content: <p>Narrial may use automated systems to analyze the content and performance data you submit and to generate recommendations or new content. We process this material to provide the service and according to your settings and instructions. You remain responsible for reviewing generated output before publishing and for ensuring you have the rights needed to submit and use your content.</p>,
  },
  {
    title: '4. Connected services',
    content: <p>If you connect a third-party platform, such as Instagram, Facebook, TikTok, or YouTube, we receive and use information permitted by that platform and your selected permissions. You can revoke access through the third-party platform or your Narrial account. Those services process information under their own privacy policies.</p>,
  },
  {
    title: '5. How we share information',
    content: <p>We may share information with service providers that support hosting, authentication, analytics, payments, communications, customer support, and AI processing; with connected platforms when you direct us to publish or retrieve data; during a corporate transaction; or when required to protect rights, safety, and the integrity of the service or to comply with law. We do not sell your personal information.</p>,
  },
  {
    title: '6. Data retention and security',
    content: <p>We retain information for as long as needed to provide the service, meet legal and accounting requirements, resolve disputes, and enforce agreements. Retention periods vary by data type and account settings. We use reasonable administrative, technical, and organizational safeguards, but no online service can guarantee absolute security.</p>,
  },
  {
    title: '7. Your choices and rights',
    content: <p>You may update account information, disconnect linked platforms, manage browser cookies, or request access, correction, deletion, restriction, or export of personal information, where applicable. You may also object to certain processing or withdraw consent. Some information may be retained where required by law or for legitimate security and recordkeeping purposes.</p>,
  },
  {
    title: '8. Cookies and analytics',
    content: <p>We use essential cookies and similar technologies for authentication, security, and core functionality. We may also use analytics technologies to understand service performance and usage. You can control non-essential cookies through available consent tools or browser settings, although blocking essential cookies may affect the service.</p>,
  },
  {
    title: "9. Children's privacy",
    content: <p>Narrial is intended for business users and is not directed to children under 13, or the higher minimum age required in their jurisdiction. We do not knowingly collect personal information from children.</p>,
  },
  {
    title: '10. International data transfers',
    content: <p>Your information may be processed in countries other than where you live. Where required, we use appropriate safeguards for international transfers of personal information.</p>,
  },
  {
    title: '11. Changes to this policy',
    content: <p>We may update this Privacy Policy as Narrial evolves. We will post the revised policy with a new effective date and provide additional notice when required by law.</p>,
  },
  {
    title: '12. Contact us',
    content: <p>For privacy questions or requests, contact us at <a href="mailto:hello@narrial.com">hello@narrial.com</a>.</p>,
  },
]

const termsSections: Section[] = [
  {
    title: '1. Using Narrial',
    content: <p>You must be at least 18 years old and able to enter a binding agreement to use Narrial. If you use Narrial for an organization, you confirm that you are authorized to accept these Terms for that organization. You must provide accurate account information and keep your credentials secure.</p>,
  },
  {
    title: '2. Your content and permissions',
    content: <p>You retain ownership of content you submit. You grant Narrial a worldwide, non-exclusive license to host, copy, process, modify, display, and transmit that content only as needed to operate, secure, and improve the service and to carry out your instructions. You confirm that you have all rights and permissions needed for the content, data, music, trademarks, and accounts you connect.</p>,
  },
  {
    title: '3. Generated content',
    content: <p>Subject to applicable law and third-party rights, you may use output generated for you by Narrial. AI output may be inaccurate, incomplete, or similar to content generated for others. You are responsible for reviewing output, obtaining any required rights or approvals, and ensuring that published content complies with law and platform rules.</p>,
  },
  {
    title: '4. Connected platforms',
    content: <p>Narrial may let you connect and publish to third-party services. Your use of those services is governed by their terms and policies. We are not responsible for third-party services, their availability, or actions they take regarding your account or content.</p>,
  },
  {
    title: '5. Acceptable use',
    content: <p>You may not use Narrial to violate law or third-party rights; create or distribute unlawful, deceptive, abusive, or harmful material; impersonate others; distribute malware; interfere with the service; bypass security or usage limits; scrape or reverse engineer the service except where law permits; or use automated output to make high-impact decisions without appropriate human review.</p>,
  },
  {
    title: '6. Plans, billing, and taxes',
    content: <p>Paid plans are billed in advance at the price and interval shown at purchase. Unless stated otherwise, subscriptions renew automatically until canceled. You authorize us and our payment provider to charge applicable fees and taxes. Fees are non-refundable except where required by law or expressly stated at purchase.</p>,
  },
  {
    title: '7. Our service and intellectual property',
    content: <p>Narrial and its software, design, branding, and documentation are owned by Narrial or its licensors. These Terms grant you a limited, non-exclusive, non-transferable right to use the service during your subscription. We may update, add, or remove features and may establish reasonable usage limits.</p>,
  },
  {
    title: '8. Suspension and termination',
    content: <p>You may stop using Narrial or cancel your subscription at any time. We may suspend or terminate access if you materially breach these Terms, create risk or harm, fail to pay fees, or where required by law. After termination, your right to use the service ends. Provisions that by nature should survive will remain in effect.</p>,
  },
  {
    title: '9. Disclaimers',
    content: <p>To the fullest extent permitted by law, Narrial is provided “as is” and “as available.” We disclaim implied warranties, including merchantability, fitness for a particular purpose, non-infringement, and uninterrupted or error-free operation. We do not guarantee content performance, audience growth, platform availability, or the accuracy of AI output.</p>,
  },
  {
    title: '10. Limitation of liability',
    content: <p>To the fullest extent permitted by law, Narrial and its affiliates will not be liable for indirect, incidental, special, consequential, exemplary, or punitive damages, or loss of profits, data, goodwill, or business opportunity. Our total liability for claims relating to the service will not exceed the amount you paid Narrial in the 12 months before the event giving rise to the claim.</p>,
  },
  {
    title: '11. Indemnity',
    content: <p>You will defend and indemnify Narrial and its affiliates against claims, losses, and reasonable expenses arising from your content, your use of the service, your violation of these Terms, or your infringement of another person's rights, to the extent permitted by law.</p>,
  },
  {
    title: '12. Changes to these Terms',
    content: <p>We may update these Terms from time to time. We will post updated Terms with a new effective date and provide additional notice of material changes when required. Continuing to use Narrial after changes take effect means you accept the revised Terms.</p>,
  },
  {
    title: '13. General terms',
    content: <p>These Terms and any order or plan terms are the entire agreement about Narrial. You may not assign them without our consent; we may assign them as part of a reorganization, merger, or sale. If a provision is unenforceable, the remaining provisions stay in effect. Our failure to enforce a provision is not a waiver.</p>,
  },
  {
    title: '14. Contact us',
    content: <p>Questions about these Terms can be sent to <a href="mailto:hello@narrial.com">hello@narrial.com</a>.</p>,
  },
]

export function LegalPage({ type }: LegalPageProps) {
  const isPrivacy = type === 'privacy'
  const title = isPrivacy ? 'Privacy Policy' : 'Terms of Service'
  const sections = isPrivacy ? privacySections : termsSections

  return <div className="legal-page">
    <header className="legal-header">
      <a className="legal-brand" href="/" aria-label="Narrial home">
        <img src="/narrial-logo.png" alt="" />
        <span>Narrial</span>
      </a>
      <a className="legal-home-link" href="/">Back to home</a>
    </header>
    <main className="legal-main">
      <div className="legal-heading">
        <p>Legal</p>
        <h1>{title}</h1>
        <span>Effective {effectiveDate}</span>
      </div>
      <div className="legal-layout">
        <nav className="legal-switcher" aria-label="Legal documents">
          <a className={isPrivacy ? 'is-active' : ''} href="/?legal=privacy">Privacy Policy</a>
          <a className={!isPrivacy ? 'is-active' : ''} href="/?legal=terms">Terms of Service</a>
        </nav>
        <article className="legal-document">
          <p className="legal-intro">{isPrivacy
            ? 'This Privacy Policy explains how Narrial collects, uses, shares, and protects information when you use our websites, applications, and related services.'
            : 'These Terms of Service govern your access to and use of Narrial’s websites, applications, AI features, and related services. By using Narrial, you agree to these Terms.'}</p>
          {sections.map(section => <section key={section.title}>
            <h2>{section.title}</h2>
            {section.content}
          </section>)}
        </article>
      </div>
    </main>
    <footer className="legal-footer">
      <span>© 2026 Narrial</span>
      <div><a href="/?legal=privacy">Privacy</a><a href="/?legal=terms">Terms</a></div>
    </footer>
  </div>
}
