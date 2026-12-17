import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { AdminTableCard } from '../components/admin/AdminTableCard';
import { ShopActivityPanel } from '../components/shop/ShopActivityPanel';
import { SkeletonCard, SkeletonList } from '../components/ui/Skeleton';

describe('Option D skeleton loaders, filtered empty states, and refresh preservation', () => {
  it('renders accessible reduced-motion skeleton cards and lists', () => {
    const cardHtml = renderToStaticMarkup(
      createElement(SkeletonCard, { label: 'Loading card', rows: 3 }),
    );
    expect(cardHtml).toContain('role="status"');
    expect(cardHtml).toContain('aria-busy="true"');
    expect(cardHtml).toContain('Loading card');
    expect(cardHtml).toContain('motion-safe:animate-pulse');

    const listHtml = renderToStaticMarkup(
      createElement(SkeletonList, { label: 'Loading rows', rows: 4 }),
    );
    expect(listHtml).toContain('role="status"');
    expect(listHtml).toContain('aria-busy="true"');
    expect(listHtml).toContain('Loading rows');
  });

  it('distinguishes unfiltered empty vs filtered empty with Clear filters action in AdminTableCard', () => {
    const renderTable = (searchValue?: string) =>
      renderToStaticMarkup(
        createElement(AdminTableCard<{ id: string }>, {
          caption: 'Shops',
          columns: [{ key: 'id', header: 'ID', renderCell: (r) => r.id }],
          rows: [],
          getRowKey: (r) => r.id,
          emptyTitle: 'No shops yet',
          emptyDescription: 'Shops appear here once registered.',
          ...(searchValue !== undefined
            ? {
                search: {
                  label: 'Search',
                  placeholder: 'Search...',
                  value: searchValue,
                  onChange: vi.fn(),
                },
                onClearFilters: vi.fn(),
              }
            : {}),
        }),
      );

    const unfilteredHtml = renderTable();
    expect(unfilteredHtml).toContain('No shops yet');
    expect(unfilteredHtml).not.toContain('Clear filters');

    const filteredHtml = renderTable('acme');
    expect(filteredHtml).toContain('No matching results');
    expect(filteredHtml).toContain('Clear filters');
  });

  it('preserves existing activity items during refresh loading and offers Clear filters when filtered empty', () => {
    const refreshingHtml = renderToStaticMarkup(
      createElement(ShopActivityPanel, {
        items: [
          {
            id: 'audit:1',
            source: 'AUDIT',
            category: 'SHOP',
            action: 'SHOP_UPDATED',
            summary: 'Updated shop settings',
            actorEmail: 'owner@printdesk.test',
            targetType: 'SHOP',
            targetId: 'shop_1',
            orderNumber: null,
            createdAt: '2026-12-12T00:00:00.000Z',
          },
        ],
        nextCursor: null,
        loading: true,
        loadingMore: false,
        error: 'Temporary refresh failure',
        onRefresh: vi.fn(),
        onLoadMore: vi.fn(),
      }),
    );
    expect(refreshingHtml).toContain('Updated shop settings');
    expect(refreshingHtml).toContain('Temporary refresh failure');
    expect(refreshingHtml).not.toContain('Loading activity history...');

    const emptyFilteredHtml = renderToStaticMarkup(
      createElement(ShopActivityPanel, {
        items: [],
        nextCursor: null,
        filters: {
          q: 'missing',
          category: 'ALL',
          performedBy: '',
          orderNumber: '',
          from: '',
          to: '',
        },
        loading: false,
        loadingMore: false,
        error: null,
        onRefresh: vi.fn(),
        onLoadMore: vi.fn(),
        onResetFilters: vi.fn(),
      }),
    );
    expect(emptyFilteredHtml).toContain('No activity matches the selected filters.');
    expect(emptyFilteredHtml).toContain('Clear filters');
  });
});
