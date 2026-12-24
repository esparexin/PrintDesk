import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FILE_EXPIRY_HOURS_OPTIONS, FILE_UPLOAD_POLICY } from '@printdesk/contracts';
import { HomeLandingSections } from '../components/marketing/HomeLandingSections';
import { MobileNavDrawer } from '../components/marketing/MobileNavDrawer';
import { HERO_SLIDE_TITLES } from '../components/marketing/HeroSliderSlides';

describe('Homepage storytelling UI, slider, and mobile drawer', () => {
  it('renders compact hero slider, 2-col mobile benefits, interactive workflow, before-after, and workspace tabs', () => {
    const html = renderToStaticMarkup(createElement(HomeLandingSections));

    expect(html).toContain('Scan. Send. Print.');
    expect(html).toContain('aria-roledescription="carousel"');
    expect(html).toContain('Swipe →');
    for (const title of HERO_SLIDE_TITLES) {
      expect(html).toContain(title.replace(/&/g, '&amp;'));
    }

    expect(html).toContain(`Send up to ${FILE_UPLOAD_POLICY.maxFilesPerOrder} PDFs or photos`);
    expect(html).toContain(
      `${FILE_EXPIRY_HOURS_OPTIONS[0]}h to ${FILE_EXPIRY_HOURS_OPTIONS[FILE_EXPIRY_HOURS_OPTIONS.length - 1]}h`,
    );
    expect(html).toContain('grid-cols-2');
    expect(html).toContain('role="tablist"');
    expect(html).toContain('QR Upload');
    expect(html).toContain('Live Queue');
    expect(html).toContain('PDF Print');
    expect(html).toContain('Photo Editor');
    expect(html).not.toContain('Set up your counter QR in minutes');
  });

  it('keeps mobile header free of Register Free beside the hamburger menu when closed', () => {
    const closedHtml = renderToStaticMarkup(
      createElement(MobileNavDrawer, { authenticated: false }),
    );
    expect(closedHtml).toContain('aria-label="Open navigation menu"');
    expect(closedHtml).not.toContain('Register Free');
    expect(closedHtml).not.toContain('Login');
  });
});
