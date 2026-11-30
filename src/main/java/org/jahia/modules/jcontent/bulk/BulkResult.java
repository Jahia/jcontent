package org.jahia.modules.jcontent.bulk;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * What a bulk action did with each item. Every item of the call is in exactly one of the three lists; the saved
 * and unchanged items are given as the caller named them.
 */
public final class BulkResult {

    private final List<String> saved;
    private final List<String> unchanged;
    private final List<BulkFailure> failed;

    public BulkResult(List<String> saved, List<String> unchanged, List<BulkFailure> failed) {
        this.saved = Collections.unmodifiableList(new ArrayList<>(saved));
        this.unchanged = Collections.unmodifiableList(new ArrayList<>(unchanged));
        this.failed = Collections.unmodifiableList(new ArrayList<>(failed));
    }

    /**
     * @return the items that were changed and saved
     */
    public List<String> getSaved() {
        return saved;
    }

    /**
     * @return the items that already were in the wanted state: they were not written
     */
    public List<String> getUnchanged() {
        return unchanged;
    }

    /**
     * @return the items that could not be changed
     */
    public List<BulkFailure> getFailed() {
        return failed;
    }
}
