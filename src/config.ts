import { defaultSessionPath } from './data-sources/local/session-file';
import { type LogLevel, parseLogLevel } from './data-sources/logging/stderr-logger';

/** Runtime configuration, read from environment variables (see README). */
export interface AppConfig {
  apiBaseUrl: string;
  webBaseUrl: string;
  runtimeVersion: string;
  language: 'ar' | 'en';
  sessionFile: string;
  logLevel: LogLevel;
  userAgent: string;
  /** Device name in the login approval deep link (shown as a QR code, so keep it short). */
  deviceName: string;
  /**
   * Account access. On when `THNDR_ACCOUNT` is unset or `on`; `off` (or any value it does not recognise) turns on
   * privacy mode (ADR 0024): no portfolio or notification tools are registered, account paths are refused by the HTTP
   * client and money keys are stripped from every response.
   */
  accountAccess: boolean;
  /**
   * Login on demand in the MCP server (`THNDR_LOGIN_ON_DEMAND`). On by default; `off` makes a call without a session
   * fail with its auth error instead of opening the browser login page, for unattended callers.
   */
  loginOnDemand: boolean;
}

/** `x-thndrx-runtime-version` of the ThndrX build the adapters were verified against (`npm run sync:api`). */
export const THNDRX_RUNTIME_VERSION = '3.11.3';

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  return {
    apiBaseUrl: env.THNDR_API_BASE_URL || 'https://prod.thndr.app',
    webBaseUrl: env.THNDR_WEB_BASE_URL || 'https://x.thndr.app/api',
    runtimeVersion: env.THNDR_RUNTIME_VERSION || THNDRX_RUNTIME_VERSION,
    language: env.THNDR_LANGUAGE === 'ar' ? 'ar' : 'en',
    sessionFile: defaultSessionPath(env),
    logLevel: parseLogLevel(env.THNDR_LOG_LEVEL),
    userAgent:
      env.THNDR_USER_AGENT ||
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36 thndr-mcp',
    deviceName: env.THNDR_DEVICE_NAME || 'thndr-mcp',
    accountAccess: isOnOrUnset(env.THNDR_ACCOUNT),
    loginOnDemand: !isOff(env.THNDR_LOGIN_ON_DEMAND),
  };
}

/**
 * Unset, empty, `on`, `true`, `1` or `yes` (any case) keep a default-on feature on; any other value switches it off,
 * so a mistyped value fails closed.
 */
function isOnOrUnset(value: string | undefined): boolean {
  const trimmed = (value ?? '').trim();
  return trimmed === '' || /^(on|true|1|yes)$/i.test(trimmed);
}

/** `off`, `false`, `0` or `no` (any case) switch a default-on feature off. */
function isOff(value: string | undefined): boolean {
  return /^(off|false|0|no)$/i.test((value ?? '').trim());
}
