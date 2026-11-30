package org.jahia.modules.jcontent.bulk.impl;

/**
 * A value of a property, with the key that tells whether two values are the same: a date or a number has
 * several spellings.
 */
public final class BulkValue {

    private final String key;
    private final Object payload;

    /**
     * @param key     what the value is compared by
     * @param payload what is written: the typed value of an entered text, or the stored value of the repository
     */
    public BulkValue(String key, Object payload) {
        this.key = key;
        this.payload = payload;
    }

    public String getKey() {
        return key;
    }

    public Object getPayload() {
        return payload;
    }
}
