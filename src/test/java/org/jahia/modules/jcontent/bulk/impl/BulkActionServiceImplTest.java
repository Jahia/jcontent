package org.jahia.modules.jcontent.bulk.impl;

import org.jahia.modules.jcontent.bulk.BulkInputException;
import org.jahia.modules.jcontent.bulk.BulkLimitExceededException;
import org.jahia.modules.jcontent.bulk.BulkPropertyChange;
import org.jahia.modules.jcontent.bulk.BulkValuesMode;
import org.junit.Test;

import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.function.UnaryOperator;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertThrows;

/**
 * What the service refuses before it reads anything: the session source of these tests fails when it is asked.
 */
public class BulkActionServiceImplTest {

    private static final List<String> THREE_ITEMS = Arrays.asList("/sites/test/a", "/sites/test/b", "/sites/test/c");

    private final BulkActionServiceImpl service = new BulkActionServiceImpl(() -> 2, UnaryOperator.identity(), locale -> {
        throw new AssertionError("A refused call must not open a session");
    }, () -> "editor");

    @Test
    public void tellsTheLimit() {
        assertEquals(2, service.getMaxItems());
    }

    @Test
    public void refusesToTagMoreItemsThanTheLimit() {
        BulkLimitExceededException error = assertThrows(BulkLimitExceededException.class,
                () -> service.tag(THREE_ITEMS, BulkValuesMode.ADD, Collections.singletonList("sport"), Locale.ENGLISH));

        assertEquals(3, error.getCount());
        assertEquals(2, error.getMax());
    }

    @Test
    public void refusesToCategorizeMoreItemsThanTheLimit() {
        assertThrows(BulkLimitExceededException.class,
                () -> service.categorize(THREE_ITEMS, BulkValuesMode.REPLACE, Collections.emptyList(), null));
    }

    @Test
    public void refusesToSetPropertiesOnMoreItemsThanTheLimit() {
        assertThrows(BulkLimitExceededException.class,
                () -> service.setProperties(THREE_ITEMS, Collections.singletonList(BulkPropertyChange.clear("subtitle")), Locale.ENGLISH));
    }

    @Test
    public void refusesARequestThatIsNotValidBeforeItReadsAnItem() {
        List<String> items = Collections.singletonList("/sites/test/a");

        assertThrows(BulkInputException.class, () -> service.tag(items, BulkValuesMode.ADD, Collections.emptyList(), null));
        assertThrows(BulkInputException.class, () -> service.categorize(items, null, Collections.singletonList("/sites/systemsite/categories/a"), null));
        assertThrows(BulkInputException.class, () -> service.setProperties(items, Collections.emptyList(), null));
        assertThrows(BulkInputException.class, () -> service.setProperties(null, Collections.singletonList(BulkPropertyChange.clear("subtitle")), null));
    }
}
