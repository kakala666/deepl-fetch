export class DeepLError extends Error {
  error?: Error;

  constructor(message: string, error?: Error) {
    super(message);
    this.error = error;
  }
}

export class ArgumentError extends DeepLError {}
