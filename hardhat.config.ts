import type { HardhatUserConfig } from 'hardhat/config'

// Only used to compile contracts/ and to run an in-process EVM for tests.
const config: HardhatUserConfig = {
  solidity: '0.8.28',
  paths: { sources: './contracts', artifacts: './artifacts', cache: './cache-hh' },
}
export default config
