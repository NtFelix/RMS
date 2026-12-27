import { render, screen } from '@testing-library/react';
import { SettingsLayoutClient } from './settings-layout-client';

jest.mock('posthog-js/react', () => ({ useFeatureFlagEnabled: () => false }));
jest.mock('@/components/settings/sidebar', () => ({
  SettingsSidebar: ({ tabs }: { tabs: { value: string }[] }) => (
    <ul>{tabs.map((tab) => <li key={tab.value}>{tab.value}</li>)}</ul>
  ),
}));

describe('SettingsLayoutClient', () => {
  it('zeigt den Abo-Tab nur mit dem Recht billing:ansehen', () => {
    const { rerender } = render(<SettingsLayoutClient canViewAbo>{null}</SettingsLayoutClient>);
    expect(screen.getByText('abo')).toBeInTheDocument();

    rerender(<SettingsLayoutClient>{null}</SettingsLayoutClient>);
    expect(screen.queryByText('abo')).not.toBeInTheDocument();
    expect(screen.getByText('profil')).toBeInTheDocument();
  });
});
