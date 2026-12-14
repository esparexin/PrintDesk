'use client';

import { useRef, useState } from 'react';
import type {
  DownloadAuthorizationActor,
  OperatorOrderDetailDto,
  OperatorOrderFileDto,
  SavedLayoutDetailDto,
} from '@printdesk/contracts';
import {
  captureWorkspaceScroll,
  resolveEditorInitialFiles,
  resolveLivePreviewFile,
  restoreWorkspaceScroll,
  type WorkspaceScrollSnapshot,
} from '../lib/operatorDetailState';
import { isOrderExpired } from '../lib/operatorOrderState';

const scrollWindowY = (top = 0) =>
  typeof window !== 'undefined' && window.scrollTo({ top, behavior: 'instant' });

export interface UseOperatorOrderViewInput {
  activeOrder: OperatorOrderDetailDto | null;
  selectedOrderId: string | null;
  selectedFileIds: readonly string[];
  downloadActor: DownloadAuthorizationActor;
  nowMs: number;
  selectOrder: (orderId: string) => Promise<void>;
  clearSelection: () => void;
}

/** Coordinates viewer modal, lazy photo editor, and scroll/selection preservation in Print Requests. */
export function useOperatorOrderView({
  activeOrder,
  selectedOrderId,
  selectedFileIds,
  downloadActor,
  nowMs,
  selectOrder,
  clearSelection,
}: UseOperatorOrderViewInput) {
  const [editorState, setEditorState] = useState<{
    orderId: string;
    layout: SavedLayoutDetailDto | null;
    files: OperatorOrderFileDto[] | null;
  } | null>(null);
  const [preview, setPreview] = useState<{ orderId: string; fileId: string } | null>(null);
  const savedScrollYRef = useRef(0);
  const savedEditorScrollRef = useRef<WorkspaceScrollSnapshot | null>(null);
  const detailPanelRef = useRef<HTMLElement>(null);

  const expired = activeOrder
    ? isOrderExpired(activeOrder.expiresAt, nowMs) ||
      activeOrder.storageCleanupStatus === 'VERIFIED'
    : false;
  const previewFile = resolveLivePreviewFile(activeOrder, preview);
  const isEditing = editorState !== null && activeOrder?.id === editorState.orderId;
  const showingMobileDetail = Boolean(selectedOrderId);

  function handleSelectOrder(orderId: string) {
    setEditorState(null);
    setPreview(null);
    if (typeof window !== 'undefined' && window.innerWidth < 1024 && !showingMobileDetail) {
      savedScrollYRef.current = window.scrollY;
      scrollWindowY();
    }
    void selectOrder(orderId);
  }

  function handleBackToQueue() {
    setEditorState(null);
    setPreview(null);
    clearSelection();
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      requestAnimationFrame(() => scrollWindowY(savedScrollYRef.current));
    }
  }

  function openEditor(layout?: SavedLayoutDetailDto, files?: OperatorOrderFileDto[]) {
    if (!activeOrder) return;
    savedEditorScrollRef.current = captureWorkspaceScroll(detailPanelRef.current);
    setPreview(null);
    scrollWindowY();
    setEditorState({ orderId: activeOrder.id, layout: layout ?? null, files: files ?? null });
  }

  function closeEditor() {
    setEditorState(null);
    requestAnimationFrame(() =>
      restoreWorkspaceScroll(detailPanelRef.current, savedEditorScrollRef.current),
    );
  }

  function openPreview(file: OperatorOrderFileDto) {
    if (activeOrder) setPreview({ orderId: activeOrder.id, fileId: file.id });
  }

  const editFiles = resolveEditorInitialFiles(
    activeOrder,
    selectedFileIds,
    editorState?.files ?? null,
    downloadActor,
    nowMs,
  );
  const editorKey = editorState?.layout?.id ?? (editorState?.files?.[0]?.id || 'selected');

  return {
    detailPanelRef,
    expired,
    previewFile,
    isEditing,
    showingMobileDetail,
    initialLayout: editorState?.layout ?? null,
    editFiles,
    editorKey,
    handleSelectOrder,
    handleBackToQueue,
    openEditor,
    closeEditor,
    openPreview,
    closePreview: () => setPreview(null),
  };
}
