import {
  DEFAULT_PLAN_STATUS,
  PLAN_STATUSES,
  getPlanStatus,
  isPlanPurchasable,
  isPlanVisible,
  parsePlanStatus,
} from './stripe-plan-status';

describe('parsePlanStatus', () => {
  it('uses active when the key is missing or empty (backwards compatible)', () => {
    expect(DEFAULT_PLAN_STATUS).toBe('active');
    expect(parsePlanStatus(undefined)).toBe('active');
    expect(parsePlanStatus(null)).toBe('active');
    expect(parsePlanStatus('')).toBe('active');
    expect(parsePlanStatus('   ')).toBe('active');
  });

  it.each(PLAN_STATUSES)('accepts %s', (status) => {
    expect(parsePlanStatus(status)).toBe(status);
  });

  it('ignores case and surrounding whitespace', () => {
    expect(parsePlanStatus(' Preview ')).toBe('preview');
    expect(parsePlanStatus('INACTIVE')).toBe('inactive');
    expect(parsePlanStatus('PAUSED')).toBe('paused');
  });

  it('fails closed: unknown values never make a plan purchasable', () => {
    expect(parsePlanStatus('disabled')).toBe('paused');
    expect(parsePlanStatus('demo')).toBe('paused');
    expect(parsePlanStatus('actve')).toBe('paused');
    expect(parsePlanStatus('true')).toBe('paused');
    expect(parsePlanStatus(1)).toBe('paused');
    expect(parsePlanStatus({})).toBe('paused');
  });
});

describe('getPlanStatus', () => {
  it('reads the status key from metadata', () => {
    expect(getPlanStatus({ status: 'preview' })).toBe('preview');
    expect(getPlanStatus({ feat_units: 'Bis zu 5' })).toBe('active');
    expect(getPlanStatus(undefined)).toBe('active');
    expect(getPlanStatus(null)).toBe('active');
  });
});

describe('isPlanPurchasable', () => {
  it('only allows active plans', () => {
    expect(isPlanPurchasable('active')).toBe(true);
    expect(isPlanPurchasable('preview')).toBe(false);
    expect(isPlanPurchasable('paused')).toBe(false);
    expect(isPlanPurchasable('inactive')).toBe(false);
  });
});

describe('isPlanVisible', () => {
  it('hides only inactive plans', () => {
    expect(isPlanVisible('active')).toBe(true);
    expect(isPlanVisible('preview')).toBe(true);
    expect(isPlanVisible('paused')).toBe(true);
    expect(isPlanVisible('inactive')).toBe(false);
  });
});
