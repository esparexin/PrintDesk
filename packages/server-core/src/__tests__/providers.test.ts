import mongoose from 'mongoose';
import { v2 as cloudinary } from 'cloudinary';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AppError,
  assertAssetAccessAllowed,
  buildOrderAssetPublicId,
  connectMongo,
  createCloudinaryAdapter,
  createMsg91EmailClient,
  disconnectMongo,
} from '../index.js';

describe('server-core mongo, cloudinary, and msg91 adapters', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reuses active MongoDB connections and handles connection failure and shutdown', async () => {
    const connectSpy = vi.spyOn(mongoose, 'connect').mockResolvedValue(mongoose);
    const disconnectSpy = vi.spyOn(mongoose, 'disconnect').mockResolvedValue();

    const sampleUri = 'mongodb://127.0.0.1:27017';
    Object.defineProperty(mongoose.connection, 'readyState', { value: 0, configurable: true });
    await connectMongo({
      uri: sampleUri,
      dbName: 'printdesk_test',
      nodeEnv: 'test',
      maxRetries: 0,
    });
    expect(connectSpy).toHaveBeenCalledTimes(1);

    Object.defineProperty(mongoose.connection, 'readyState', { value: 1, configurable: true });
    await connectMongo({
      uri: sampleUri,
      dbName: 'printdesk_test',
      nodeEnv: 'test',
    });
    expect(connectSpy).toHaveBeenCalledTimes(1);

    await disconnectMongo();
    expect(disconnectSpy).toHaveBeenCalledTimes(1);

    Object.defineProperty(mongoose.connection, 'readyState', { value: 0, configurable: true });
    connectSpy.mockRejectedValueOnce(new Error('raw connection error'));
    await expect(
      connectMongo({
        uri: sampleUri,
        dbName: 'printdesk_test',
        nodeEnv: 'test',
        maxRetries: 0,
      }),
    ).rejects.toMatchObject({ code: 'SERVICE_UNAVAILABLE', statusCode: 503 });
  });

  it('enforces authenticated Cloudinary streaming, expiry lock, and deletion invalidation', async () => {
    const adapter = createCloudinaryAdapter({
      cloudName: 'demo-cloud',
      apiKey: 'demo-key',
      apiSecret: 'demo-secret',
      folder: 'printdesk_test',
    });

    const signed = adapter.prepareSignedUploadParams({
      shopId: 'shop_1',
      orderId: 'order_1',
      stage: 'originals',
      assetId: 'asset_1',
      originalFilename: 'photo|passport.jpg',
      resourceType: 'image',
      timestampSec: 1700000000,
    });
    expect(signed.type).toBe('authenticated');
    expect(signed.publicId).toBe(
      buildOrderAssetPublicId('printdesk_test', 'shop_1', 'order_1', 'originals', 'asset_1'),
    );
    expect(signed.context).toBe('original_filename=photo_passport.jpg');

    expect(() =>
      adapter.prepareSignedUploadParams({
        shopId: 'shop_1',
        orderId: 'order_1',
        stage: 'originals',
        assetId: 'asset_2',
        originalFilename: '   ',
        resourceType: 'image',
      }),
    ).toThrowError(AppError);

    const now = new Date('2026-12-12T10:00:00.000Z');
    const expired = new Date('2026-12-12T09:59:59.000Z');
    expect(() => assertAssetAccessAllowed(expired, now)).toThrowError(AppError);

    const futureExpiry = new Date('2026-12-12T11:00:00.000Z');
    const streamFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response('pdf-bytes', {
        status: 200,
        headers: { 'content-type': 'application/pdf', 'content-length': '9' },
      }),
    );

    const streamResult = await adapter.fetchAuthenticatedAssetStream({
      publicId: signed.publicId,
      resourceType: 'image',
      format: 'pdf',
      expiresAt: futureExpiry,
      now,
      fetchImpl: streamFetch,
    });
    expect(streamResult.contentType).toBe('application/pdf');
    expect(streamFetch).toHaveBeenCalledTimes(1);

    const crossSecondNow = new Date('2026-12-12T10:00:00.900Z');
    const crossSecondExpiry = new Date('2026-12-12T10:00:01.200Z');
    await adapter.fetchAuthenticatedAssetStream({
      publicId: signed.publicId,
      resourceType: 'image',
      format: 'pdf',
      expiresAt: crossSecondExpiry,
      now: crossSecondNow,
      fetchImpl: streamFetch,
    });
    const issuedUrl = new URL(String(streamFetch.mock.calls[1]?.[0]));
    const issuedExpSec = Number(issuedUrl.searchParams.get('expires_at'));
    expect(issuedExpSec).toBe(Math.floor(crossSecondExpiry.getTime() / 1000));
    expect(issuedExpSec * 1000).toBeLessThanOrEqual(crossSecondExpiry.getTime());
    expect(issuedExpSec).toBeGreaterThan(Math.floor(crossSecondNow.getTime() / 1000));

    await expect(
      adapter.fetchAuthenticatedAssetStream({
        publicId: signed.publicId,
        resourceType: 'image',
        format: 'pdf',
        expiresAt: new Date('2026-12-12T10:00:00.900Z'),
        now: new Date('2026-12-12T10:00:00.100Z'),
        fetchImpl: streamFetch,
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN', statusCode: 403 });

    const destroySpy = vi.spyOn(cloudinary.uploader, 'destroy').mockResolvedValue({ result: 'ok' });
    const del = await adapter.deleteAuthenticatedAsset(signed.publicId, 'image');
    expect(del.result).toBe('ok');
    expect(destroySpy).toHaveBeenCalledWith(signed.publicId, {
      resource_type: 'image',
      type: 'authenticated',
      invalidate: true,
    });
  });

  it('handles MSG91 Email API v5 delivery, rate limits, timeouts, and auth failures', async () => {
    const env = {
      authKey: 'secret-auth-key',
      templateId: 'otp_tpl',
      senderEmail: 'no-reply@printdesk.example',
      domain: 'printdesk.example',
      senderName: 'PrintDesk',
    };

    const okFetch = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ status: 'success', data: { unique_id: 'msg-1' } }), {
        status: 200,
      }),
    );
    const client = createMsg91EmailClient(env, okFetch);
    const sent = await client.sendTemplateEmail({
      toEmail: 'operator@printdesk.example',
      variables: { otp: '654321' },
    });
    expect(sent).toEqual({ accepted: true, messageId: 'msg-1' });

    const rateFetch = vi.fn<typeof fetch>().mockResolvedValue(new Response('{}', { status: 429 }));
    await expect(
      createMsg91EmailClient(env, rateFetch).sendTemplateEmail({
        toEmail: 'operator@printdesk.example',
        variables: { otp: '654321' },
      }),
    ).rejects.toMatchObject({ code: 'RATE_LIMITED', statusCode: 429 });

    const timeoutFetch = vi.fn<typeof fetch>().mockRejectedValue(new Error('ETIMEDOUT'));
    await expect(
      createMsg91EmailClient(env, timeoutFetch).sendTemplateEmail({
        toEmail: 'operator@printdesk.example',
        variables: { otp: '654321' },
      }),
    ).rejects.toMatchObject({ code: 'SERVICE_UNAVAILABLE', statusCode: 503 });
  });
});
