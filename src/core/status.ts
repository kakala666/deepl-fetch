import {
  AuthorizationError,
  DeepLError,
  DocumentNotReadyError,
  NotFoundError,
  QuotaExceededError,
  TooManyRequestsError,
} from './errors.ts';

/**
 * Which kind of request failed; changes how some status codes are reported. A storage request
 * goes to a pre-signed URL outside the DeepL API, so the API's status mapping does not apply:
 * it fails with a plain DeepLError that starts with the given action.
 */
export type ErrorContext = 'default' | 'document-download' | { storageAction: string };

// Reason phrases for the error message: HTTP/2 responses carry none, so fetch's statusText
// cannot be relied upon.
const STATUS_TEXTS: Record<number, string> = {
  300: 'Multiple Choices',
  301: 'Moved Permanently',
  302: 'Found',
  303: 'See Other',
  304: 'Not Modified',
  307: 'Temporary Redirect',
  308: 'Permanent Redirect',
  400: 'Bad Request',
  401: 'Unauthorized',
  402: 'Payment Required',
  403: 'Forbidden',
  404: 'Not Found',
  405: 'Method Not Allowed',
  406: 'Not Acceptable',
  408: 'Request Timeout',
  409: 'Conflict',
  410: 'Gone',
  411: 'Length Required',
  412: 'Precondition Failed',
  413: 'Payload Too Large',
  414: 'URI Too Long',
  415: 'Unsupported Media Type',
  416: 'Range Not Satisfiable',
  417: 'Expectation Failed',
  422: 'Unprocessable Entity',
  425: 'Too Early',
  426: 'Upgrade Required',
  428: 'Precondition Required',
  429: 'Too Many Requests',
  431: 'Request Header Fields Too Large',
  451: 'Unavailable For Legal Reasons',
  500: 'Internal Server Error',
  501: 'Not Implemented',
  502: 'Bad Gateway',
  503: 'Service Unavailable',
  504: 'Gateway Timeout',
  505: 'HTTP Version Not Supported',
  507: 'Insufficient Storage',
  511: 'Network Authentication Required',
};

function createStatusCodeError(
  status: number,
  message: string,
  content: string,
  context: ErrorContext,
): DeepLError {
  switch (status) {
    case 401:
    case 403:
      return new AuthorizationError(`Authorization failure, check auth_key${message}`);
    case 456:
      return new QuotaExceededError(`Quota for this billing period has been exceeded${message}`);
    case 404:
      return new NotFoundError(`Not found${message}`);
    case 400:
      return new DeepLError(`Bad request${message}`);
    case 429:
      return new TooManyRequestsError(
        `Too many requests, DeepL servers are currently experiencing high load${message}`,
      );
    case 503:
      return context === 'document-download'
        ? new DocumentNotReadyError(`Document not ready${message}`)
        : new DeepLError(`Service unavailable${message}`);
    default: {
      const statusName = STATUS_TEXTS[status] ?? 'Unknown';
      return new DeepLError(
        `Unexpected status code: ${status} ${statusName}${message}, content: ${content}`,
      );
    }
  }
}

/** True for HTTP statuses where repeating the request could succeed. */
export function isRetryableStatus(status: number): boolean {
  return status === 429 || status >= 500;
}

/**
 * Throws the DeepLError describing a non-2xx response, with the message and detail from a JSON
 * error body, or the raw body if it is not JSON.
 */
export function throwForStatus(status: number, content: string, context: ErrorContext): void {
  if (status >= 200 && status < 300) return;

  if (typeof context === 'object') {
    const error = new DeepLError(
      `${context.storageAction}, HTTP status: ${status}, content: ${content}`,
    );
    error.httpStatusCode = status;
    error.shouldRetry = isRetryableStatus(status);
    throw error;
  }

  let message = '';
  try {
    const body = JSON.parse(content);
    if (body?.message !== undefined) message += `, message: ${body.message}`;
    if (body?.detail !== undefined) message += `, detail: ${body.detail}`;
  } catch {
    message = `, ${content}`;
  }

  const error = createStatusCodeError(status, message, content, context);
  error.httpStatusCode = status;
  error.shouldRetry = isRetryableStatus(status);
  throw error;
}
