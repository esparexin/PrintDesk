import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { HelpSupportView } from '../components/shop/HelpSupportSection';

describe('HelpSupportView', () => {
  it('renders loading, unpublished, error, and published contacts without fabricated defaults', () => {
    const loadingHtml = renderToStaticMarkup(
      createElement(HelpSupportView, { settings: null, loading: true, error: null }),
    );
    expect(loadingHtml).toContain('Loading support details...');

    const unpublishedHtml = renderToStaticMarkup(
      createElement(HelpSupportView, { settings: null, loading: false, error: null }),
    );
    expect(unpublishedHtml).toContain('Support contact details not published yet');
    expect(unpublishedHtml).not.toContain('support@printdesk');

    const errorHtml = renderToStaticMarkup(
      createElement(HelpSupportView, {
        settings: null,
        loading: false,
        error: 'Network unavailable',
      }),
    );
    expect(errorHtml).toContain('Network unavailable');

    const publishedHtml = renderToStaticMarkup(
      createElement(HelpSupportView, {
        loading: false,
        error: null,
        settings: {
          published: true,
          supportEmail: 'help@printdesk.example',
          supportPhone: '+91 90000 00001',
          supportHours: 'Mon-Sat, 9 AM - 6 PM IST',
          businessAddress: null,
          entityName: 'Palnadu.dev',
          jurisdiction: 'Andhra Pradesh, India',
          gstNote: null,
          refundPolicy: null,
          privacyPolicyBody: 'Privacy text',
          termsBody: 'Terms text',
          updatedAt: '2026-12-10T00:00:00.000Z',
        },
      }),
    );
    expect(publishedHtml).toContain('help@printdesk.example');
    expect(publishedHtml).toContain('mailto:help@printdesk.example');
    expect(publishedHtml).toContain('Mon-Sat, 9 AM - 6 PM IST');
    expect(publishedHtml).toContain('/contact');
    expect(publishedHtml).toContain('/faq');
    expect(publishedHtml).toContain('/privacy');
    expect(publishedHtml).toContain('/terms');
  });
});
