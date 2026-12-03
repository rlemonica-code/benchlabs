/** Junta classes CSS ignorando valores falsos. */
export const cx = (...parts: (string | false | null | undefined)[]): string => parts.filter(Boolean).join(' ');
