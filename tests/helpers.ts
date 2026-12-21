import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts'
export const generateAccount = () => privateKeyToAccount(generatePrivateKey())
