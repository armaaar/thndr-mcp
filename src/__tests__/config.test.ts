import { describe, expect, it } from 'vitest';
import { loadConfig, THNDRX_RUNTIME_VERSION } from '../config';

describe('loadConfig', () => {
  it('uses defaults', () => {
    const c = loadConfig({ HOME: '/home/u' });
    expect(c).toMatchObject({
      apiBaseUrl: 'https://prod.thndr.app',
      webBaseUrl: 'https://x.thndr.app/api',
      runtimeVersion: THNDRX_RUNTIME_VERSION,
      language: 'en',
      logLevel: 'info',
    });
    expect(c.sessionFile).toMatch(/thndr-mcp[/\\]session\.json$/);
    expect(c.userAgent).toContain('thndr-mcp');
    expect(c.deviceName).toBe('thndr-mcp');
    expect(c.accountAccess).toBe(true);
    expect(c.loginOnDemand).toBe(true);
  });

  it('honours overrides', () => {
    const c = loadConfig({
      THNDR_API_BASE_URL: 'https://a',
      THNDR_WEB_BASE_URL: 'https://b',
      THNDR_RUNTIME_VERSION: '9.9.9',
      THNDR_LANGUAGE: 'ar',
      THNDR_SESSION_FILE: '/tmp/s.json',
      THNDR_LOG_LEVEL: 'debug',
      THNDR_USER_AGENT: 'ua',
      THNDR_DEVICE_NAME: 'my-laptop',
      THNDR_ACCOUNT: 'off',
      THNDR_LOGIN_ON_DEMAND: 'off',
    });
    expect(c).toEqual({
      apiBaseUrl: 'https://a',
      webBaseUrl: 'https://b',
      runtimeVersion: '9.9.9',
      language: 'ar',
      sessionFile: '/tmp/s.json',
      logLevel: 'debug',
      userAgent: 'ua',
      deviceName: 'my-laptop',
      accountAccess: false,
      loginOnDemand: false,
    });
  });

  it('turns privacy mode on for off and for any value it does not recognise', () => {
    for (const value of ['off', 'OFF', '0', 'no', ' false ', 'disabled', 'of']) {
      expect(loadConfig({ THNDR_ACCOUNT: value }).accountAccess).toBe(false);
    }
    for (const value of [undefined, '', ' ', 'on', 'ON', 'true', '1', ' yes ']) {
      expect(loadConfig({ THNDR_ACCOUNT: value }).accountAccess).toBe(true);
    }
  });

  it('keeps login on demand unless it is switched off', () => {
    for (const value of ['off', 'OFF', '0', 'no', ' false ']) {
      expect(loadConfig({ THNDR_LOGIN_ON_DEMAND: value }).loginOnDemand).toBe(false);
    }
    for (const value of ['', 'on', 'maybe']) {
      expect(loadConfig({ THNDR_LOGIN_ON_DEMAND: value }).loginOnDemand).toBe(true);
    }
  });
});
