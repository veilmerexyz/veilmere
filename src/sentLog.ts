// Recipients paid from this browser, kept locally. Used for the reuse warning and the lookalike address check.
const KEY = 'veilmere:sent'
export const sentList = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]
  } catch {
    return []
  }
}
export const recordSent = (...values: string[]) => localStorage.setItem(KEY, JSON.stringify([...sentList(), ...values.filter(Boolean)].slice(-500)))
export const countSent = (value: string) => sentList().filter((v) => v.toLowerCase() === value.toLowerCase()).length
