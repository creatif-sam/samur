// Amounts with the currency symbol: whole numbers drop the decimals ("₵1,250"),
// others keep two ("₵12.50"). Used by the app and by the server's notifications.
export function formatMoney(amount: number, symbol: string, locale?: string) {
  const rounded = Math.round(amount * 100) / 100
  const digits = Number.isInteger(rounded) ? 0 : 2
  const value = Math.abs(rounded).toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits })
  return `${rounded < 0 ? '-' : ''}${symbol}${value}`
}
