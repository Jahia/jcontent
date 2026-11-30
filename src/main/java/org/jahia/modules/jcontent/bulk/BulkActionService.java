package org.jahia.modules.jcontent.bulk;

import java.util.List;
import java.util.Locale;

/**
 * Changes many content items in one call, on the JCR session of the current user in the edit workspace.
 *
 * <p>Every operation takes the items as paths or identifiers, deals with each item on its own and saves it on
 * its own: an item is saved, left unchanged or failed as a whole, and a failed item does not prevent the others
 * from being saved. A call that names more items than {@link #getMaxItems()} is refused before any item is read.
 *
 * <p>The methods must be called on a thread that carries the current user, as a request thread does.
 */
public interface BulkActionService {

    /**
     * Adds, replaces or removes tags.
     *
     * @param items  the paths or identifiers of the items
     * @param mode   what to do with the tags
     * @param tags   the tags; may be empty to remove every tag with {@link BulkValuesMode#REPLACE}
     * @param locale the language the display names of the report are read in, may be {@code null}
     * @return what happened to each item
     * @throws BulkLimitExceededException when the call names too many items
     * @throws BulkInputException         when the request itself is not valid
     */
    BulkResult tag(List<String> items, BulkValuesMode mode, List<String> tags, Locale locale);

    /**
     * Adds, replaces or removes categories.
     *
     * @param items      the paths or identifiers of the items
     * @param mode       what to do with the categories
     * @param categories the paths or identifiers of the categories; may be empty to remove every category with
     *                   {@link BulkValuesMode#REPLACE}
     * @param locale     the language the display names of the report are read in, may be {@code null}
     * @return what happened to each item
     * @throws BulkLimitExceededException when the call names too many items
     * @throws BulkInputException         when the request itself is not valid, or a category cannot be read
     */
    BulkResult categorize(List<String> items, BulkValuesMode mode, List<String> categories, Locale locale);

    /**
     * Sets or clears properties.
     *
     * @param items   the paths or identifiers of the items
     * @param changes the changes, each on its own property
     * @param locale  the language a translated property is written in when its change names none, and the
     *                language the display names of the report are read in; may be {@code null}
     * @return what happened to each item
     * @throws BulkLimitExceededException when the call names too many items
     * @throws BulkInputException         when the request itself is not valid
     */
    BulkResult setProperties(List<String> items, List<BulkPropertyChange> changes, Locale locale);

    /**
     * @return the most items one call may name
     */
    int getMaxItems();
}
