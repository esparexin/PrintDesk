import { describe, expect, it } from 'vitest';
import {
  isDirectBrowserPreviewSupported,
  isOrderFileDownloadAuthorized,
  isOrderFileEditable,
  isOrderFileEligibleForPrint,
  isOrderFileNativePrintable,
  isOrderFileOpenable,
  resolveOrderFileCapabilities,
  sanitizeDownloadFilename,
} from '../index.js';

describe('PrintDesk Phase 08 print contracts', () => {
  it('enforces clean/unexpired gating and browser preview codec boundaries', () => {
    expect(
      isOrderFileEligibleForPrint({ mimeType: 'application/pdf', scanStatus: 'VALIDATED' }, false),
    ).toBe(true);
    expect(
      isOrderFileEligibleForPrint({ mimeType: 'application/pdf', scanStatus: 'VALIDATED' }, true),
    ).toBe(false);
    expect(
      isOrderFileEligibleForPrint({ mimeType: 'application/pdf', scanStatus: 'CLEAN' }, false),
    ).toBe(true);
    expect(
      isOrderFileEligibleForPrint({ mimeType: 'application/pdf', scanStatus: 'CLEAN' }, true),
    ).toBe(false);
    expect(
      isOrderFileEligibleForPrint({ mimeType: 'image/png', scanStatus: 'PENDING_SCAN' }, false),
    ).toBe(false);
    expect(
      isOrderFileEligibleForPrint({ mimeType: 'image/png', scanStatus: 'INFECTED' }, false),
    ).toBe(false);
    expect(isDirectBrowserPreviewSupported('application/pdf')).toBe(true);
    expect(isDirectBrowserPreviewSupported('image/png')).toBe(true);
    expect(isDirectBrowserPreviewSupported('image/tiff')).toBe(false);
    expect(isDirectBrowserPreviewSupported('image/heic')).toBe(false);

    expect(
      isOrderFileNativePrintable({ mimeType: 'application/pdf', scanStatus: 'VALIDATED' }, false),
    ).toBe(true);
    expect(isOrderFileNativePrintable({ mimeType: 'image/webp', scanStatus: 'CLEAN' }, false)).toBe(
      true,
    );
    expect(isOrderFileNativePrintable({ mimeType: 'image/heic', scanStatus: 'CLEAN' }, false)).toBe(
      false,
    );
    expect(
      isOrderFileNativePrintable({ mimeType: 'application/pdf', scanStatus: 'CLEAN' }, true),
    ).toBe(false);
    expect(
      isOrderFileNativePrintable({ mimeType: 'image/png', scanStatus: 'PENDING_SCAN' }, false),
    ).toBe(false);
  });

  it('enforces canonical download authorization and filename sanitization', () => {
    const future = new Date(Date.now() + 60_000).toISOString();
    const past = new Date(Date.now() - 1_000).toISOString();
    const ownerActor = { isActiveUser: true, hasActiveMembership: true, role: 'OWNER' as const };
    const operatorActor = {
      isActiveUser: true,
      hasActiveMembership: true,
      role: 'OPERATOR' as const,
    };

    for (const actor of [ownerActor, operatorActor]) {
      expect(
        isOrderFileDownloadAuthorized({
          order: { downloadAuthorized: true, expiresAt: future, storageCleanupStatus: 'NONE' },
          file: { scanStatus: 'VALIDATED', deletedAt: null },
          actor,
        }),
      ).toBe(true);
    }

    const deniedCases = [
      {
        order: { downloadAuthorized: false, expiresAt: future },
        file: { scanStatus: 'VALIDATED' as const },
        actor: ownerActor,
      },
      {
        order: { expiresAt: future },
        file: { scanStatus: 'VALIDATED' as const },
        actor: ownerActor,
      },
      {
        order: { downloadAuthorized: true, expiresAt: past },
        file: { scanStatus: 'VALIDATED' as const },
        actor: ownerActor,
      },
      {
        order: {
          downloadAuthorized: true,
          expiresAt: future,
          storageCleanupStatus: 'VERIFIED' as const,
        },
        file: { scanStatus: 'VALIDATED' as const },
        actor: ownerActor,
      },
      {
        order: { downloadAuthorized: true, expiresAt: future },
        file: { scanStatus: 'PENDING_SCAN' as const },
        actor: ownerActor,
      },
      {
        order: { downloadAuthorized: true, expiresAt: future },
        file: { scanStatus: 'VALIDATED' as const, deletedAt: new Date() },
        actor: ownerActor,
      },
      {
        order: { downloadAuthorized: true, expiresAt: future },
        file: { scanStatus: 'VALIDATED' as const },
        actor: { isActiveUser: true, hasActiveMembership: false, role: 'OPERATOR' as const },
      },
      {
        order: { downloadAuthorized: true, expiresAt: future },
        file: { scanStatus: 'VALIDATED' as const },
        actor: { isActiveUser: false, hasActiveMembership: true, role: 'OWNER' as const },
      },
    ];
    for (const c of deniedCases) {
      expect(isOrderFileDownloadAuthorized(c)).toBe(false);
    }

    expect(sanitizeDownloadFilename('../../secret/passport.pdf')).toBe('passport.pdf');
    expect(sanitizeDownloadFilename('C:\\Users\\test\\doc\r\nname";.jpg')).toBe('doc__name__.jpg');
    expect(sanitizeDownloadFilename('...')).toBe('document');
  });

  it('resolves unified Open, Edit, Download, and Print file capabilities across formats, state, and roles', () => {
    const nowMs = Date.UTC(2026, 11, 14, 12, 0, 0);
    const future = new Date(nowMs + 60_000).toISOString();
    const past = new Date(nowMs - 1_000).toISOString();
    const actor = { isActiveUser: true, hasActiveMembership: true, role: 'OPERATOR' as const };

    expect(isOrderFileEditable({ mimeType: 'image/jpeg', scanStatus: 'CLEAN' }, false)).toBe(true);
    expect(isOrderFileEditable({ mimeType: 'application/pdf', scanStatus: 'CLEAN' }, false)).toBe(
      false,
    );
    expect(isOrderFileEditable({ mimeType: 'image/heic', scanStatus: 'CLEAN' }, false)).toBe(false);
    expect(isOrderFileEditable({ mimeType: 'image/tiff', scanStatus: 'CLEAN' }, false)).toBe(false);
    expect(
      isOrderFileOpenable({ mimeType: 'application/pdf', scanStatus: 'VALIDATED' }, false),
    ).toBe(true);
    expect(isOrderFileOpenable({ mimeType: 'image/heic', scanStatus: 'CLEAN' }, false)).toBe(false);

    // Editable image with download consent
    expect(
      resolveOrderFileCapabilities({
        order: { downloadAuthorized: true, expiresAt: future, storageCleanupStatus: 'NONE' },
        file: { mimeType: 'image/png', scanStatus: 'CLEAN' },
        actor,
        nowMs,
      }),
    ).toEqual({ canOpen: true, canEdit: true, canDownload: true, canPrint: true });

    // PDF without download consent: Open & Print only
    expect(
      resolveOrderFileCapabilities({
        order: { downloadAuthorized: false, expiresAt: future, storageCleanupStatus: 'NONE' },
        file: { mimeType: 'application/pdf', scanStatus: 'VALIDATED' },
        actor,
        nowMs,
      }),
    ).toEqual({ canOpen: true, canEdit: false, canDownload: false, canPrint: true });

    // HEIC with download consent: Download only
    expect(
      resolveOrderFileCapabilities({
        order: { downloadAuthorized: true, expiresAt: future, storageCleanupStatus: 'NONE' },
        file: { mimeType: 'image/heic', scanStatus: 'CLEAN' },
        actor,
        nowMs,
      }),
    ).toEqual({ canOpen: false, canEdit: false, canDownload: true, canPrint: false });

    // Expired, cleaned/deleted, pending scan, or revoked membership: all false
    for (const denied of [
      {
        order: { downloadAuthorized: true, expiresAt: past, storageCleanupStatus: 'NONE' as const },
        file: { mimeType: 'image/jpeg' as const, scanStatus: 'CLEAN' as const },
        actor,
      },
      {
        order: {
          downloadAuthorized: true,
          expiresAt: future,
          storageCleanupStatus: 'VERIFIED' as const,
        },
        file: { mimeType: 'image/jpeg' as const, scanStatus: 'CLEAN' as const },
        actor,
      },
      {
        order: {
          downloadAuthorized: true,
          expiresAt: future,
          storageCleanupStatus: 'NONE' as const,
        },
        file: {
          mimeType: 'image/jpeg' as const,
          scanStatus: 'CLEAN' as const,
          deletedAt: new Date(nowMs),
        },
        actor,
      },
      {
        order: {
          downloadAuthorized: true,
          expiresAt: future,
          storageCleanupStatus: 'NONE' as const,
        },
        file: { mimeType: 'image/jpeg' as const, scanStatus: 'PENDING_SCAN' as const },
        actor,
      },
      {
        order: {
          downloadAuthorized: true,
          expiresAt: future,
          storageCleanupStatus: 'NONE' as const,
        },
        file: { mimeType: 'image/jpeg' as const, scanStatus: 'CLEAN' as const },
        actor: { isActiveUser: true, hasActiveMembership: false, role: 'OPERATOR' as const },
      },
    ]) {
      expect(resolveOrderFileCapabilities({ ...denied, nowMs })).toEqual({
        canOpen: false,
        canEdit: false,
        canDownload: false,
        canPrint: false,
      });
    }
  });
});
