import { describe, expect, it } from 'vitest';
import { UpdateShopProfileSchema } from '@printdesk/contracts';
import { AppError, parseWithSchema, toPublicErrorResponse } from '../index.js';

describe('server-core error symmetry and normalization', () => {
  it('extracts dot-path field errors in parseWithSchema', () => {
    let caught: unknown;
    try {
      parseWithSchema(UpdateShopProfileSchema, { address: { pinCode: 'bad' } });
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(AppError);
    expect(toPublicErrorResponse(caught, 'req-val')).toEqual({
      statusCode: 400,
      body: {
        code: 'VALIDATION_ERROR',
        message: 'Enter a valid 6-digit PIN code',
        requestId: 'req-val',
        fieldErrors: { 'address.pinCode': 'Enter a valid 6-digit PIN code' },
      },
    });
  });

  it('normalizes Express JSON syntax and payload-too-large errors without leaks', () => {
    const jsonErr = Object.assign(new SyntaxError('Unexpected token x at position 0'), {
      status: 400,
      type: 'entity.parse.failed',
    });
    expect(toPublicErrorResponse(jsonErr, 'req-json')).toEqual({
      statusCode: 400,
      body: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid JSON request body',
        requestId: 'req-json',
      },
    });

    const largeErr = Object.assign(new Error('request entity too large'), {
      status: 413,
      type: 'entity.too.large',
    });
    expect(toPublicErrorResponse(largeErr, 'req-big')).toEqual({
      statusCode: 413,
      body: {
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Request payload exceeds the allowed limit',
        requestId: 'req-big',
      },
    });
  });
});
