import { GetEnsAddressReturnType, isAddress } from 'viem';
import { normalize } from 'viem/ens';

import { getMessage } from 'lib/i18n';
import { useTypedSWR } from 'lib/swr';
import { getViemPublicClient } from 'temple/evm';
import { getViemChainByChainId } from 'temple/evm/utils';

import { EvmChain } from '../chains';
import { useEnabledEvmChains } from '../ready';

export const validateEvmContractAddress = (value: string) => (isAddress(value) ? true : getMessage('invalidAddress'));

/** `viem` resolves ENS names with the Universal Resolver, so a chain without one cannot be asked */
const isEnsCapableChain = ({ chainId }: EvmChain) =>
  Boolean(getViemChainByChainId(chainId)?.contracts?.ensUniversalResolver);

/** Any dot-separated text can be an ENS name. Addresses and unfinished input must not be sent to an RPC */
const isPossibleEnsName = (value: string | nullish) => Boolean(value?.includes('.'));

export function useEvmAddressByDomainName(domainName: string) {
  const enabledEvmChains = useEnabledEvmChains();

  return useTypedSWR(
    isPossibleEnsName(domainName)
      ? ['ens-address', domainName, ...enabledEvmChains.map(({ rpcBaseURL, chainId }) => `${chainId}_${rpcBaseURL}`)]
      : null,
    async () => {
      const results = await Promise.allSettled(
        enabledEvmChains
          .filter(isEnsCapableChain)
          .map(chain => getViemPublicClient(chain).getEnsAddress({ name: normalize(domainName) }))
      );

      return (
        results.find(
          (result): result is PromiseFulfilledResult<GetEnsAddressReturnType | null> =>
            result.status === 'fulfilled' && result.value !== null
        )?.value ?? null
      );
    },
    {
      dedupingInterval: 1000,
      shouldRetryOnError: false,
      revalidateOnFocus: false
    }
  );
}
