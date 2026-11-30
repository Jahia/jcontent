package org.jahia.modules.jcontent.bulk;

/**
 * What a bulk action does with a list of tags or categories.
 */
public enum BulkValuesMode {
    /** Adds the values an item does not hold yet. */
    ADD,
    /** Replaces the values of an item. */
    REPLACE,
    /** Removes the values from an item. */
    REMOVE
}
