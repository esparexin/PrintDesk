import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { computeOrderExpiryFromCompletion } from '../packages/contracts/dist/index.js';
import {
  CleanupJobModel,
  connectMongo,
  createMongoOrderPersistence,
  disconnectMongo,
  hashOpaqueToken,
  OrderEventModel,
  OrderFileModel,
  OrderModel,
  ShopCounterModel,
  UploadSessionModel,
} from '../packages/server-core/dist/index.js';

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      srv.close(() => resolve(typeof addr === 'object' && addr ? addr.port : 0));
    });
    srv.on('error', reject);
  });
}

async function waitForPort(port) {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    const ok = await new Promise((resolve) => {
      const s = net.connect(port, '127.0.0.1');
      s.on('connect', () => {
        s.destroy();
        resolve(true);
      });
      s.on('error', () => resolve(false));
    });
    if (ok) return;
    await delay(150);
  }
  throw new Error(`mongod failed to listen on port ${port}`);
}

const makeFileSpec = (assetId, uploadId, stagingKey, eTag, versionId) => ({
  assetId,
  uploadId,
  originalFilename: 'photo.jpg',
  extension: 'jpg',
  mimeType: 'image/jpeg',
  sizeBytes: 1024,
  stagingKey,
  eTag,
  versionId,
});

const mongodBin = execFileSync('which', ['mongod'], { encoding: 'utf8' }).trim();
const port = await getFreePort();
const dbDir = fs.mkdtempSync(path.join(os.tmpdir(), 'printdesk-mongod-'));
const mongod = spawn(
  mongodBin,
  ['--dbpath', dbDir, '--port', String(port), '--bind_ip', '127.0.0.1'],
  { stdio: 'ignore' },
);

try {
  await waitForPort(port);
  await connectMongo({
    uri: `mongodb://127.0.0.1:${port}`,
    dbName: 'printdesk_db_int',
    nodeEnv: 'test',
  });
  await Promise.all(
    [
      UploadSessionModel,
      ShopCounterModel,
      OrderModel,
      OrderFileModel,
      OrderEventModel,
      CleanupJobModel,
    ].map((m) => m.syncIndexes()),
  );

  const persistence = createMongoOrderPersistence();
  const newId = () => randomBytes(12).toString('hex');
  const shopA = newId();
  const shopB = newId();
  const now = new Date('2026-12-12T10:00:00.000Z');
  const sessionExp = new Date('2026-12-12T10:15:00.000Z');

  // 1. 15-way concurrent atomic shop numbering + Shop B isolation
  const shopANumbers = await Promise.all(
    Array.from({ length: 15 }, () => persistence.orders.allocateOrderNumber(shopA)),
  );
  assert.equal(new Set(shopANumbers).size, 15);
  assert.ok(shopANumbers.includes('PD-1001') && shopANumbers.includes('PD-1015'));
  assert.equal(await persistence.orders.allocateOrderNumber(shopB), 'PD-1001');

  // 2. UploadSession idempotency, fingerprint conflict, and atomic single completion
  const uploadInput = {
    shopId: shopA,
    idempotencyKey: 'idem_session_0123456789',
    requestFingerprint: 'fp-1',
    customerName: 'Kalyan',
    printInstructions: '2 copies A4',
    expiryHours: 24,
    expectedFiles: [
      {
        clientFileId: 'c1',
        uploadId: 'u1',
        assetId: 'as_1',
        originalFilename: 'photo.jpg',
        extension: 'jpg',
        mimeType: 'image/jpeg',
        declaredSizeBytes: 1024,
        stagingKey: 's/k1',
      },
    ],
    expiresAt: sessionExp,
    now,
  };
  const firstUp = await persistence.uploads.createOrReuseUploadSession(uploadInput);
  const reusedUp = await persistence.uploads.createOrReuseUploadSession(uploadInput);
  assert.equal(firstUp.reused, false);
  assert.equal(reusedUp.reused, true);
  assert.equal(reusedUp.session.id, firstUp.session.id);
  await assert.rejects(() =>
    persistence.uploads.createOrReuseUploadSession({ ...uploadInput, requestFingerprint: 'fp-2' }),
  );

  const syntheticOrderId = newId();
  const completions = await Promise.all([
    persistence.uploads.completeUploadSessionAtomically(
      shopA,
      firstUp.session.id,
      syntheticOrderId,
      now,
    ),
    persistence.uploads.completeUploadSessionAtomically(
      shopA,
      firstUp.session.id,
      syntheticOrderId,
      now,
    ),
  ]);
  assert.equal(completions.filter(Boolean).length, 1);

  // 3. Duplicate original filenames, tracking privacy, immutable expiry, scan & cross-shop isolation
  const expiresAt = computeOrderExpiryFromCompletion(now, 24);
  const trackingHash = hashOpaqueToken('raw_secret_tracking_token_999999');
  const created = await persistence.orders.createOrderWithFiles({
    shopId: shopA,
    orderNumber: 'PD-1016',
    customerName: 'Kalyan',
    printInstructions: 'B&W duplex',
    trackingTokenHash: trackingHash,
    retentionHours: 24,
    uploadCompletedAt: now,
    expiresAt,
    files: [
      makeFileSpec('as_dup_1', 'up_a', 'dev/s/o/staging/up_a', 'e1', 'v1'),
      makeFileSpec('as_dup_2', 'up_b', 'dev/s/o/staging/up_b', 'e2', 'v2'),
    ],
  });
  assert.equal(created.files.length, 2);
  assert.equal(await persistence.orders.findOrderByIdScoped(shopB, created.order.id), null);
  await assert.rejects(() =>
    persistence.orders.createOrderWithFiles({
      shopId: shopA,
      orderNumber: 'PD-1016',
      customerName: 'Dup',
      printInstructions: '',
      trackingTokenHash: hashOpaqueToken('other_token_123'),
      retentionHours: 24,
      uploadCompletedAt: now,
      expiresAt,
      files: [],
    }),
  );

  const tracked = await persistence.orders.findOrderByTrackingTokenHash(trackingHash);
  assert.ok(tracked);
  assert.equal('storageKey' in tracked.files[0] || 'stagingKey' in tracked.files[0], false);

  const moved = await persistence.orders.transitionOrderStatusScoped({
    shopId: shopA,
    orderId: created.order.id,
    toStatus: 'IN_PROGRESS',
    actorType: 'OPERATOR',
  });
  assert.equal(moved?.expiresAt.toISOString(), expiresAt.toISOString());
  assert.equal((await persistence.orders.listOrderEventsScoped(shopA, created.order.id)).length, 2);

  await persistence.orders.updateFileScanOutcome({
    fileId: created.files[0].id,
    shopId: shopA,
    scanStatus: 'INFECTED',
    stagingKey: null,
    failureReason: 'Malware detected',
  });
  await persistence.orders.updateFileScanOutcome({
    fileId: created.files[1].id,
    shopId: shopA,
    scanStatus: 'CLEAN',
    stage: 'originals',
    storageKey: 'dev/s/o/originals/as_dup_2',
    stagingKey: null,
  });
  assert.equal(
    (await persistence.orders.findOrderByIdScoped(shopA, created.order.id))?.order.status,
    'IN_PROGRESS',
  );

  // 4. Idempotent CleanupJob, retry reference preservation, and verified completion
  const jobs = await Promise.all(
    Array.from({ length: 5 }, () =>
      persistence.cleanup.enqueueCleanupJobIdempotent({
        shopId: shopA,
        orderId: created.order.id,
        orderPrefix: 'dev/s/o/',
        runAt: now,
      }),
    ),
  );
  assert.equal(new Set(jobs.map((j) => j.id)).size, 1);
  await persistence.cleanup.recordCleanupRetry(jobs[0].id, 'Transient S3 error', now);
  assert.equal(
    (await persistence.orders.findOrderByIdScoped(shopA, created.order.id))?.files[1].storageKey,
    'dev/s/o/originals/as_dup_2',
  );
  await persistence.cleanup.markCleanupVerified(jobs[0].id, created.order.id, now);
  const afterVerify = await persistence.orders.findOrderByIdScoped(shopA, created.order.id);
  assert.equal(afterVerify?.order.storageCleanupStatus, 'VERIFIED');
  assert.equal(afterVerify?.files[1].storageKey, null);

  console.log('DB_INTEGRATION_VERIFIED');
} finally {
  await disconnectMongo().catch(() => undefined);
  mongod.kill('SIGTERM');
  fs.rmSync(dbDir, { recursive: true, force: true });
}
