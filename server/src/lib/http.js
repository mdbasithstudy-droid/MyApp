export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const badRequest = (msg) => new ApiError(400, msg);
export const unauthorized = (msg = 'Please sign in to continue.') => new ApiError(401, msg);
export const forbidden = (msg = 'You do not have access to this resource.') => new ApiError(403, msg);
export const notFound = (msg = 'The requested item was not found.') => new ApiError(404, msg);
export const conflict = (msg) => new ApiError(409, msg);

/** Wrap an async route handler so errors reach the error middleware. */
export function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}
