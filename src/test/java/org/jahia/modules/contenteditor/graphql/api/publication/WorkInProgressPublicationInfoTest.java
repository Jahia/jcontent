package org.jahia.modules.contenteditor.graphql.api.publication;

import org.junit.Test;

import java.util.Arrays;
import java.util.Collections;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

public class WorkInProgressPublicationInfoTest {

    @Test
    public void holdsBackEveryLanguageWhenAllContentIsInProgress() {
        assertTrue(WorkInProgressPublicationInfo.isWorkInProgressIn("ALL_CONTENT", null, "en"));
        assertTrue(WorkInProgressPublicationInfo.isWorkInProgressIn("ALL_CONTENT", Collections.singleton("fr"), "en"));
    }

    @Test
    public void holdsBackOnlyTheFlaggedLanguages() {
        assertTrue(WorkInProgressPublicationInfo.isWorkInProgressIn("LANGUAGES", Arrays.asList("en", "fr"), "fr"));
        assertFalse(WorkInProgressPublicationInfo.isWorkInProgressIn("LANGUAGES", Collections.singleton("fr"), "en"));
        assertFalse(WorkInProgressPublicationInfo.isWorkInProgressIn("LANGUAGES", null, "en"));
    }

    @Test
    public void holdsNothingBackWhenDisabledOrUnset() {
        assertFalse(WorkInProgressPublicationInfo.isWorkInProgressIn("DISABLED", Collections.singleton("en"), "en"));
        assertFalse(WorkInProgressPublicationInfo.isWorkInProgressIn(null, Collections.singleton("en"), "en"));
    }
}
