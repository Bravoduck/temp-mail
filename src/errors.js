/**
 * Error type that carries an HTTP status and a stable machine-readable code
 * through the service layer to the API router.
 */
export class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.code = code;
  }
}
