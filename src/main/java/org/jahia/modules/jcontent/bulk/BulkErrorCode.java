package org.jahia.modules.jcontent.bulk;

/**
 * Why an item could not be changed. The names are part of the API: they do not change.
 */
public enum BulkErrorCode {
    /** The item does not exist, or the current user cannot read it. */
    NOT_FOUND,
    /** The current user may not change the item, or may not write the language. */
    ACCESS_DENIED,
    /** The item is not a content item or a page. */
    INVALID_TYPE,
    /** The change does not apply to the item: unknown property, wrong value, constraint. */
    INVALID_INPUT,
    /** The item is locked. */
    LOCKED,
    /** Any other failure. */
    ERROR
}
