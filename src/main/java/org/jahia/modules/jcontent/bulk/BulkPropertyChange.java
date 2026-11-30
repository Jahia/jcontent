package org.jahia.modules.jcontent.bulk;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * One change of a bulk action: the values a property takes, or its removal.
 */
public final class BulkPropertyChange {

    private final String name;
    private final List<String> values;
    private final boolean clear;
    private final BulkMultipleMode mode;
    private final List<String> languages;

    /**
     * @param name      the name of the property
     * @param values    the values as text: one for a single property, one or more for a multiple property. A
     *                  date is an ISO 8601 date and time with its offset, a reference is the identifier or the
     *                  path of the item it points to. Ignored when {@code clear} is set.
     * @param clear     whether the property is removed
     * @param mode      what to do with the values a multiple property holds, {@link BulkMultipleMode#REPLACE}
     *                  when {@code null}
     * @param languages the language codes a translated property is written in; empty or {@code null} to write
     *                  the language of the call
     */
    public BulkPropertyChange(String name, List<String> values, boolean clear, BulkMultipleMode mode, List<String> languages) {
        this.name = name;
        this.values = copyOf(values);
        this.clear = clear;
        this.mode = mode == null ? BulkMultipleMode.REPLACE : mode;
        this.languages = copyOf(languages);
    }

    public static BulkPropertyChange set(String name, List<String> values) {
        return new BulkPropertyChange(name, values, false, BulkMultipleMode.REPLACE, null);
    }

    public static BulkPropertyChange append(String name, List<String> values) {
        return new BulkPropertyChange(name, values, false, BulkMultipleMode.APPEND, null);
    }

    public static BulkPropertyChange clear(String name) {
        return new BulkPropertyChange(name, null, true, BulkMultipleMode.REPLACE, null);
    }

    /**
     * @return this change, written in the given languages
     */
    public BulkPropertyChange in(List<String> languageCodes) {
        return new BulkPropertyChange(name, values, clear, mode, languageCodes);
    }

    private static List<String> copyOf(List<String> list) {
        return list == null ? Collections.emptyList() : Collections.unmodifiableList(new ArrayList<>(list));
    }

    public String getName() {
        return name;
    }

    public List<String> getValues() {
        return values;
    }

    public boolean isClear() {
        return clear;
    }

    public BulkMultipleMode getMode() {
        return mode;
    }

    public List<String> getLanguages() {
        return languages;
    }
}
