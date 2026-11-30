package org.jahia.modules.jcontent.bulk;

/**
 * An item a bulk action could not change.
 */
public final class BulkFailure {

    private final String item;
    private final String path;
    private final String name;
    private final BulkErrorCode code;
    private final String message;

    public BulkFailure(String item, String path, String name, BulkErrorCode code, String message) {
        this.item = item;
        this.path = path;
        this.name = name;
        this.code = code;
        this.message = message;
    }

    /**
     * @return the item as the caller named it, a path or an identifier
     */
    public String getItem() {
        return item;
    }

    /**
     * @return the path of the item, or what the caller named when the item could not be read
     */
    public String getPath() {
        return path;
    }

    /**
     * @return the display name of the item, {@code null} when the item could not be read
     */
    public String getName() {
        return name;
    }

    public BulkErrorCode getCode() {
        return code;
    }

    /**
     * @return a sentence that tells the editor why the item was not changed
     */
    public String getMessage() {
        return message;
    }
}
