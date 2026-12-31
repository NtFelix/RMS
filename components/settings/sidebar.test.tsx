import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { SettingsSidebar } from './sidebar';
import { User, Key, Bot } from 'lucide-react';

jest.mock('next/navigation', () => ({
  usePathname: () => '/einstellungen/mcp',
}));

describe('SettingsSidebar', () => {
  const mockTabs = [
    { value: 'profil', label: 'Profil', icon: User, group: 'Konto' },
    { value: 'api-keys', label: 'API-Keys', icon: Key, group: 'Organisation' },
    { value: 'mcp', label: 'MCP-Server', icon: Bot, group: 'Organisation' },
  ];

  it('renders grouped headers and active tab styling', () => {
    render(<SettingsSidebar tabs={mockTabs} />);

    expect(screen.getByText('Konto')).toBeInTheDocument();
    expect(screen.getByText('Organisation')).toBeInTheDocument();
    expect(screen.getByText('Profil')).toBeInTheDocument();
    expect(screen.getByText('API-Keys')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'MCP-Server' })).toBeInTheDocument();
  });

  it('filters tabs based on search input', () => {
    render(<SettingsSidebar tabs={mockTabs} />);

    const searchInput = screen.getByPlaceholderText('Suchen...');
    fireEvent.change(searchInput, { target: { value: 'mcp' } });

    expect(screen.getByRole('link', { name: 'MCP-Server' })).toBeInTheDocument();
    expect(screen.queryByText('Profil')).not.toBeInTheDocument();
    expect(screen.queryByText('Konto')).not.toBeInTheDocument();
    expect(screen.getByText('Organisation')).toBeInTheDocument();
  });

  it('shows no results message when search query does not match', () => {
    render(<SettingsSidebar tabs={mockTabs} />);

    const searchInput = screen.getByPlaceholderText('Suchen...');
    fireEvent.change(searchInput, { target: { value: 'xyz_unknown' } });

    expect(screen.getByText('Keine Ergebnisse')).toBeInTheDocument();
  });

  it('renders only Konto group when Organisation tabs are not present', () => {
    const kontoOnlyTabs = [
      { value: 'profil', label: 'Profil', icon: User, group: 'Konto' },
    ];
    render(<SettingsSidebar tabs={kontoOnlyTabs} />);

    expect(screen.getByText('Konto')).toBeInTheDocument();
    expect(screen.queryByText('Organisation')).not.toBeInTheDocument();
    expect(screen.queryByText('MCP-Server')).not.toBeInTheDocument();
    expect(screen.queryByText('API-Keys')).not.toBeInTheDocument();
  });

  describe('as a menu on narrow screens', () => {
    const menuButton = () => screen.getByRole('button', { name: 'MCP-Server' });
    const menu = () => document.getElementById(menuButton().getAttribute('aria-controls')!)!;

    it('shows the current page on the button and starts closed', () => {
      render(<SettingsSidebar tabs={mockTabs} />);

      expect(menuButton()).toHaveAttribute('aria-expanded', 'false');
      expect(menu()).toHaveClass('max-md:hidden');
      expect(screen.getByRole('link', { name: 'MCP-Server' })).toHaveAttribute('aria-current', 'page');
      expect(screen.getByRole('link', { name: 'Profil' })).not.toHaveAttribute('aria-current');
    });

    it('opens on click and closes after choosing a page, with focus back on the button', () => {
      render(<SettingsSidebar tabs={mockTabs} />);
      fireEvent.click(menuButton());
      expect(menuButton()).toHaveAttribute('aria-expanded', 'true');
      expect(menu()).not.toHaveClass('max-md:hidden');

      fireEvent.change(screen.getByPlaceholderText('Suchen...'), { target: { value: 'prof' } });
      const link = screen.getByRole('link', { name: 'Profil' });
      link.addEventListener('click', (e) => e.preventDefault());
      fireEvent.click(link);

      expect(menuButton()).toHaveAttribute('aria-expanded', 'false');
      expect(menu()).toHaveClass('max-md:hidden');
      expect(menuButton()).toHaveFocus();
      // The next opening shows all pages again
      expect(screen.getByPlaceholderText('Suchen...')).toHaveValue('');
    });

    it('closes with Escape', () => {
      render(<SettingsSidebar tabs={mockTabs} />);
      fireEvent.click(menuButton());
      fireEvent.keyDown(screen.getByPlaceholderText('Suchen...'), { key: 'Escape' });
      expect(menuButton()).toHaveAttribute('aria-expanded', 'false');
    });

    it('keeps search and focus when a page is chosen in the column', () => {
      render(<SettingsSidebar tabs={mockTabs} />);
      fireEvent.change(screen.getByPlaceholderText('Suchen...'), { target: { value: 'prof' } });
      const link = screen.getByRole('link', { name: 'Profil' });
      link.addEventListener('click', (e) => e.preventDefault());
      fireEvent.click(link);
      expect(screen.getByPlaceholderText('Suchen...')).toHaveValue('prof');
      expect(menuButton()).not.toHaveFocus();
    });
  });
});
