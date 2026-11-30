package org.jahia.modules.jcontent.bulk;

/**
 * What a change does with the values a multiple property already holds.
 */
public enum BulkMultipleMode {
    /** Replaces the values of the property. */
    REPLACE,
    /** Adds the values the property does not hold yet. */
    APPEND
}
