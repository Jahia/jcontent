package org.jahia.modules.jcontent.bulk.impl;

import javax.jcr.PropertyType;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Tells which properties a bulk action may change. The dialog offers its fields with the same rule
 * ({@code isBulkEditable} in {@code bulkFields.js}): keep the two in step.
 */
public final class BulkEligibility {

    private static final String RESIDUAL_NAME = "*";

    private static final List<String> SYSTEM_PREFIXES = Collections.unmodifiableList(Arrays.asList("jcr:", "j:", "mix:", "nt:", "rep:"));

    private static final Set<Integer> EDITABLE_TYPES = Collections.unmodifiableSet(new HashSet<>(Arrays.asList(
            PropertyType.STRING, PropertyType.BOOLEAN, PropertyType.DATE, PropertyType.LONG, PropertyType.DOUBLE,
            PropertyType.DECIMAL, PropertyType.REFERENCE, PropertyType.WEAKREFERENCE)));

    private BulkEligibility() {
    }

    /**
     * @param name         the name of the property definition, {@code *} for a residual one
     * @param requiredType the type of the definition, a constant of {@link PropertyType}
     * @param hidden       whether the definition is hidden
     * @param isProtected  whether the definition is protected
     * @return whether the property holds a value an editor types, chooses or picks: not a system property, a
     *         binary or a residual definition
     */
    public static boolean isBulkEditable(String name, int requiredType, boolean hidden, boolean isProtected) {
        return name != null
                && !hidden
                && !isProtected
                && !RESIDUAL_NAME.equals(name)
                && EDITABLE_TYPES.contains(requiredType)
                && SYSTEM_PREFIXES.stream().noneMatch(name::startsWith);
    }

    public static boolean isReference(int requiredType) {
        return requiredType == PropertyType.REFERENCE || requiredType == PropertyType.WEAKREFERENCE;
    }
}
