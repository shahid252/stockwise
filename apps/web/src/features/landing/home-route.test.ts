import { describe, expect, it } from 'vitest';
import { DASHBOARD_PATH, homeView } from './home-route';

describe('what "/" shows', () => {
  it('shows the landing page to a visitor who is not signed in', () => {
    expect(homeView('unauthenticated')).toBe('landing');
  });

  it('sends a signed-in member straight to the dashboard', () => {
    expect(homeView('authenticated')).toBe('dashboard');
  });

  it('waits while the session is being restored, so neither view flashes', () => {
    expect(homeView('loading')).toBe('checking');
  });

  it('keeps the dashboard off the landing URL', () => {
    expect(DASHBOARD_PATH).toBe('/dashboard');
    expect(DASHBOARD_PATH).not.toBe('/');
  });
});
