export function buildFixtureOrderData(
  createdAt: string,
  expiresAt: string,
  extraFiles: Array<Record<string, unknown>>,
) {
  const orderSummary = {
    id: 'ord_1',
    shopId: 'shop_1',
    orderNumber: 'PD-3001',
    customerName: 'Ananya Sharma',
    status: 'RECEIVED',
    downloadAuthorized: true,
    downloadConsentUpdatedAt: createdAt,
    filesCount: 2 + extraFiles.length,
    storageCleanupStatus: 'NONE',
    uploadCompletedAt: createdAt,
    expiresAt,
    createdAt,
  };
  const orderDetail = {
    ...orderSummary,
    printInstructions: '2 glossy passport sheets, duplex PDF actual size',
    files: [
      {
        id: 'f_1',
        assetId: 'as_1',
        originalFilename: 'passport-photo.jpg',
        extension: 'jpg',
        mimeType: 'image/jpeg',
        sizeBytes: 142_000,
        stage: 'originals',
        scanStatus: 'CLEAN',
        failureReason: null,
      },
      {
        id: 'f_2',
        assetId: 'as_2',
        originalFilename: 'brochure.pdf',
        extension: 'pdf',
        mimeType: 'application/pdf',
        sizeBytes: 245_000,
        stage: 'originals',
        scanStatus: 'VALIDATED',
        failureReason: null,
      },
      ...extraFiles,
    ],
  };
  return { orderSummary, orderDetail };
}

export function buildFixtureAuthMe() {
  return {
    authenticated: true,
    user: { id: 'usr_1', email: 'owner@sunrise.test', name: 'Asha' },
    activeShopId: 'shop_1',
    csrfToken: 'csrf-fixture-1',
    memberships: [
      {
        shopId: 'shop_1',
        shopName: 'Sunrise Print',
        shopSlug: 'sunrise-print',
        shopActive: true,
        role: 'OWNER',
      },
      {
        shopId: 'shop_2',
        shopName: 'Branch Two',
        shopSlug: 'branch-two',
        shopActive: true,
        role: 'OPERATOR',
      },
    ],
  };
}

export function buildFixtureBillingOverview(createdAt: string) {
  return {
    subscription: null,
    plans: [
      {
        id: 'plan_1',
        code: 'pro-studio',
        name: 'Pro Studio',
        description: 'Up to 5 operator seats',
        status: 'PUBLISHED',
        currency: 'INR',
        monthlyPriceMinor: 49_900,
        yearlyPriceMinor: 499_900,
        maxShopsPerOwner: 1,
        maxStaffPerOwner: 5,
        publishedAt: createdAt,
        archivedAt: null,
        createdAt,
        updatedAt: createdAt,
      },
    ],
    payments: [],
    invoices: [],
    razorpayEnabled: true,
  };
}

export function buildFixtureShopDetail(createdAt: string) {
  return {
    id: 'shop_1',
    name: 'Sunrise Print',
    slug: 'sunrise-print',
    isActive: true,
    archivedAt: null,
    myRole: 'OWNER',
    members: [
      {
        memberId: 'mem_1',
        userId: 'usr_1',
        email: 'owner@sunrise.test',
        name: 'Asha',
        role: 'OWNER',
        joinedAt: createdAt,
      },
      {
        memberId: 'mem_2',
        userId: 'usr_2',
        email: 'staff@sunrise.test',
        name: 'Ravi',
        role: 'OPERATOR',
        joinedAt: createdAt,
      },
    ],
    createdAt,
  };
}

export function buildFixtureAgreementStatus(shopId: string | null) {
  return {
    shopId,
    role: 'OWNER',
    requiredDocuments: [],
    acceptances: [],
    missingKeys: [],
    requiresAcceptance: false,
  };
}
