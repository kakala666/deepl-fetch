// Optional fields are `declare`d so that an unset one is not an own property of the error:
// a plain field declaration would be emitted as `field = undefined` for the ES2022 target.

export class DeepLError extends Error {
  declare error?: Error;
  /** HTTP status code of the failed response, or undefined if there was no HTTP response. */
  declare httpStatusCode?: number;
  /**
   * True if retrying the request could succeed: HTTP 429, 5xx and transient network failures.
   * The client has already retried these up to `maxRetries` times before throwing.
   */
  shouldRetry = false;

  constructor(message: string, error?: Error) {
    super(message);
    if (error !== undefined) this.error = error;
  }
}

export class AuthorizationError extends DeepLError {}

export class QuotaExceededError extends DeepLError {}

export class TooManyRequestsError extends DeepLError {}

/** Thrown when a request failed without an HTTP response: network failures and timeouts. */
export class ConnectionError extends DeepLError {
  constructor(message: string, shouldRetry?: boolean, error?: Error) {
    super(message, error);
    this.shouldRetry = shouldRetry ?? false;
  }
}

/** Thrown when the API answers HTTP 404: the requested resource does not exist. */
export class NotFoundError extends DeepLError {}

export class DocumentNotReadyError extends DeepLError {}

export class ArgumentError extends DeepLError {}
