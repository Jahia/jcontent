package org.jahia.modules.jcontent.bulk.impl;

import org.jahia.modules.jcontent.bulk.BulkValuesMode;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Computes the values a multiple property ends up with, and tells whether that changes the property.
 */
public final class BulkValueLists {

    private BulkValueLists() {
    }

    /**
     * @param mode   what to do with the chosen values
     * @param held   the values the property holds, in their order
     * @param chosen the values of the request
     * @return the values the property ends up with: the held values keep their order, a value is added once
     */
    public static List<BulkValue> merge(BulkValuesMode mode, List<BulkValue> held, List<BulkValue> chosen) {
        List<BulkValue> result = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        if (mode == BulkValuesMode.REMOVE) {
            chosen.forEach(value -> seen.add(value.getKey()));
            held.stream().filter(value -> !seen.contains(value.getKey())).forEach(result::add);
            return result;
        }

        if (mode == BulkValuesMode.ADD) {
            result.addAll(held);
            held.forEach(value -> seen.add(value.getKey()));
        }

        chosen.stream().filter(value -> seen.add(value.getKey())).forEach(result::add);
        return result;
    }

    /**
     * @return whether the two lists hold the same values in the same order
     */
    public static boolean sameValues(List<BulkValue> first, List<BulkValue> second) {
        if (first.size() != second.size()) {
            return false;
        }

        for (int i = 0; i < first.size(); i++) {
            if (!first.get(i).getKey().equals(second.get(i).getKey())) {
                return false;
            }
        }

        return true;
    }
}
