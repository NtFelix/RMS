import { render, screen } from '@testing-library/react';
import { FinanceDonutChart, FinanceTrendChart } from './finance-charts-lazy';

const mockDashboardChartsLoaded = jest.fn();
const mockTrendChartLoaded = jest.fn();
jest.mock('@/components/dashboard/dashboard-charts', () => {
  mockDashboardChartsLoaded();
  return {
    FinanceDonutChart: () => <div data-testid="donut" />,
    BaseDonutChart: () => null,
  };
});
jest.mock('@/components/finance/finance-trend-chart', () => {
  mockTrendChartLoaded();
  return { FinanceTrendChart: () => <div data-testid="trend" /> };
});

describe('finance-charts-lazy', () => {
  it('lädt recharts erst beim ersten Rendern eines Diagramms der Übersicht', async () => {
    expect(mockDashboardChartsLoaded).not.toHaveBeenCalled();
    expect(mockTrendChartLoaded).not.toHaveBeenCalled();

    render(<FinanceDonutChart finanzen={[]} />);
    expect(await screen.findByTestId('donut')).toBeInTheDocument();
    expect(mockDashboardChartsLoaded).toHaveBeenCalledTimes(1);
    // Das Verlaufsdiagramm bleibt ungeladen, solange es nicht gerendert wird
    expect(mockTrendChartLoaded).not.toHaveBeenCalled();

    render(<FinanceTrendChart data={[]} />);
    expect(await screen.findByTestId('trend')).toBeInTheDocument();
    expect(mockTrendChartLoaded).toHaveBeenCalledTimes(1);
  });
});
