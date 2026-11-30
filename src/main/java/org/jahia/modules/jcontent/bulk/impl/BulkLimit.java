package org.jahia.modules.jcontent.bulk.impl;

import org.jahia.modules.jcontent.bulk.BulkLimitExceededException;

/**
 * The most items one bulk call may name. The dialog reads the same configuration key with the same rule
 * ({@code bulkLimit.js}).
 */
public final class BulkLimit {

    public static final String CONFIG_KEY = "bulkActionsMaxItems";

    public static final int DEFAULT_MAX_ITEMS = 1000;

    private BulkLimit() {
    }

    /**
     * @param configured the value of the configuration, may be {@code null}
     * @return the configured limit, {@link #DEFAULT_MAX_ITEMS} when it is absent or not a positive integer
     */
    public static int parse(Object configured) {
        if (configured == null) {
            return DEFAULT_MAX_ITEMS;
        }

        try {
            int max = Integer.parseInt(configured.toString().trim());
            return max > 0 ? max : DEFAULT_MAX_ITEMS;
        } catch (NumberFormatException e) {
            return DEFAULT_MAX_ITEMS;
        }
    }

    /**
     * @throws BulkLimitExceededException when {@code count} items are more than one call may name
     */
    public static void check(int count, int max) {
        if (count > max) {
            throw new BulkLimitExceededException(count, max);
        }
    }
}
