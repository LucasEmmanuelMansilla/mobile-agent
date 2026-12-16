import { describe, expect, it } from 'vitest';

import { MemoryStore } from '../store/memory-store';
import { fixedClock } from '../testing';
import {
  createInvitation,
  findDevice,
  generateInvitationCode,
  redeemInvitation,
} from './invitations';

const TTL = 3600;

function setup() {
  const clock = fixedClock(Date.UTC(2026, 11, 15));
  const store = new MemoryStore(clock);
  return { clock, store };
}

describe('invitations', () => {
  it('redeems a valid code into a device token that authenticates', async () => {
    const { clock, store } = setup();
    await createInvitation(store, { code: 'BAQ-TEST', maxUses: 1 });

    const result = await redeemInvitation(store, 'BAQ-TEST', {
      now: clock.now(),
      tokenTtlSeconds: TTL,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(result.value.deviceId).toMatch(/^dev_[0-9a-f]{16}$/);
    expect(await findDevice(store, result.value.token)).toEqual({
      deviceId: result.value.deviceId,
      issuedAt: clock.now(),
    });
  });

  it('rejects unknown codes', async () => {
    const { clock, store } = setup();
    const result = await redeemInvitation(store, 'NOPE', {
      now: clock.now(),
      tokenTtlSeconds: TTL,
    });
    expect(result).toEqual({ ok: false, error: 'invalid_invitation' });
  });

  it('stops redeeming once maxUses is reached', async () => {
    const { clock, store } = setup();
    await createInvitation(store, { code: 'TWO', maxUses: 2 });
    const opts = { now: clock.now(), tokenTtlSeconds: TTL };

    const first = await redeemInvitation(store, 'TWO', opts);
    const second = await redeemInvitation(store, 'TWO', opts);
    const third = await redeemInvitation(store, 'TWO', opts);

    expect(first.ok && second.ok).toBe(true);
    expect(first.ok && second.ok && first.value.token !== second.value.token).toBe(true);
    expect(third).toEqual({ ok: false, error: 'invitation_exhausted' });
  });

  it('never stores codes or tokens in clear text', async () => {
    const { clock, store } = setup();
    await createInvitation(store, { code: 'SECRET-CODE', maxUses: 1 });
    const result = await redeemInvitation(store, 'SECRET-CODE', {
      now: clock.now(),
      tokenTtlSeconds: TTL,
    });
    if (!result.ok) throw new Error('redeem failed');

    const dump = JSON.stringify([...store.entries()]);
    expect(dump).not.toContain('SECRET-CODE');
    expect(dump).not.toContain(result.value.token);
  });

  it('expires device tokens after their TTL', async () => {
    const { clock, store } = setup();
    await createInvitation(store, { code: 'C', maxUses: 1 });
    const result = await redeemInvitation(store, 'C', { now: clock.now(), tokenTtlSeconds: TTL });
    if (!result.ok) throw new Error('redeem failed');

    clock.advance(TTL * 1000);
    expect(await findDevice(store, result.value.token)).toBeNull();
  });

  it('does not find unknown tokens', async () => {
    const { store } = setup();
    expect(await findDevice(store, 'whatever')).toBeNull();
  });

  it('generates high-entropy, human-friendly invitation codes', () => {
    const code = generateInvitationCode();
    expect(code).toMatch(/^BAQ-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
    expect(generateInvitationCode()).not.toBe(code);
  });
});
