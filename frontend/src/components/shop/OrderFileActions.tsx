'use client';

import {
  isOrderFileEditable,
  isOrderFileNativePrintable,
  isOrderFileOpenable,
  resolveOrderFileCapabilities,
  sanitizeDownloadFilename,
  type DownloadAuthorizationActor,
  type OperatorOrderDetailDto,
  type OperatorOrderFileDto,
} from '@printdesk/contracts';
import { Button, buttonClasses } from '../ui/Button';

export interface OrderFileActionsProps {
  order?:
    | Pick<OperatorOrderDetailDto, 'downloadAuthorized' | 'expiresAt' | 'storageCleanupStatus'>
    | undefined;
  file: OperatorOrderFileDto;
  expired?: boolean | undefined;
  nowMs?: number | undefined;
  downloadActor?: DownloadAuthorizationActor | undefined;
  layout: 'row' | 'modal';
  printing?: boolean | undefined;
  printDisabled?: boolean | undefined;
  getFileDownloadUrl?: ((fileId: string) => string) | undefined;
  onEdit?: ((file: OperatorOrderFileDto) => void) | undefined;
  onPrint?: ((file: OperatorOrderFileDto) => void) | undefined;
  onOpen?: ((file: OperatorOrderFileDto) => void) | undefined;
  className?: string | undefined;
}

const ICON_PATHS = {
  edit: 'M11.7 2.3a1 1 0 0 1 1.4 1.4l-7.6 7.6-2.5.7.7-2.5 8-7.2Z',
  download: 'M8 2.5v7m0 0-2.5-2.5M8 9.5l2.5-2.5M3 12.5h10',
  print:
    'M4.5 5.5V2.5h7v3M4.5 11.5H3a1 1 0 0 1-1-1v-3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1h-1.5m-7-1.5h7v3.5h-7V10Z',
  open: 'M1.8 8s2.3-4 6.2-4 6.2 4 6.2 4-2.3 4-6.2 4-6.2-4-6.2-4Zm6.2 1.75a1.75 1.75 0 1 0 0-3.5 1.75 1.75 0 0 0 0 3.5Z',
} as const;

function ActionIcon({ kind }: { kind: keyof typeof ICON_PATHS }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" className="h-4 w-4 shrink-0" fill="none">
      <path
        d={ICON_PATHS[kind]}
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Shared accessible file-action bar reused across file rows and the preview modal header. */
export function OrderFileActions(props: OrderFileActionsProps) {
  const { order, file, layout, printing = false, printDisabled = false, className = '' } = props;
  const caps = order
    ? resolveOrderFileCapabilities({
        order,
        file,
        actor: props.downloadActor,
        nowMs: props.nowMs,
      })
    : {
        canOpen: isOrderFileOpenable(file, Boolean(props.expired)),
        canEdit: isOrderFileEditable(file, Boolean(props.expired)),
        canDownload: false,
        canPrint: isOrderFileNativePrintable(file, Boolean(props.expired)),
      };

  const downloadUrl = caps.canDownload ? props.getFileDownloadUrl?.(file.id) : undefined;
  const showEdit = caps.canEdit && Boolean(props.onEdit);
  const showDownload = Boolean(downloadUrl);
  const showPrint = caps.canPrint && Boolean(props.onPrint);
  const showOpen = layout === 'row' && caps.canOpen;

  if (!showEdit && !showDownload && !showPrint && !showOpen) return null;

  const isRow = layout === 'row';
  const iconBtnCls = isRow
    ? 'min-w-11 shrink-0 gap-1 sm:min-w-9'
    : 'min-w-11 shrink-0 gap-1.5 sm:min-w-9';
  const labelCls = isRow ? 'sr-only' : 'sr-only sm:not-sr-only';

  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${className}`}>
      {showEdit && (
        <Button
          variant="secondary"
          size="sm"
          aria-label={isRow ? `Edit ${file.originalFilename}` : undefined}
          title={`Edit ${file.originalFilename}`}
          onClick={() => props.onEdit?.(file)}
          className={iconBtnCls}
        >
          <ActionIcon kind="edit" />
          <span className={labelCls}>Edit</span>
        </Button>
      )}
      {showDownload && downloadUrl && (
        <a
          href={downloadUrl}
          download={sanitizeDownloadFilename(file.originalFilename)}
          aria-label={isRow ? `Download ${file.originalFilename}` : undefined}
          title={`Download ${file.originalFilename}`}
          className={buttonClasses('secondary', iconBtnCls, 'sm')}
        >
          <ActionIcon kind="download" />
          <span className={labelCls}>Download</span>
        </a>
      )}
      {showPrint && (
        <Button
          variant={isRow ? 'secondary' : 'primary'}
          size="sm"
          disabled={printing || printDisabled}
          aria-label={isRow ? `Print ${file.originalFilename}` : undefined}
          title={`Print ${file.originalFilename}`}
          onClick={() => props.onPrint?.(file)}
          className={iconBtnCls}
        >
          <ActionIcon kind="print" />
          <span className={labelCls}>{printing ? 'Preparing print…' : 'Print'}</span>
        </Button>
      )}
      {showOpen && (
        <Button
          variant="secondary"
          size="sm"
          aria-label={`Open ${file.originalFilename}`}
          title={`Open ${file.originalFilename}`}
          onClick={() => props.onOpen?.(file)}
          className="shrink-0 gap-1.5"
        >
          <ActionIcon kind="open" />
          <span>Open</span>
        </Button>
      )}
    </div>
  );
}
