import { createHash, randomBytes } from 'node:crypto';

import type { RedeemResponse, Result } from '@baqueano/protocol';

import type { KeyValueStore } from '../ports';

export interface Device {
  deviceId: string;
  issuedAt: number;
}

export type RedeemError = 'invalid_invitation' | 'invitation_exhausted';

interface InvitationRecord {
  maxUses: number;
}

/** Secrets are only ever stored as SHA-256 digests. */
function digest(secret: string): string {
  return createHash('sha256').update(secret).digest('hex');
}

const inviteKey = (code: string) => `invite:${digest(code)}`;
const inviteUsesKey = (code: string) => `invite-uses:${digest(code)}`;
const deviceKey = (token: string) => `device:${digest(token)}`;

export async function createInvitation(
  store: KeyValueStore,
  invitation: { code: string; maxUses: number },
): Promise<void> {
  const record: InvitationRecord = { maxUses: invitation.maxUses };
  await store.set(inviteKey(invitation.code), JSON.stringify(record));
}

export async function redeemInvitation(
  store: KeyValueStore,
  code: string,
  options: { now: number; tokenTtlSeconds: number },
): Promise<Result<RedeemResponse, RedeemError>> {
  const raw = await store.get(inviteKey(code));
  if (raw === null) return { ok: false, error: 'invalid_invitation' };

  const { maxUses } = JSON.parse(raw) as InvitationRecord;
  const uses = await store.incrBy(inviteUsesKey(code), 1);
  if (uses > maxUses) return { ok: false, error: 'invitation_exhausted' };

  const token = randomBytes(32).toString('base64url');
  const device: Device = {
    deviceId: `dev_${randomBytes(8).toString('hex')}`,
    issuedAt: options.now,
  };
  await store.set(deviceKey(token), JSON.stringify(device), options.tokenTtlSeconds);
  return { ok: true, value: { token, deviceId: device.deviceId } };
}

export async function findDevice(store: KeyValueStore, token: string): Promise<Device | null> {
  const raw = await store.get(deviceKey(token));
  return raw === null ? null : (JSON.parse(raw) as Device);
}

/** 32 unambiguous symbols (no I, O, 0, 1): 12 of them carry 60 bits of entropy. */
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateInvitationCode(): string {
  const symbols = [...randomBytes(12)].map((byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length]);
  const groups = [0, 4, 8].map((start) => symbols.slice(start, start + 4).join(''));
  return `BAQ-${groups.join('-')}`;
}
