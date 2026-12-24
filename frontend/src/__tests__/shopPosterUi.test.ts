import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ShopDetailDto } from '@printdesk/contracts';
import { ShopPosterControls } from '../components/shop/ShopPosterControls';
import { ShopPosterPreview } from '../components/shop/ShopPosterPreview';
import { ShopQrCard } from '../components/shop/ShopQrCard';
import { BRANDING_ASSETS } from '../lib/branding';
import {
  getPosterPaperSpec,
  POSTER_COPY,
  POSTER_QR_QUIET_ZONE_MODULES,
  POSTER_THEMES,
} from '../lib/poster/posterConfig';
import { generateShopQrMatrix } from '../lib/qr';

const SAMPLE_SHOP: ShopDetailDto = {
  id: 'shop_1',
  name: 'Sri Lakshmi Xerox & Prints',
  slug: 'sri-lakshmi-prints',
  isActive: true,
  archivedAt: null,
  myRole: 'OWNER',
  members: [],
  createdAt: '2026-12-12T00:00:00.000Z',
};

describe('ShopQrCard and Telugu poster UI components', () => {
  it('preserves existing QR card downloads and exposes Customize Telugu Poster CTA', () => {
    const html = renderToStaticMarkup(createElement(ShopQrCard, { shop: SAMPLE_SHOP }));
    expect(html).toContain('/s/sri-lakshmi-prints');
    expect(html).toContain('Download PNG');
    expect(html).toContain('Download SVG');
    expect(html).toContain('Copy link');
    expect(html).toContain('Customize Telugu Poster');
  });

  it('renders all four poster themes with official palnadu.dev logo, 4-module quiet zone, and zero PrintDesk branding', async () => {
    const matrix = await generateShopQrMatrix('https://printdesk.palnadu.dev/s/sri-lakshmi-prints');
    const a4 = getPosterPaperSpec('a4');
    const expectedQuietViewBox = `0 0 ${matrix.size + POSTER_QR_QUIET_ZONE_MODULES * 2} ${matrix.size + POSTER_QR_QUIET_ZONE_MODULES * 2}`;

    for (const theme of POSTER_THEMES) {
      const html = renderToStaticMarkup(
        createElement(ShopPosterPreview, {
          shopName: SAMPLE_SHOP.name,
          qrMatrix: matrix,
          theme,
          paper: a4,
        }),
      );
      expect(html).toContain('Sri Lakshmi Xerox &amp; Prints');
      expect(html).toContain(POSTER_COPY.headline);
      expect(html).toContain(POSTER_COPY.subtitle);
      expect(html).toContain(POSTER_COPY.qrInstruction);
      expect(html).toContain(POSTER_COPY.noWhatsappText);
      expect(html).toContain(POSTER_COPY.noPhoneText);
      expect(html).toContain(POSTER_COPY.poweredBy);
      expect(html).toContain(BRANDING_ASSETS.palnaduLogoPng);
      expect(html).toContain(`viewBox="${expectedQuietViewBox}"`);
      expect(html).not.toMatch(/PrintDesk/i);
      if (theme.monochrome) {
        expect(html).toContain('grayscale');
      }
    }
  });

  it('renders accessible theme, paper size, and format controls with export dimensions summary', () => {
    const a5 = getPosterPaperSpec('a5');
    const html = renderToStaticMarkup(
      createElement(ShopPosterControls, {
        themeId: 'green-orange',
        paperSize: 'a5',
        format: 'png',
        activePaper: a5,
        disabled: false,
        error: null,
        notice: null,
        onSelectTheme: () => undefined,
        onSelectPaperSize: () => undefined,
        onSelectFormat: () => undefined,
      }),
    );
    expect(html).toContain('role="radiogroup"');
    expect(html).toContain('Blue &amp; Green');
    expect(html).toContain('Green &amp; Orange');
    expect(html).toContain('Purple &amp; Pink');
    expect(html).toContain('Black &amp; White');
    expect(html).toContain('A5 PNG · 1748 × 2480 px · 300 DPI');
  });
});
