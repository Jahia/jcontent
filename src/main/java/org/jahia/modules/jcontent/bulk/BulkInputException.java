package org.jahia.modules.jcontent.bulk;

/**
 * The request of a bulk action is not valid: nothing was changed.
 */
public class BulkInputException extends RuntimeException {

    private static final long serialVersionUID = 1L;

    public BulkInputException(String message) {
        super(message);
    }
}
