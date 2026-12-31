import { test, expect } from '@playwright/test';

test.describe('Removed OAuth consent API endpoints', () => {
  test('cross-site GET /api/oauth/approve returns 404 or 405 without redirecting', async ({ request }) => {
    const response = await request.get('/api/oauth/approve?authorization_id=inert-auth-marker-get-001', {
      headers: {
        Cookie: 'sb-127-auth-token=inert-session-token',
        Referer: 'https://untrusted.example/landing',
        'Sec-Fetch-Site': 'cross-site',
      },
      maxRedirects: 0,
    });

    expect([404, 405]).toContain(response.status());
    expect(response.headers()['location']).toBeUndefined();
  });

  test('cross-site POST /api/oauth/decision returns 404 or 405 without redirecting', async ({ request }) => {
    const response = await request.post('/api/oauth/decision', {
      headers: {
        Cookie: 'sb-127-auth-token=inert-session-token',
        Origin: 'https://untrusted.example',
        'Sec-Fetch-Site': 'cross-site',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      data: 'authorization_id=inert-auth-marker-post-002&decision=approve',
      maxRedirects: 0,
    });

    expect([404, 405]).toContain(response.status());
    expect(response.headers()['location']).toBeUndefined();
  });
});
