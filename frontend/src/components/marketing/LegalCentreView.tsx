import type { PublicSiteLegalDto } from '@printdesk/contracts';
import { buildGrievanceOfficerRows, buildPublicContactRows } from '../../lib/site/siteLegalFields';
import { GRIEVANCE_SLA_DISCLOSURES } from '../../lib/site/siteLegalTemplates';
import { Panel } from '../ui/Panel';
import { LegalContactGrid, LegalMetaHeader, LegalParagraphList } from './LegalContentBlocks';

/** Consolidated Indian Legal Centre rendering all published policies, Grievance SLAs, and Telugu summary. */
export function LegalCentreView({ settings }: { settings: PublicSiteLegalDto }) {
  const contactRows = buildPublicContactRows(settings);
  const grievanceRows = buildGrievanceOfficerRows(settings);
  const sections = [
    {
      id: 'privacy-policy',
      title: 'Privacy Policy & Data Protection',
      body: settings.privacyPolicyBody,
    },
    { id: 'terms', title: 'Terms, Acceptable Use & IP Policy', body: settings.termsBody },
    {
      id: 'file-protection',
      title: 'Customer File Protection & Browser Limitations',
      body: settings.customerFileProtectionBody,
    },
    {
      id: 'shop-agreement',
      title: 'Shop Owner & Staff Confidentiality Agreement',
      body: settings.shopOperatorAgreementBody,
    },
    {
      id: 'telugu-summary',
      title: 'తెలుగు సారాంశం (Telugu Summary Notice — English Controlling)',
      body: settings.teluguSummaryBody,
    },
  ].filter((sec) => Boolean(sec.body));

  return (
    <div className="flex flex-col gap-4">
      <Panel className="flex flex-col gap-3">
        <LegalMetaHeader settings={settings} />
        <nav aria-label="Legal sections" className="flex flex-wrap gap-2 text-xs">
          {sections.map((sec) => (
            <a
              key={sec.id}
              href={`#${sec.id}`}
              className="rounded-md border border-[var(--color-border-subtle)] px-2.5 py-1.5 font-medium text-[var(--color-text-primary)] hover:border-[var(--color-accent)] hover:text-[var(--color-accent)]"
            >
              {sec.title}
            </a>
          ))}
          <a
            href="#grievance-redressal"
            className="rounded-md border border-[var(--color-border-subtle)] px-2.5 py-1.5 font-medium text-[var(--color-text-primary)] hover:border-[var(--color-accent)] hover:text-[var(--color-accent)]"
          >
            Grievance Officer &amp; SLAs
          </a>
        </nav>
      </Panel>

      {(settings.gstNote || settings.refundPolicy) && (
        <Panel className="flex flex-col gap-2">
          <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
            Subscription Billing, GST &amp; Refund Policy
          </h2>
          {settings.gstNote && (
            <p className="text-sm text-[var(--color-text-secondary)]">{settings.gstNote}</p>
          )}
          {settings.refundPolicy && (
            <p className="text-sm whitespace-pre-line text-[var(--color-text-secondary)]">
              {settings.refundPolicy}
            </p>
          )}
        </Panel>
      )}

      {sections.map((sec) => (
        <Panel key={sec.id} className="flex flex-col gap-3">
          <h2 id={sec.id} className="text-base font-semibold text-[var(--color-text-primary)]">
            {sec.title}
          </h2>
          <LegalParagraphList body={sec.body} />
        </Panel>
      ))}

      <Panel className="flex flex-col gap-4">
        <h2
          id="grievance-redressal"
          className="text-base font-semibold text-[var(--color-text-primary)]"
        >
          Grievance Officer, Incident Reporting &amp; Contact
        </h2>
        {grievanceRows.length > 0 && <LegalContactGrid rows={grievanceRows} />}
        {contactRows.length > 0 && <LegalContactGrid rows={contactRows} />}
        <ul className="list-disc space-y-1 pl-5 text-xs text-[var(--color-text-secondary)]">
          {GRIEVANCE_SLA_DISCLOSURES.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}
