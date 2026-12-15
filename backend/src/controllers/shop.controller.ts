import type { Request, Response } from 'express';
import {
  AcceptInvitationResponseSchema,
  DeleteShopResponseSchema,
  MembershipSummaryDtoSchema,
  PublicShopDtoSchema,
  ShopActivityResponseSchema,
  ShopDetailDtoSchema,
  ShopMemberDtoSchema,
  StaffInvitationDtoSchema,
  StaffInvitationListResponseSchema,
} from '@printdesk/contracts';
import { getAuthenticatedState, getAuthorizedShopRole } from '../middleware/auth.js';
import type { ShopService } from '../services/shop.service.js';
import type { StaffInvitationService } from '../services/staffInvitation.service.js';
import {
  applyPrivateNoStoreHeaders,
  asyncHandler,
  readRouteParam,
  sendValidatedJson,
} from './http.js';

const MembershipListSchema = MembershipSummaryDtoSchema.array();
const ShopMemberListSchema = ShopMemberDtoSchema.array();

/**
 * Creates Express controllers for shop lifecycle, invitations, memberships, activity, and public lookup.
 */
export function createShopController(
  shopService: ShopService,
  invitationService?: StaffInvitationService,
) {
  const requireInvites = (): StaffInvitationService => {
    if (!invitationService) throw new Error('Staff invitation service is not configured');
    return invitationService;
  };

  return {
    createShop: asyncHandler(async (req: Request, res: Response) => {
      const { user, session } = getAuthenticatedState(res);
      applyPrivateNoStoreHeaders(res);
      const shop = await shopService.createShop(user.id, req.body, session.id);
      sendValidatedJson(res, 201, ShopDetailDtoSchema, shop);
    }),

    listMyShops: asyncHandler(async (_req: Request, res: Response) => {
      const { user } = getAuthenticatedState(res);
      applyPrivateNoStoreHeaders(res);
      const shops = await shopService.listMyShops(user.id);
      sendValidatedJson(res, 200, MembershipListSchema, shops);
    }),

    getShopDetail: asyncHandler(async (req: Request, res: Response) => {
      const { user } = getAuthenticatedState(res);
      applyPrivateNoStoreHeaders(res);
      const shop = await shopService.getShopDetail(
        readRouteParam(req, 'shopId'),
        user.id,
        getAuthorizedShopRole(res),
      );
      sendValidatedJson(res, 200, ShopDetailDtoSchema, shop);
    }),

    updateShop: asyncHandler(async (req: Request, res: Response) => {
      const { user } = getAuthenticatedState(res);
      applyPrivateNoStoreHeaders(res);
      const shop = await shopService.updateShop(readRouteParam(req, 'shopId'), user.id, req.body);
      sendValidatedJson(res, 200, ShopDetailDtoSchema, shop);
    }),

    deleteShop: asyncHandler(async (req: Request, res: Response) => {
      const { user } = getAuthenticatedState(res);
      applyPrivateNoStoreHeaders(res);
      const result = await shopService.deleteShop(readRouteParam(req, 'shopId'), user.id, req.body);
      sendValidatedJson(res, 200, DeleteShopResponseSchema, result);
    }),

    addMember: asyncHandler(async (req: Request, res: Response) => {
      const { user } = getAuthenticatedState(res);
      applyPrivateNoStoreHeaders(res);
      const members = await shopService.addMember(readRouteParam(req, 'shopId'), user.id, req.body);
      sendValidatedJson(res, 200, ShopMemberListSchema, members);
    }),

    removeMember: asyncHandler(async (req: Request, res: Response) => {
      const { user } = getAuthenticatedState(res);
      applyPrivateNoStoreHeaders(res);
      const members = await shopService.removeMember(
        readRouteParam(req, 'shopId'),
        user.id,
        readRouteParam(req, 'memberId'),
      );
      sendValidatedJson(res, 200, ShopMemberListSchema, members);
    }),

    createInvitation: asyncHandler(async (req: Request, res: Response) => {
      const { user } = getAuthenticatedState(res);
      applyPrivateNoStoreHeaders(res);
      const created = await requireInvites().createInvitation(
        readRouteParam(req, 'shopId'),
        user.id,
        req.body,
      );
      sendValidatedJson(res, 201, StaffInvitationDtoSchema, created);
    }),

    listShopInvitations: asyncHandler(async (req: Request, res: Response) => {
      const { user } = getAuthenticatedState(res);
      applyPrivateNoStoreHeaders(res);
      const list = await requireInvites().listShopInvitations(
        readRouteParam(req, 'shopId'),
        user.id,
      );
      sendValidatedJson(res, 200, StaffInvitationListResponseSchema, list);
    }),

    revokeInvitation: asyncHandler(async (req: Request, res: Response) => {
      const { user } = getAuthenticatedState(res);
      applyPrivateNoStoreHeaders(res);
      const list = await requireInvites().revokeInvitation(
        readRouteParam(req, 'shopId'),
        user.id,
        readRouteParam(req, 'invitationId'),
      );
      sendValidatedJson(res, 200, StaffInvitationListResponseSchema, list);
    }),

    listMyInvitations: asyncHandler(async (_req: Request, res: Response) => {
      const { user } = getAuthenticatedState(res);
      applyPrivateNoStoreHeaders(res);
      const list = await requireInvites().listMyInvitations(user.id);
      sendValidatedJson(res, 200, StaffInvitationListResponseSchema, list);
    }),

    acceptInvitation: asyncHandler(async (req: Request, res: Response) => {
      const { user, session } = getAuthenticatedState(res);
      applyPrivateNoStoreHeaders(res);
      const accepted = await requireInvites().acceptInvitation(user.id, session.id, req.body);
      sendValidatedJson(res, 200, AcceptInvitationResponseSchema, accepted);
    }),

    declineInvitation: asyncHandler(async (req: Request, res: Response) => {
      const { user } = getAuthenticatedState(res);
      applyPrivateNoStoreHeaders(res);
      const list = await requireInvites().declineInvitation(
        user.id,
        readRouteParam(req, 'invitationId'),
      );
      sendValidatedJson(res, 200, StaffInvitationListResponseSchema, list);
    }),

    listActivity: asyncHandler(async (req: Request, res: Response) => {
      const { user } = getAuthenticatedState(res);
      applyPrivateNoStoreHeaders(res);
      const activity = await shopService.listActivity(
        readRouteParam(req, 'shopId'),
        user.id,
        req.query,
      );
      sendValidatedJson(res, 200, ShopActivityResponseSchema, activity);
    }),

    getPublicShop: asyncHandler(async (req: Request, res: Response) => {
      const shop = await shopService.getPublicShopBySlug(readRouteParam(req, 'shopSlug'));
      sendValidatedJson(res, 200, PublicShopDtoSchema, shop);
    }),
  };
}
