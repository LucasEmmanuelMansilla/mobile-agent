import { describe, expect, it } from 'vitest';

import { ManualClock } from './manual-clock';

describe('ManualClock', () => {
  it('starts at the given time and only moves when advanced', async () => {
    const clock = new ManualClock(1000);
    expect(clock.now()).toBe(1000);
    await clock.advance(250);
    expect(clock.now()).toBe(1250);
  });

  it('resolves sleeps only once their deadline is reached, in deadline order', async () => {
    const clock = new ManualClock();
    const woke: string[] = [];
    void clock.sleep(300).then(() => woke.push('long'));
    void clock.sleep(100).then(() => woke.push('short'));
    expect(clock.pendingSleeps).toBe(2);

    await clock.advance(99);
    expect(woke).toEqual([]);

    await clock.advance(1);
    expect(woke).toEqual(['short']);

    await clock.advance(500);
    expect(woke).toEqual(['short', 'long']);
    expect(clock.pendingSleeps).toBe(0);
  });

  it('resolves zero or negative sleeps on the next advance', async () => {
    const clock = new ManualClock();
    let done = false;
    void clock.sleep(0).then(() => {
      done = true;
    });
    await clock.advance(0);
    expect(done).toBe(true);
  });
});
