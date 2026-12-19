/**
 * Tells whether the server refused the unsaved values of a query.
 * The server refuses the values with a GraphQL error, and a network error says nothing about the values.
 * @param {object} [error] the Apollo error of the query
 * @returns {boolean} true when the error carries a GraphQL error
 */
export const isUnsavedValuesRefusal = error => Boolean(error?.graphQLErrors?.length);
