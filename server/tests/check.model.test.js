const Check = require('../src/modules/checks/check.model');

describe('check model indexes', () => {
  it('indexes recent checks by service and expires them after seven days by default', () => {
    const indexes = Check.schema.indexes();

    expect(indexes).toContainEqual([{ service: 1, checkedAt: -1 }, expect.any(Object)]);
    expect(indexes).toContainEqual([
      { checkedAt: 1 },
      { expireAfterSeconds: 7 * 24 * 60 * 60 },
    ]);
  });
});
