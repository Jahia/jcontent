package org.jahia.modules.jcontent.bulk.impl;

import org.jahia.modules.jcontent.bulk.BulkErrorCode;

/**
 * An item cannot be changed: the code and the message go to the report as they are.
 */
public class BulkItemException extends Exception {

    private static final long serialVersionUID = 1L;

    private final BulkErrorCode code;

    public BulkItemException(BulkErrorCode code, String message) {
        super(message);
        this.code = code;
    }

    public BulkErrorCode getCode() {
        return code;
    }
}
