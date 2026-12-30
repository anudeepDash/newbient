/*
 * The site and app are in English only. t('Hi {name}', { name }) fills the
 * {placeholders} in a line of text; with no values it returns the text as is.
 */
export function t(text, vars) {
    if (!vars) return text;
    return text.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? String(vars[k]) : m));
}

export const translate = t;

export const useT = () => t;
