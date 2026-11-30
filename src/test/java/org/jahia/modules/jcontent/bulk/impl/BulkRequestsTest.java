package org.jahia.modules.jcontent.bulk.impl;

import org.jahia.modules.jcontent.bulk.BulkInputException;
import org.jahia.modules.jcontent.bulk.BulkLimitExceededException;
import org.jahia.modules.jcontent.bulk.BulkPropertyChange;
import org.jahia.modules.jcontent.bulk.BulkValuesMode;
import org.junit.Test;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.function.UnaryOperator;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertThrows;
import static org.junit.Assert.assertTrue;

public class BulkRequestsTest {

    @Test
    public void readsTheConfiguredLimit() {
        assertEquals(250, BulkLimit.parse("250"));
        assertEquals(250, BulkLimit.parse(" 250 "));
        assertEquals(250, BulkLimit.parse(250));
    }

    @Test
    public void fallsBackToTheDefaultLimit() {
        for (Object configured : Arrays.asList("abc", "0", "-5", "12.5", "")) {
            assertEquals(String.valueOf(configured), BulkLimit.DEFAULT_MAX_ITEMS, BulkLimit.parse(configured));
        }

        assertEquals(BulkLimit.DEFAULT_MAX_ITEMS, BulkLimit.parse(null));
    }

    @Test
    public void acceptsACallAtTheLimit() {
        assertEquals(Arrays.asList("/a", "/b"), BulkRequests.items(Arrays.asList("/a", "/b"), 2));
    }

    @Test
    public void refusesACallOverTheLimitEntirely() {
        BulkLimitExceededException error = assertThrows(BulkLimitExceededException.class,
                () -> BulkRequests.items(Arrays.asList("/a", "/b", "/c"), 2));

        assertEquals(3, error.getCount());
        assertEquals(2, error.getMax());
        assertTrue(error.getMessage(), error.getMessage().contains("2 items at most"));
    }

    @Test
    public void countsTheItemsOfTheCallBeforeItRemovesTheDuplicates() {
        assertThrows(BulkLimitExceededException.class, () -> BulkRequests.items(Arrays.asList("/a", "/a", "/a"), 2));
    }

    @Test
    public void dealsWithAnItemOnce() {
        assertEquals(Arrays.asList("/b", "/a"), BulkRequests.items(Arrays.asList("/b", "/a", "/b"), 10));
    }

    @Test
    public void refusesAMissingItem() {
        assertThrows(BulkInputException.class, () -> BulkRequests.items(null, 10));
        assertThrows(BulkInputException.class, () -> BulkRequests.items(Arrays.asList("/a", " "), 10));
        assertThrows(BulkInputException.class, () -> BulkRequests.items(Arrays.asList("/a", null), 10));
    }

    @Test
    public void normalizesTheValuesAndKeepsEachOnce() {
        UnaryOperator<String> lowerCase = value -> value.trim().toLowerCase();

        assertEquals(Arrays.asList("sport", "news"), BulkRequests.values(BulkValuesMode.ADD, Arrays.asList(" Sport", "news", "SPORT", " ", null), lowerCase));
    }

    @Test
    public void leavesOutAValueTheNormalizationRefuses() {
        assertEquals(Collections.singletonList("news"), BulkRequests.values(BulkValuesMode.ADD, Arrays.asList("bad", "news"), value -> "bad".equals(value) ? null : value));
    }

    @Test
    public void needsAValueToAddOrRemoveButNotToReplace() {
        assertThrows(BulkInputException.class, () -> BulkRequests.values(BulkValuesMode.ADD, Collections.emptyList(), UnaryOperator.identity()));
        assertThrows(BulkInputException.class, () -> BulkRequests.values(BulkValuesMode.REMOVE, null, UnaryOperator.identity()));
        assertTrue(BulkRequests.values(BulkValuesMode.REPLACE, null, UnaryOperator.identity()).isEmpty());
    }

    @Test
    public void needsAMode() {
        assertThrows(BulkInputException.class, () -> BulkRequests.values(null, Collections.singletonList("sport"), UnaryOperator.identity()));
    }

    @Test
    public void refusesTooManyValues() {
        List<String> values = new ArrayList<>(Collections.nCopies(BulkRequests.MAX_VALUES + 1, "sport"));

        assertThrows(BulkInputException.class, () -> BulkRequests.values(BulkValuesMode.ADD, values, UnaryOperator.identity()));
    }

    @Test
    public void acceptsAChangeThatSetsOrClears() {
        List<BulkPropertyChange> changes = Arrays.asList(
                BulkPropertyChange.set("title", Collections.singletonList("Hello")).in(Arrays.asList("en", "fr_CH")),
                BulkPropertyChange.append("keywords", Arrays.asList("a", "b")),
                BulkPropertyChange.clear("subtitle"));

        assertEquals(changes, BulkRequests.changes(changes));
    }

    @Test
    public void needsAtLeastOneChange() {
        assertThrows(BulkInputException.class, () -> BulkRequests.changes(null));
        assertThrows(BulkInputException.class, () -> BulkRequests.changes(Collections.emptyList()));
    }

    @Test
    public void refusesAChangeWithoutAPropertyOrAValue() {
        assertInvalid(BulkPropertyChange.set(" ", Collections.singletonList("Hello")));
        assertInvalid(BulkPropertyChange.set("title", Collections.emptyList()));
        assertInvalid(BulkPropertyChange.set("title", null));
        assertInvalid(BulkPropertyChange.set("title", Arrays.asList("Hello", null)));
    }

    @Test
    public void refusesTwoChangesOfTheSameProperty() {
        assertThrows(BulkInputException.class, () -> BulkRequests.changes(Arrays.asList(
                BulkPropertyChange.set("title", Collections.singletonList("Hello")), BulkPropertyChange.clear("title"))));
    }

    @Test
    public void refusesWhatIsNotALanguageCode() {
        assertTrue(BulkRequests.isLanguageCode("en"));
        assertTrue(BulkRequests.isLanguageCode("pt_BR"));
        assertFalse(BulkRequests.isLanguageCode("en/../fr"));
        assertFalse(BulkRequests.isLanguageCode(""));
        assertInvalid(BulkPropertyChange.clear("title").in(Collections.singletonList("en,fr")));
        assertInvalid(BulkPropertyChange.clear("title").in(Collections.singletonList(null)));
    }

    @Test
    public void refusesTooManyChanges() {
        List<BulkPropertyChange> changes = new ArrayList<>();
        for (int i = 0; i <= BulkRequests.MAX_CHANGES; i++) {
            changes.add(BulkPropertyChange.clear("property" + i));
        }

        assertThrows(BulkInputException.class, () -> BulkRequests.changes(changes));
    }

    private static void assertInvalid(BulkPropertyChange change) {
        assertThrows(BulkInputException.class, () -> BulkRequests.changes(Collections.singletonList(change)));
    }
}
