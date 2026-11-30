package org.jahia.modules.jcontent.bulk.impl;

import org.jahia.modules.jcontent.bulk.BulkErrorCode;

import javax.jcr.AccessDeniedException;
import javax.jcr.ItemNotFoundException;
import javax.jcr.PathNotFoundException;
import javax.jcr.ValueFormatException;
import javax.jcr.lock.LockException;
import javax.jcr.nodetype.ConstraintViolationException;
import javax.jcr.nodetype.NoSuchNodeTypeException;

/**
 * Turns what the repository throws for an item into the code and the message of the report.
 */
public final class BulkErrors {

    static final String NOT_FOUND_MESSAGE = "The item was not found.";
    static final String ACCESS_DENIED_MESSAGE = "You are not allowed to change this item.";
    static final String LOCKED_MESSAGE = "The item is locked.";
    static final String ERROR_MESSAGE = "The item could not be changed.";

    private BulkErrors() {
    }

    public static BulkErrorCode codeOf(Throwable error) {
        if (error instanceof BulkItemException) {
            return ((BulkItemException) error).getCode();
        }

        if (error instanceof PathNotFoundException || error instanceof ItemNotFoundException) {
            return BulkErrorCode.NOT_FOUND;
        }

        if (error instanceof AccessDeniedException) {
            return BulkErrorCode.ACCESS_DENIED;
        }

        if (error instanceof LockException) {
            return BulkErrorCode.LOCKED;
        }

        if (error instanceof ConstraintViolationException || error instanceof ValueFormatException || error instanceof NoSuchNodeTypeException) {
            return BulkErrorCode.INVALID_INPUT;
        }

        return BulkErrorCode.ERROR;
    }

    /**
     * @return what the editor reads. The message of the repository is given for a value it refused only: the
     *         other messages can name what the editor may not see.
     */
    public static String messageOf(Throwable error) {
        if (error instanceof BulkItemException) {
            return error.getMessage();
        }

        switch (codeOf(error)) {
            case NOT_FOUND:
                return NOT_FOUND_MESSAGE;
            case ACCESS_DENIED:
                return ACCESS_DENIED_MESSAGE;
            case LOCKED:
                return LOCKED_MESSAGE;
            case INVALID_INPUT:
                return error.getMessage() == null ? ERROR_MESSAGE : error.getMessage();
            default:
                return ERROR_MESSAGE;
        }
    }
}
