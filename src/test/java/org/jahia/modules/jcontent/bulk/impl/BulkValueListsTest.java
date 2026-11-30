package org.jahia.modules.jcontent.bulk.impl;

import org.jahia.modules.jcontent.bulk.BulkValuesMode;
import org.junit.Test;

import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.stream.Collectors;

import static org.jahia.modules.jcontent.bulk.impl.BulkValueLists.merge;
import static org.jahia.modules.jcontent.bulk.impl.BulkValueLists.sameValues;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;

public class BulkValueListsTest {

    @Test
    public void addsWithoutDuplicatesAndKeepsTheOrder() {
        List<BulkValue> merged = merge(BulkValuesMode.ADD, values("sport", "event"), values("event", "news", "news"));

        assertEquals(Arrays.asList("sport", "event", "news"), keys(merged));
    }

    @Test
    public void keepsTheStoredValuesItAddsTo() {
        List<BulkValue> held = values("sport");

        assertSame(held.get(0), merge(BulkValuesMode.ADD, held, values("sport", "news")).get(0));
    }

    @Test
    public void replacesWithEachChosenValueOnce() {
        assertEquals(Collections.singletonList("archive"), keys(merge(BulkValuesMode.REPLACE, values("sport"), values("archive", "archive"))));
    }

    @Test
    public void replacesWithNothingToClear() {
        assertTrue(merge(BulkValuesMode.REPLACE, values("sport"), values()).isEmpty());
    }

    @Test
    public void removesTheChosenValuesOnly() {
        assertEquals(Collections.singletonList("event"), keys(merge(BulkValuesMode.REMOVE, values("sport", "event"), values("sport", "absent"))));
    }

    @Test
    public void leavesAnItemUnchangedWhenItHoldsEveryAddedValue() {
        List<BulkValue> held = values("sport", "event");

        assertTrue(sameValues(held, merge(BulkValuesMode.ADD, held, values("event"))));
        assertFalse(sameValues(held, merge(BulkValuesMode.ADD, held, values("event", "news"))));
    }

    @Test
    public void leavesAnItemUnchangedWhenItHoldsNoRemovedValue() {
        List<BulkValue> held = values("sport");

        assertTrue(sameValues(held, merge(BulkValuesMode.REMOVE, held, values("event"))));
        assertFalse(sameValues(held, merge(BulkValuesMode.REMOVE, held, values("sport"))));
    }

    @Test
    public void leavesAnItemUnchangedWhenItHoldsTheReplacingValuesInTheSameOrder() {
        List<BulkValue> held = values("sport", "event");

        assertTrue(sameValues(held, merge(BulkValuesMode.REPLACE, held, values("sport", "event"))));
        assertFalse(sameValues(held, merge(BulkValuesMode.REPLACE, held, values("event", "sport"))));
        assertTrue(sameValues(values(), merge(BulkValuesMode.REPLACE, values(), values())));
    }

    @Test
    public void comparesByTheKeyAndNotByTheSpelling() {
        List<BulkValue> held = Collections.singletonList(new BulkValue("1.5", "1.50"));
        List<BulkValue> entered = Collections.singletonList(new BulkValue("1.5", "1.5"));

        assertTrue(sameValues(held, merge(BulkValuesMode.ADD, held, entered)));
        assertTrue(sameValues(held, merge(BulkValuesMode.REPLACE, held, entered)));
    }

    private static List<BulkValue> values(String... keys) {
        return Arrays.stream(keys).map(key -> new BulkValue(key, key)).collect(Collectors.toList());
    }

    private static List<String> keys(List<BulkValue> values) {
        return values.stream().map(BulkValue::getKey).collect(Collectors.toList());
    }
}
