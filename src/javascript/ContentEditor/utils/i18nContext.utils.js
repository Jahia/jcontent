/**
 * Tells whether the editor keeps changes that the form of a language must show: the changes of that language, or the
 * changes of a field that all languages share.
 * @param {object} i18nContext the changes that the editor keeps between language switches
 * @param {string} lang the language of the form
 * @returns {boolean} true when the form of the language has changes to restore
 */
export const hasLanguageChanges = (i18nContext, lang) => Boolean(i18nContext.shared || i18nContext[lang]);
