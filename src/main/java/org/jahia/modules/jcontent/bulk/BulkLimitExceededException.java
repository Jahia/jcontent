package org.jahia.modules.jcontent.bulk;

/**
 * A bulk action was asked to change more items than one call may name: nothing was changed.
 */
public class BulkLimitExceededException extends BulkInputException {

    private static final long serialVersionUID = 1L;

    private final int count;
    private final int max;

    public BulkLimitExceededException(int count, int max) {
        super("A bulk action changes " + max + " items at most and was given " + count + ": split the selection.");
        this.count = count;
        this.max = max;
    }

    public int getCount() {
        return count;
    }

    public int getMax() {
        return max;
    }
}
