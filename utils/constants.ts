// Wording for names and notes of payments the app creates. Payments are classified by tags, see utils/finanz-tags.ts
export const PAYMENT_KEYWORDS = {
    RENT: 'mietzahlung',
    NEBENKOSTEN: 'nebenkosten',
} as const;

// Auto-apply tags for different payment types
// These tags match the FINANCE_TAGS categories in components/ui/tag-input.tsx
export const PAYMENT_TAGS = {
    RENT: ['Miete'],
    NEBENKOSTEN: ['Nebenkosten', 'Vorauszahlung'],
};
