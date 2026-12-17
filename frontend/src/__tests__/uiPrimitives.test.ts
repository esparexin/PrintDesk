import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MarketingShell } from '../components/marketing/MarketingShell';
import { AboutComparisonTable } from '../components/marketing/AboutComparisonTable';
import { OrderQueueFilters } from '../components/shop/OrderQueueFilters';
import { AppShell } from '../components/ui/AppShell';
import { CheckboxField } from '../components/ui/CheckboxField';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { DataTable } from '../components/ui/DataTable';
import { EmptyState } from '../components/ui/EmptyState';
import { FormField } from '../components/ui/FormField';
import { PaginationBar } from '../components/ui/PaginationBar';
import { RangeField } from '../components/ui/RangeField';
import { RowActions } from '../components/ui/RowActions';
import { SearchInput } from '../components/ui/SearchInput';
import { StatusBadge } from '../components/ui/StatusBadge';
import { TabList } from '../components/ui/TabList';

const noop = () => undefined;

describe('PR 2 centralized UI primitives', () => {
  it('renders StatusBadge tones, TabList ARIA roles, and SearchInput clear button', () => {
    const badgeHtml = renderToStaticMarkup(
      createElement(StatusBadge, { tone: 'success', dot: true }, 'Ready for pickup'),
    );
    expect(badgeHtml).toContain('Ready for pickup');
    expect(badgeHtml).toContain('--color-success');

    const tabsHtml = renderToStaticMarkup(
      createElement(TabList<'a' | 'b'>, {
        label: 'Sections',
        variant: 'segmented',
        size: 'sm',
        value: 'a',
        onChange: noop,
        items: [
          { value: 'a', label: 'Alpha' },
          { value: 'b', label: 'Beta' },
        ],
      }),
    );
    expect(tabsHtml).toContain('role="tablist"');
    expect(tabsHtml).toContain('aria-selected="true"');
    expect(tabsHtml).toContain('tabindex="0"');
    expect(tabsHtml).toContain('tabindex="-1"');

    const searchHtml = renderToStaticMarkup(
      createElement(SearchInput, {
        label: 'Search queue',
        value: 'PD-1001',
        onChange: noop,
        onClear: noop,
      }),
    );
    expect(searchHtml).toContain('type="search"');
    expect(searchHtml).toContain('aria-label="Clear search"');
    expect(searchHtml).toContain('text-base');
  });

  it('renders CheckboxField, DataTable, PaginationBar, EmptyState, and RangeField', () => {
    const checkboxHtml = renderToStaticMarkup(
      createElement(CheckboxField, {
        label: 'Active',
        checked: true,
        describedBy: 'hint-1',
        onChange: noop,
      }),
    );
    expect(checkboxHtml).toContain('min-h-11');
    expect(checkboxHtml).toContain('aria-describedby="hint-1"');

    const tableHtml = renderToStaticMarkup(
      createElement(DataTable<{ id: string; name: string }>, {
        caption: 'Items',
        columns: [{ key: 'name', header: 'Name', renderCell: (row) => row.name }],
        rows: [{ id: '1', name: 'Sample' }],
        getRowKey: (row) => row.id,
        selectedKey: '1',
        framed: true,
      }),
    );
    expect(tableHtml).toContain('<caption class="sr-only">Items</caption>');
    expect(tableHtml).toContain('bg-[var(--color-accent-subtle)]');

    expect(
      renderToStaticMarkup(
        createElement(PaginationBar, { page: 1, totalPages: 1, onPageChange: noop }),
      ),
    ).toBe('');
    const pageHtml = renderToStaticMarkup(
      createElement(PaginationBar, { page: 2, totalPages: 5, totalItems: 95, onPageChange: noop }),
    );
    expect(pageHtml).toContain('Page 2 of 5 (95)');

    const emptyHtml = renderToStaticMarkup(
      createElement(EmptyState, { title: 'Empty', description: 'Nothing here' }),
    );
    expect(emptyHtml).toContain('Nothing here');

    const rangeHtml = renderToStaticMarkup(
      createElement(RangeField, {
        label: 'Zoom',
        value: 2,
        displayValue: '2.0×',
        min: 1,
        max: 4,
        step: 0.1,
        onChange: noop,
      }),
    );
    expect(rangeHtml).toContain('type="range"');
    expect(rangeHtml).toContain('2.0×');
  });

  it('migrates AboutComparisonTable and OrderQueueFilters cleanly', () => {
    const aboutHtml = renderToStaticMarkup(createElement(AboutComparisonTable));
    expect(aboutHtml).toContain('Customer experience versus operator workspace overview');
    expect(aboutHtml).toContain('Customer Flow');

    const filterHtml = renderToStaticMarkup(
      createElement(OrderQueueFilters, {
        searchInput: 'Kalyan',
        activeQuery: 'Kalyan',
        activeStatus: 'ALL',
        sseState: 'live',
        loading: false,
        onSearchInputChange: noop,
        onSearchSubmit: noop,
        onClearSearch: noop,
        onStatusChange: noop,
        onRefresh: noop,
      }),
    );
    expect(filterHtml).toContain('aria-label="Clear search"');
    expect(filterHtml).toContain('Filter print requests by status');

    const rowActionsHtml = renderToStaticMarkup(
      createElement(RowActions, {
        items: [
          { label: 'Approve', variant: 'primary', onClick: noop },
          { label: 'Remove', variant: 'danger', disabled: true, onClick: noop },
        ],
      }),
    );
    expect(rowActionsHtml).toContain('Approve');
    expect(rowActionsHtml).toContain('Remove');
    expect(rowActionsHtml).toContain('disabled=""');

    const appShellHtml = renderToStaticMarkup(createElement(AppShell, null, 'Main'));
    expect(appShellHtml).toContain('href="#main-content"');
    expect(appShellHtml).toContain('Skip to main content');
    expect(appShellHtml).toContain('id="main-content"');

    const mktHtml = renderToStaticMarkup(createElement(MarketingShell, null, 'Hero'));
    expect(mktHtml).toContain('href="#main-content"');
    expect(mktHtml).toContain('id="main-content"');

    const dialogErrHtml = renderToStaticMarkup(
      createElement(ConfirmDialog, {
        open: true,
        title: 'Confirm',
        description: 'Desc',
        confirmLabel: 'OK',
        error: 'Action blocked by active requests',
        onConfirm: noop,
        onClose: noop,
      }),
    );
    expect(dialogErrHtml).toContain('role="alert"');
    expect(dialogErrHtml).toContain('Action blocked by active requests');

    const clickableTableHtml = renderToStaticMarkup(
      createElement(DataTable<{ id: string }>, {
        caption: 'Clickable',
        columns: [{ key: 'id', header: 'ID', renderCell: (r) => r.id }],
        rows: [{ id: 'row-1' }],
        getRowKey: (r) => r.id,
        onRowClick: noop,
      }),
    );
    expect(clickableTableHtml).toContain('tabindex="0"');

    const validFieldHtml = renderToStaticMarkup(
      createElement(FormField, { id: 'ok-input', label: 'Name', required: true }),
    );
    expect(validFieldHtml).toContain('aria-invalid="false"');
  });
});
