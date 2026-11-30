// Format number with thousand separators and 2 decimal places
export function formatCurrency(value: number, currency?: string): string {
  // If no currency is provided, return just the formatted number
  const formattedNumber = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
  
  if (!currency) return formattedNumber;
  
  // Extract just the currency code from formats like "USD - United States Dollar"
  const currencyCode = currency.split(' - ')[0];
  
  // Place currency code before the amount without a space
  return `${currencyCode}${formattedNumber}`;
}

// Strip a "USD - United States Dollar" style value down to its code
export function currencyCode(currency?: string | null): string {
  return (currency || '').split(' - ')[0];
}

// "12,500.00 NGN" – amount followed by the business currency code
export function formatMoney(value: number, currency?: string | null): string {
  const code = currencyCode(currency);
  return code ? `${formatCurrency(value)} ${code}` : formatCurrency(value);
}

// Short axis/label format: 1.2k, 3.4M
export function formatCompact(value: number): string {
  return new Intl.NumberFormat('en-US', {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value);
}


// Build a safe "contains" pattern for PostgREST ilike filters: escapes the
// LIKE wildcards (% and _) and the backslash so user input is matched literally.
export function ilikeContains(term: string): string {
  return `%${term.trim().replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

// Quote a value for use inside a PostgREST or() filter (handles commas,
// parentheses and quotes in user input).
export function quotePostgrestValue(value: string): string {
  return `"${value.replace(/[\\"]/g, (c) => `\\${c}`)}"`;
}
