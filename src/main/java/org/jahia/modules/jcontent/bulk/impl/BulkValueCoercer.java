package org.jahia.modules.jcontent.bulk.impl;

import org.jahia.modules.jcontent.bulk.BulkErrorCode;

import javax.jcr.PropertyType;
import java.math.BigDecimal;
import java.time.DateTimeException;
import java.time.OffsetDateTime;
import java.util.GregorianCalendar;

/**
 * Turns the text of a value into the typed value of a property, and refuses a text the type does not accept.
 * References are not dealt with here: the item they point to has to be read.
 */
public final class BulkValueCoercer {

    private BulkValueCoercer() {
    }

    /**
     * @param requiredType the type of the property, a constant of {@link PropertyType}
     * @param text         the value as text
     * @return the value to write: a {@code String}, {@code Boolean}, {@code Long}, {@code Double},
     *         {@code BigDecimal} or {@code Calendar} payload
     * @throws BulkItemException when the type does not accept the text
     */
    public static BulkValue coerce(int requiredType, String text) throws BulkItemException {
        if (text == null) {
            throw invalid("A value is missing.");
        }

        try {
            switch (requiredType) {
                case PropertyType.STRING:
                    return new BulkValue(text, text);
                case PropertyType.BOOLEAN:
                    return ofBoolean(text.trim());
                case PropertyType.LONG:
                    Long number = Long.valueOf(text.trim());
                    return new BulkValue(number.toString(), number);
                case PropertyType.DOUBLE:
                    return ofDouble(text.trim());
                case PropertyType.DECIMAL:
                    BigDecimal decimal = new BigDecimal(text.trim());
                    return new BulkValue(numberKey(decimal), decimal);
                case PropertyType.DATE:
                    OffsetDateTime date = OffsetDateTime.parse(text.trim());
                    return new BulkValue(Long.toString(date.toInstant().toEpochMilli()), GregorianCalendar.from(date.toZonedDateTime()));
                default:
                    throw invalid("Values of the type " + PropertyType.nameFromValue(requiredType) + " cannot be changed in bulk.");
            }
        } catch (NumberFormatException e) {
            throw invalid("\"" + text + "\" is not a number of the type " + PropertyType.nameFromValue(requiredType) + ".");
        } catch (DateTimeException e) {
            throw invalid("\"" + text + "\" is not a date and time with its offset, as 2026-01-31T00:00:00.000Z.");
        }
    }

    /**
     * @param requiredType the type of the property
     * @param stored       a value the repository holds, as text
     * @return what the stored value is compared by; the text itself when the type does not read it
     */
    public static String keyOf(int requiredType, String stored) {
        try {
            return coerce(requiredType, stored).getKey();
        } catch (BulkItemException e) {
            return stored;
        }
    }

    private static BulkValue ofBoolean(String text) throws BulkItemException {
        if (!"true".equalsIgnoreCase(text) && !"false".equalsIgnoreCase(text)) {
            throw invalid("\"" + text + "\" is not true or false.");
        }

        Boolean value = Boolean.valueOf(text);
        return new BulkValue(value.toString(), value);
    }

    private static BulkValue ofDouble(String text) {
        Double value = Double.valueOf(text);
        if (value.isNaN() || value.isInfinite()) {
            throw new NumberFormatException(text);
        }

        return new BulkValue(numberKey(BigDecimal.valueOf(value)), value);
    }

    // 1.50 and 1.5 are the same number.
    private static String numberKey(BigDecimal number) {
        return number.signum() == 0 ? "0" : number.stripTrailingZeros().toPlainString();
    }

    private static BulkItemException invalid(String message) {
        return new BulkItemException(BulkErrorCode.INVALID_INPUT, message);
    }
}
