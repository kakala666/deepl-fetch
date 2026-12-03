/** Identifies the application using this client library, sent in the User-Agent header. */
export interface AppInfo {
  /** Name of the application using this client library. */
  appName: string;
  /** Version of the application using this client library. */
  appVersion: string;
}

interface RuntimeGlobals {
  Bun?: { version: string };
  Deno?: { version: { deno: string } };
  process?: { versions?: { node?: string }; platform?: string; arch?: string };
  navigator?: { userAgent?: string };
}

/** The runtime this library runs on, as `name/version`, for example `bun/1.2.3`. */
function runtimeInfo(): string {
  const g = globalThis as RuntimeGlobals;
  if (g.Bun) return `bun/${g.Bun.version}`;
  if (g.Deno) return `deno/${g.Deno.version.deno}`;
  if (g.process?.versions?.node) return `node/${g.process.versions.node}`;
  if (g.navigator?.userAgent === 'Cloudflare-Workers') return 'workerd';
  return 'unknown';
}

/** The operating system and CPU architecture, where the runtime exposes them. */
function systemInfo(): string {
  const { process } = globalThis as RuntimeGlobals;
  if (process?.platform && process.arch) return `${process.platform} ${process.arch}`;
  return 'unknown';
}

/**
 * Builds the User-Agent header value: the library name and version, optionally the platform
 * (operating system and runtime), and optionally the calling application.
 */
export function buildUserAgent(
  libraryVersion: string,
  sendPlatformInfo: boolean,
  appInfo: AppInfo | undefined,
): string {
  let userAgent = `deepl-fetch/${libraryVersion}`;
  if (sendPlatformInfo) {
    userAgent += ` (${systemInfo()}) ${runtimeInfo()}`;
  }
  if (appInfo) {
    userAgent += ` ${appInfo.appName}/${appInfo.appVersion}`;
  }
  return userAgent;
}
