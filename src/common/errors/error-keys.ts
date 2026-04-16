const ERROR_KEYS = {
  required: 'required',
  invalid: 'invalid',
  not_found: 'not_found',
  unauthorized: 'unauthorized',
  forbidden: 'forbidden',
  conflict: 'conflict',
  expired: 'expired',
  internal_error: 'internal_error',
} as const;

export type ErrorKey = (typeof ERROR_KEYS)[keyof typeof ERROR_KEYS];

export default ERROR_KEYS;
