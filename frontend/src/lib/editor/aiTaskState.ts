export type AiTaskKind = 'detect_face' | 'segment_portrait';
export type AiTaskPhase = 'loading' | 'processing';

export type AiTaskFailure =
  | 'unsupported'
  | 'load-timeout'
  | 'processing-timeout'
  | 'load-failed'
  | 'processing-failed'
  | 'worker-failed';

const messages: Record<AiTaskFailure, string> = {
  unsupported:
    'Local photo tools require Web Workers and image decoding support. Try a current browser.',
  'load-timeout': 'Photo tools took too long to load. Check your connection and try again.',
  'processing-timeout': 'Photo analysis took too long. Try again.',
  'load-failed': 'Could not load the local photo tools. Check your connection and try again.',
  'processing-failed': 'Could not analyze this photo. Try again or use the manual controls.',
  'worker-failed': 'Local photo processing stopped unexpectedly. Try again.',
};

export class AiTaskError extends Error {
  constructor(readonly failure: AiTaskFailure) {
    super(messages[failure]);
  }
}

export interface AiTaskOptions {
  signal?: AbortSignal | undefined;
  onPhase?: ((phase: AiTaskPhase) => void) | undefined;
}
