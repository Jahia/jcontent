package org.jahia.modules.jcontent.bulk.impl;

import org.jahia.modules.jcontent.bulk.BulkErrorCode;
import org.junit.Test;

import javax.jcr.PropertyType;
import java.math.BigDecimal;
import java.util.Calendar;

import static org.jahia.modules.jcontent.bulk.impl.BulkValueCoercer.coerce;
import static org.jahia.modules.jcontent.bulk.impl.BulkValueCoercer.keyOf;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotEquals;
import static org.junit.Assert.assertThrows;

public class BulkValueCoercerTest {

    @Test
    public void keepsATextAsItIs() throws BulkItemException {
        BulkValue value = coerce(PropertyType.STRING, " a, b ");

        assertEquals(" a, b ", value.getPayload());
        assertEquals(" a, b ", value.getKey());
    }

    @Test
    public void readsABoolean() throws BulkItemException {
        assertEquals(Boolean.TRUE, coerce(PropertyType.BOOLEAN, "TRUE").getPayload());
        assertEquals(Boolean.FALSE, coerce(PropertyType.BOOLEAN, " false ").getPayload());
        assertInvalid(PropertyType.BOOLEAN, "yes");
    }

    @Test
    public void readsTheNumbersOfEachType() throws BulkItemException {
        assertEquals(42L, coerce(PropertyType.LONG, " 42 ").getPayload());
        assertEquals(1.5d, coerce(PropertyType.DOUBLE, "1.5").getPayload());
        assertEquals(new BigDecimal("12.30"), coerce(PropertyType.DECIMAL, "12.30").getPayload());
    }

    @Test
    public void refusesWhatIsNotANumberOfTheType() {
        assertInvalid(PropertyType.LONG, "12.5");
        assertInvalid(PropertyType.LONG, "twelve");
        assertInvalid(PropertyType.LONG, "");
        assertInvalid(PropertyType.DOUBLE, "NaN");
        assertInvalid(PropertyType.DOUBLE, "Infinity");
        assertInvalid(PropertyType.DECIMAL, "1,5");
    }

    @Test
    public void comparesANumberByItsValue() throws BulkItemException {
        assertEquals(coerce(PropertyType.DECIMAL, "1.50").getKey(), coerce(PropertyType.DECIMAL, "1.5").getKey());
        assertEquals(coerce(PropertyType.DOUBLE, "2").getKey(), coerce(PropertyType.DOUBLE, "2.0").getKey());
        assertEquals(coerce(PropertyType.DECIMAL, "0.00").getKey(), coerce(PropertyType.DECIMAL, "0").getKey());
        assertNotEquals(coerce(PropertyType.LONG, "10").getKey(), coerce(PropertyType.LONG, "100").getKey());
    }

    @Test
    public void readsADateWithItsOffset() throws BulkItemException {
        Calendar date = (Calendar) coerce(PropertyType.DATE, "2026-01-31T00:00:00.000+01:00").getPayload();

        assertEquals(1769814000000L, date.getTimeInMillis());
        assertEquals(3600000, date.getTimeZone().getRawOffset());
    }

    @Test
    public void comparesADateByItsInstant() throws BulkItemException {
        assertEquals(coerce(PropertyType.DATE, "2026-01-30T23:00:00.000Z").getKey(), coerce(PropertyType.DATE, "2026-01-31T00:00:00.000+01:00").getKey());
    }

    @Test
    public void refusesADateWithoutATimeOrAnOffset() {
        assertInvalid(PropertyType.DATE, "2026-01-31");
        assertInvalid(PropertyType.DATE, "2026-01-31T00:00:00");
        assertInvalid(PropertyType.DATE, "tomorrow");
    }

    @Test
    public void refusesAMissingValueAndATypeThatIsNotEditable() {
        assertInvalid(PropertyType.STRING, null);
        assertInvalid(PropertyType.BINARY, "abc");
    }

    @Test
    public void comparesAStoredValueItCannotReadByItsText() {
        assertEquals("1.5", keyOf(PropertyType.DECIMAL, "1.50"));
        assertEquals("not a date", keyOf(PropertyType.DATE, "not a date"));
        assertEquals("f5e8a3c2", keyOf(PropertyType.WEAKREFERENCE, "f5e8a3c2"));
    }

    private static void assertInvalid(int type, String text) {
        BulkItemException error = assertThrows(BulkItemException.class, () -> coerce(type, text));
        assertEquals(BulkErrorCode.INVALID_INPUT, error.getCode());
    }
}
