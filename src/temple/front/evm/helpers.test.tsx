import { act } from 'react';

import { createRoot, type Root } from 'react-dom/client';

import { createHookWrapper } from 'lib/ui/test-helpers';
import { getViemPublicClient } from 'temple/evm';

import type { EvmChain } from '../chains';
import { useEnabledEvmChains } from '../ready';

import { useEvmAddressByDomainName } from './helpers';

jest.mock('temple/evm', () => ({ getViemPublicClient: jest.fn() }));
jest.mock('../ready', () => ({ useEnabledEvmChains: jest.fn() }));

const ETHEREUM = { chainId: 1, rpcBaseURL: 'https://ethereum.example' } as EvmChain;
const BASE = { chainId: 8453, rpcBaseURL: 'https://base.example' } as EvmChain;
const LINEA = { chainId: 59144, rpcBaseURL: 'https://linea.example' } as EvmChain;
const ADDRESS = '0x2222222222222222222222222222222222222222';

const getClient = getViemPublicClient as unknown as jest.Mock;
let lookups: Record<number, jest.Mock>;
let current: ReturnType<typeof useEvmAddressByDomainName>['data'];
let root: Root;

const Harness = createHookWrapper(
  ({ name }: { name: string }) => useEvmAddressByDomainName(name).data,
  result => {
    current = result;
  }
);

async function resolve(name: string | undefined, chains: EvmChain[]) {
  (useEnabledEvmChains as jest.Mock).mockReturnValue(chains);
  await act(async () => root.render(<Harness name={name as string} />));

  return current;
}

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  lookups = { 1: jest.fn(), 8453: jest.fn(), 59144: jest.fn() };
  getClient.mockReset().mockImplementation(({ chainId }: EvmChain) => ({ getEnsAddress: lookups[chainId] }));
  root = createRoot(document.createElement('div'));
});

afterEach(async () => {
  await act(async () => root.unmount());
});

describe('useEvmAddressByDomainName', () => {
  it('asks only the chains with a Universal Resolver, with their configured RPC', async () => {
    lookups[1].mockResolvedValue(ADDRESS);

    expect(await resolve('capable.eth', [ETHEREUM, BASE])).toBe(ADDRESS);
    expect(getClient.mock.calls).toEqual([[ETHEREUM]]);
    expect(lookups[1]).toHaveBeenCalledWith({ name: 'capable.eth' });
  });

  it('skips the chains that do not know the name or fail', async () => {
    lookups[59144].mockResolvedValue(null);
    lookups[1].mockResolvedValue(ADDRESS);
    expect(await resolve('null-first.eth', [LINEA, ETHEREUM])).toBe(ADDRESS);

    lookups[59144].mockRejectedValue(new Error('RPC is down'));
    expect(await resolve('error-first.eth', [LINEA, ETHEREUM])).toBe(ADDRESS);
  });

  it('returns null for a name without an address', async () => {
    lookups[1].mockResolvedValue(null);

    expect(await resolve('unknown.eth', [ETHEREUM])).toBeNull();
  });

  it.each([undefined, '', 'hello', ADDRESS, 'tz3Lfm6CyfSTZ7EgMckptZZGiPxzs9GK59At'])(
    'does not send %p to an RPC',
    async value => {
      expect(await resolve(value, [ETHEREUM])).toBeUndefined();
      expect(getClient).not.toHaveBeenCalled();
    }
  );
});
