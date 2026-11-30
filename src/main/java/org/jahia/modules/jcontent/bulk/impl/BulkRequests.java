package org.jahia.modules.jcontent.bulk.impl;

import org.jahia.modules.jcontent.bulk.BulkInputException;
import org.jahia.modules.jcontent.bulk.BulkPropertyChange;
import org.jahia.modules.jcontent.bulk.BulkValuesMode;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.function.UnaryOperator;
import java.util.regex.Pattern;

/**
 * Checks what a bulk call asks for, before any item is read: a request that is refused here changes nothing.
 */
public final class BulkRequests {

    /** The most properties one call changes. */
    public static final int MAX_CHANGES = 50;

    /** The most values one call gives to a property, and the most tags or categories. */
    public static final int MAX_VALUES = 500;

    /** The most languages one change is written in. */
    public static final int MAX_LANGUAGES = 100;

    private static final Pattern LANGUAGE_CODE = Pattern.compile("[a-zA-Z]{2,8}([_-][a-zA-Z0-9]{1,8}){0,3}");

    private BulkRequests() {
    }

    /**
     * @param items the items of the call, as paths or identifiers
     * @param max   the most items one call may name
     * @return the items, each once, in their order
     * @throws org.jahia.modules.jcontent.bulk.BulkLimitExceededException when the call names more than {@code max} items
     * @throws BulkInputException when an item is missing
     */
    public static List<String> items(List<String> items, int max) {
        if (items == null) {
            throw new BulkInputException("The items to change are missing.");
        }

        BulkLimit.check(items.size(), max);
        Set<String> distinct = new LinkedHashSet<>();
        for (String item : items) {
            if (isBlank(item)) {
                throw new BulkInputException("An item to change has no path or identifier.");
            }

            distinct.add(item);
        }

        return new ArrayList<>(distinct);
    }

    /**
     * @param mode      what to do with the values
     * @param values    the tags, or the categories, of the call
     * @param normalize what turns a value into the form it is stored in; a value it turns into nothing is left out
     * @return the values, each once, in their order
     * @throws BulkInputException when the mode is missing, or when it needs a value and none is given
     */
    public static List<String> values(BulkValuesMode mode, List<String> values, UnaryOperator<String> normalize) {
        if (mode == null) {
            throw new BulkInputException("The mode is missing: ADD, REPLACE or REMOVE.");
        }

        Set<String> distinct = new LinkedHashSet<>();
        if (values != null) {
            checkCount(values.size(), MAX_VALUES, "values");
            for (String value : values) {
                String normalized = isBlank(value) ? null : normalize.apply(value);
                if (!isBlank(normalized)) {
                    distinct.add(normalized);
                }
            }
        }

        if (distinct.isEmpty() && mode != BulkValuesMode.REPLACE) {
            throw new BulkInputException("At least one value is needed to add or remove.");
        }

        return new ArrayList<>(distinct);
    }

    /**
     * @param changes the changes of the call
     * @return the changes
     * @throws BulkInputException when there is no change, when two changes name the same property, or when a
     *                            change has no property, no value to set, or a language that is not a language code
     */
    public static List<BulkPropertyChange> changes(List<BulkPropertyChange> changes) {
        if (changes == null || changes.isEmpty()) {
            throw new BulkInputException("At least one change is needed.");
        }

        checkCount(changes.size(), MAX_CHANGES, "changes");
        Set<String> names = new HashSet<>();
        for (BulkPropertyChange change : changes) {
            if (change == null || isBlank(change.getName())) {
                throw new BulkInputException("A change has no property name.");
            }

            if (!names.add(change.getName())) {
                throw new BulkInputException("The property " + change.getName() + " is changed twice.");
            }

            checkValues(change);
            checkLanguages(change);
        }

        return changes;
    }

    private static void checkValues(BulkPropertyChange change) {
        if (change.isClear()) {
            return;
        }

        if (change.getValues().isEmpty() || change.getValues().contains(null)) {
            throw new BulkInputException("The property " + change.getName() + " has no value: give a value, or clear the property.");
        }

        checkCount(change.getValues().size(), MAX_VALUES, "values");
    }

    private static void checkLanguages(BulkPropertyChange change) {
        checkCount(change.getLanguages().size(), MAX_LANGUAGES, "languages");
        for (String language : change.getLanguages()) {
            if (!isLanguageCode(language)) {
                throw new BulkInputException("The property " + change.getName() + " names a language that is not a language code.");
            }
        }
    }

    public static boolean isLanguageCode(String language) {
        return language != null && LANGUAGE_CODE.matcher(language).matches();
    }

    private static void checkCount(int count, int max, String what) {
        if (count > max) {
            throw new BulkInputException("A bulk action takes " + max + " " + what + " at most and was given " + count + ".");
        }
    }

    private static boolean isBlank(String text) {
        return text == null || text.trim().isEmpty();
    }
}
