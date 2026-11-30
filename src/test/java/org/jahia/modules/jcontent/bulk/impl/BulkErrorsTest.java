package org.jahia.modules.jcontent.bulk.impl;

import org.jahia.modules.jcontent.bulk.BulkErrorCode;
import org.junit.Test;

import javax.jcr.AccessDeniedException;
import javax.jcr.ItemNotFoundException;
import javax.jcr.PathNotFoundException;
import javax.jcr.RepositoryException;
import javax.jcr.ValueFormatException;
import javax.jcr.lock.LockException;
import javax.jcr.nodetype.ConstraintViolationException;

import static org.jahia.modules.jcontent.bulk.impl.BulkErrors.codeOf;
import static org.jahia.modules.jcontent.bulk.impl.BulkErrors.messageOf;
import static org.junit.Assert.assertEquals;

public class BulkErrorsTest {

    @Test
    public void givesAStableCodeToWhatTheRepositoryThrows() {
        assertEquals(BulkErrorCode.NOT_FOUND, codeOf(new PathNotFoundException("/a")));
        assertEquals(BulkErrorCode.NOT_FOUND, codeOf(new ItemNotFoundException("uuid")));
        assertEquals(BulkErrorCode.ACCESS_DENIED, codeOf(new AccessDeniedException("/a")));
        assertEquals(BulkErrorCode.LOCKED, codeOf(new LockException("/a")));
        assertEquals(BulkErrorCode.INVALID_INPUT, codeOf(new ConstraintViolationException("Invalid value")));
        assertEquals(BulkErrorCode.INVALID_INPUT, codeOf(new ValueFormatException("not a date")));
        assertEquals(BulkErrorCode.ERROR, codeOf(new RepositoryException("storage")));
        assertEquals(BulkErrorCode.ERROR, codeOf(new IllegalStateException("bug")));
    }

    @Test
    public void keepsTheCodeAndTheMessageOfAnItemFailure() {
        BulkItemException error = new BulkItemException(BulkErrorCode.INVALID_TYPE, "The item is not a content item or a page.");

        assertEquals(BulkErrorCode.INVALID_TYPE, codeOf(error));
        assertEquals("The item is not a content item or a page.", messageOf(error));
    }

    @Test
    public void tellsWhyTheRepositoryRefusedAValue() {
        assertEquals("Invalid value for : title", messageOf(new ConstraintViolationException("Invalid value for : title")));
    }

    @Test
    public void doesNotRepeatTheOtherMessagesOfTheRepository() {
        assertEquals(BulkErrors.ACCESS_DENIED_MESSAGE, messageOf(new AccessDeniedException("/sites/secret/contents/a")));
        assertEquals(BulkErrors.NOT_FOUND_MESSAGE, messageOf(new PathNotFoundException("/sites/secret/contents/a")));
        assertEquals(BulkErrors.LOCKED_MESSAGE, messageOf(new LockException("locked by root")));
        assertEquals(BulkErrors.ERROR_MESSAGE, messageOf(new RepositoryException("jdbc:mysql://db/jahia")));
        assertEquals(BulkErrors.ERROR_MESSAGE, messageOf(new ConstraintViolationException()));
    }
}
