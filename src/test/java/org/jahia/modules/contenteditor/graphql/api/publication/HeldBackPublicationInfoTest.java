package org.jahia.modules.contenteditor.graphql.api.publication;

import org.jahia.services.content.PublicationInfo;
import org.junit.Test;

import java.util.Arrays;
import java.util.Collections;

import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

public class HeldBackPublicationInfoTest {

    @Test
    public void holdsBackEveryLanguageWhenAllContentIsInProgress() {
        assertTrue(HeldBackPublicationInfo.isWorkInProgressIn("ALL_CONTENT", null, "en"));
        assertTrue(HeldBackPublicationInfo.isWorkInProgressIn("ALL_CONTENT", Collections.singleton("fr"), "en"));
    }

    @Test
    public void holdsBackOnlyTheFlaggedLanguages() {
        assertTrue(HeldBackPublicationInfo.isWorkInProgressIn("LANGUAGES", Arrays.asList("en", "fr"), "fr"));
        assertFalse(HeldBackPublicationInfo.isWorkInProgressIn("LANGUAGES", Collections.singleton("fr"), "en"));
        assertFalse(HeldBackPublicationInfo.isWorkInProgressIn("LANGUAGES", null, "en"));
    }

    @Test
    public void holdsNothingBackWhenDisabledOrUnset() {
        assertFalse(HeldBackPublicationInfo.isWorkInProgressIn("DISABLED", Collections.singleton("en"), "en"));
        assertFalse(HeldBackPublicationInfo.isWorkInProgressIn(null, Collections.singleton("en"), "en"));
    }

    @Test
    public void holdsBackLockedAndWorkInProgressContent() {
        assertTrue(HeldBackPublicationInfo.isHeldBack(PublicationInfo.MODIFIED, true, false));
        assertTrue(HeldBackPublicationInfo.isHeldBack(PublicationInfo.NOT_PUBLISHED, false, true));
        assertFalse(HeldBackPublicationInfo.isHeldBack(PublicationInfo.MODIFIED, false, false));
    }

    @Test
    public void holdsBackContentMissingAnotherMandatoryLanguage() {
        assertTrue(HeldBackPublicationInfo.isHeldBack(PublicationInfo.MANDATORY_LANGUAGE_VALID, false, false));
        // The service reports this one itself.
        assertFalse(HeldBackPublicationInfo.isHeldBack(PublicationInfo.MANDATORY_LANGUAGE_UNPUBLISHABLE, false, false));
    }

    @Test
    public void carriesTheReasonAndIsNeverPublishable() {
        HeldBackPublicationInfo info = new HeldBackPublicationInfo("id", "/sites/a/home/b", "b", null, "en",
            PublicationInfo.MODIFIED, true, false, "root", "/sites/a/home", 0, null, null);

        assertTrue(info.isLocked());
        assertFalse(info.isWorkInProgress());
        assertFalse(info.isPublishable());
    }
}
