const { ACTIONS, allowedTransitions, decide } = require('../src/modules/incidents/incident.rules');

const service = (overrides = {}) => ({
  state: 'up',
  consecutiveSuccesses: 0,
  consecutiveFailures: 0,
  ...overrides,
});
const check = (status = 'up') => ({ status });
const incident = (status, overrides = {}) => ({ isActive: true, status, ...overrides });

describe('incident rules', () => {
  it('does nothing without a service or check', () => {
    expect(decide(null, null, check())).toBe(ACTIONS.NONE);
    expect(decide(null, service(), null)).toBe(ACTIONS.NONE);
  });

  it('opens only after the service reaches down state', () => {
    expect(decide(null, service({ state: 'down' }), check('down'))).toBe(ACTIONS.OPEN);
    expect(decide(null, service({ state: 'unknown' }), check('down'))).toBe(ACTIONS.NONE);
  });

  it('does not open an incident for a successful check', () => {
    expect(decide(null, service(), check('up'))).toBe(ACTIONS.NONE);
  });

  it('opens a replacement when the previous incident is inactive', () => {
    expect(
      decide(incident('resolved', { isActive: false }), service({ state: 'down' }), check('down'))
    ).toBe(ACTIONS.OPEN);
  });

  it('records failures on active open incidents', () => {
    expect(
      decide(incident('open'), service({ state: 'down' }), check('down'))
    ).toBe(ACTIONS.RECORD_FAILURE);
  });

  it('records failures on acknowledged incidents without changing their state', () => {
    expect(
      decide(incident('acknowledged'), service({ state: 'down' }), check('down'))
    ).toBe(ACTIONS.RECORD_FAILURE);
  });

  it('waits for RECOVER_AFTER successes before monitoring an open incident', () => {
    expect(
      decide(incident('open'), service({ consecutiveSuccesses: 1 }), check('up'))
    ).toBe(ACTIONS.NONE);
    expect(
      decide(incident('open'), service({ consecutiveSuccesses: 2 }), check('up'))
    ).toBe(ACTIONS.TO_MONITORING);
  });

  it('also moves acknowledged incidents to monitoring after recovery', () => {
    expect(
      decide(incident('acknowledged'), service({ consecutiveSuccesses: 2 }), check('up'))
    ).toBe(ACTIONS.TO_MONITORING);
  });

  it('reopens a monitoring incident only when failure threshold is reached', () => {
    expect(
      decide(incident('monitoring'), service({ state: 'up' }), check('down'))
    ).toBe(ACTIONS.NONE);
    expect(
      decide(incident('monitoring'), service({ state: 'down' }), check('down'))
    ).toBe(ACTIONS.TO_OPEN);
  });

  it('waits for STABLE_AFTER successes before resolving a monitoring incident', () => {
    expect(
      decide(incident('monitoring'), service({ consecutiveSuccesses: 4 }), check('up'))
    ).toBe(ACTIONS.NONE);
    expect(
      decide(incident('monitoring'), service({ consecutiveSuccesses: 5 }), check('up'))
    ).toBe(ACTIONS.RESOLVE);
  });

  it('keeps the allowed status transition map explicit', () => {
    expect(allowedTransitions).toEqual({
      open: ['acknowledged', 'monitoring', 'resolved'],
      acknowledged: ['monitoring', 'resolved'],
      monitoring: ['open', 'resolved'],
      resolved: ['open'],
    });
  });

  it('accepts custom recovery thresholds', () => {
    expect(
      decide(
        incident('open'),
        service({ consecutiveSuccesses: 1 }),
        check('up'),
        { RECOVER_AFTER: 1, STABLE_AFTER: 2 }
      )
    ).toBe(ACTIONS.TO_MONITORING);
    expect(
      decide(
        incident('monitoring'),
        service({ consecutiveSuccesses: 2 }),
        check('up'),
        { RECOVER_AFTER: 1, STABLE_AFTER: 2 }
      )
    ).toBe(ACTIONS.RESOLVE);
  });
});
