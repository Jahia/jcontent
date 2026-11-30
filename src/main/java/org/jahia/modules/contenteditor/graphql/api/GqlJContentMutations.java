/*
 * MIT License
 *
 * Copyright (c) 2002 - 2022 Jahia Solutions Group. All rights reserved.
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
package org.jahia.modules.contenteditor.graphql.api;

import graphql.annotations.annotationTypes.*;
import org.jahia.modules.contenteditor.graphql.api.bulk.GqlBulkPropertyChangeInput;
import org.jahia.modules.contenteditor.graphql.api.bulk.GqlBulkResult;
import org.jahia.modules.contenteditor.graphql.api.bulk.GqlBulkValuesMode;
import org.jahia.modules.contenteditor.graphql.api.tags.GqlTagManagerMutation;
import org.jahia.modules.graphql.provider.dxm.DataFetchingException;
import org.jahia.modules.graphql.provider.dxm.node.GqlJcrWrongInputException;
import org.jahia.modules.graphql.provider.dxm.osgi.annotations.GraphQLOsgiService;
import org.jahia.modules.jcontent.bulk.BulkActionService;
import org.jahia.modules.jcontent.bulk.BulkInputException;
import org.jahia.modules.jcontent.bulk.BulkPropertyChange;
import org.jahia.modules.jcontent.bulk.BulkResult;
import org.jahia.modules.jcontent.bulk.impl.BulkRequests;
import org.jahia.services.cache.CacheHelper;
import org.jahia.services.content.JCRContentUtils;
import org.jahia.services.content.JCRNodeWrapper;
import org.jahia.services.content.JCRSessionFactory;
import org.jahia.utils.LanguageCodeConverters;

import javax.inject.Inject;
import javax.jcr.RepositoryException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.function.Supplier;

/**
 * The root class for the jContent mutation API
 */
@GraphQLDescription("jContent API")
public class GqlJContentMutations {

    private static final String ITEMS_DESCRIPTION = "The paths or identifiers of the items to change, the bulkActionsMaxItems configuration "
            + "(1000 by default) at most: a longer list is refused entirely";
    private static final String LANGUAGE_DESCRIPTION = "The language the display names of the result are read in";

    private BulkActionService bulkActionService;

    @Inject
    @GraphQLOsgiService
    public void setBulkActionService(BulkActionService bulkActionService) {
        this.bulkActionService = bulkActionService;
    }

    @GraphQLField
    @GraphQLName("flushPageCache")
    @GraphQLDescription("Flushes cache for a page, checks adminCache permission and node type")
    public Boolean flushPageCache(@GraphQLNonNull @GraphQLName("pagePath") @GraphQLDescription("Page path") String pagePath) {
        JCRNodeWrapper node = null;

        try {
            node = JCRSessionFactory.getInstance().getCurrentUserSession().getNode(pagePath);

            if (node.hasPermission("adminCache") && node.isNodeType("jnt:page")) {
                CacheHelper.flushOutputCachesForPath(pagePath, true);
                return true;
            }
        } catch (RepositoryException e) {
            throw new DataFetchingException(e);
        }

        return false;
    }

    @GraphQLField
    @GraphQLName("flushSiteCache")
    @GraphQLDescription("Flushes cache for a site, will resolve site node if the path supplied is not a site, checks adminCache permission")
    public Boolean flushSiteCache(@GraphQLNonNull @GraphQLName("sitePath") @GraphQLDescription("Site path") String sitePath) {
        JCRNodeWrapper node = null;

        try {
            node = JCRSessionFactory.getInstance().getCurrentUserSession().getNode(sitePath);

            if (node.hasPermission("adminCache")) {
                if (!node.isNodeType("jnt:virtualsite")) {
                    node = JCRContentUtils.getParentOfType(node, "jnt:virtualsite");
                }

                if (node != null) {
                    CacheHelper.flushOutputCachesForPath(node.getPath(), true);
                    return true;
                }
            }
        } catch (RepositoryException e) {
            throw new DataFetchingException(e);
        }

        return false;
    }

    @GraphQLField
    @GraphQLName("tagManager")
    @GraphQLDescription("Tag manager mutations for a site, requires the tagManager permission on the site")
    public GqlTagManagerMutation getTagManager(@GraphQLNonNull @GraphQLName("siteKey") @GraphQLDescription("The site key") String siteKey) {
        return new GqlTagManagerMutation(siteKey);
    }

    @GraphQLField
    @GraphQLName("bulkTag")
    @GraphQLDescription("Adds, replaces or removes tags on many content items or pages of the edit workspace. Each item is checked against "
            + "the rights of the current user, needs jcr:modifyProperties and is saved on its own")
    public GqlBulkResult bulkTag(
            @GraphQLNonNull @GraphQLName("items") @GraphQLDescription(ITEMS_DESCRIPTION) List<String> items,
            @GraphQLNonNull @GraphQLName("mode") @GraphQLDescription("What to do with the tags") GqlBulkValuesMode mode,
            @GraphQLNonNull @GraphQLName("tags") @GraphQLDescription("The tags; may be empty with REPLACE, to remove every tag") List<String> tags,
            @GraphQLName("language") @GraphQLDescription(LANGUAGE_DESCRIPTION) String language) {
        return bulk(() -> bulkActionService.tag(items, mode.getMode(), tags, localeOf(language)));
    }

    @GraphQLField
    @GraphQLName("bulkCategorize")
    @GraphQLDescription("Adds, replaces or removes categories on many content items or pages of the edit workspace. Each item is checked "
            + "against the rights of the current user, needs jcr:modifyProperties and is saved on its own")
    public GqlBulkResult bulkCategorize(
            @GraphQLNonNull @GraphQLName("items") @GraphQLDescription(ITEMS_DESCRIPTION) List<String> items,
            @GraphQLNonNull @GraphQLName("mode") @GraphQLDescription("What to do with the categories") GqlBulkValuesMode mode,
            @GraphQLNonNull @GraphQLName("categories")
            @GraphQLDescription("The paths or identifiers of the categories; may be empty with REPLACE, to remove every category") List<String> categories,
            @GraphQLName("language") @GraphQLDescription(LANGUAGE_DESCRIPTION) String language) {
        return bulk(() -> bulkActionService.categorize(items, mode.getMode(), categories, localeOf(language)));
    }

    @GraphQLField
    @GraphQLName("bulkSetProperties")
    @GraphQLDescription("Sets or clears properties on many content items or pages of the edit workspace. Each item is checked against the "
            + "rights of the current user and its own definition, needs jcr:modifyProperties and is saved on its own, with all its changes or none")
    public GqlBulkResult bulkSetProperties(
            @GraphQLNonNull @GraphQLName("items") @GraphQLDescription(ITEMS_DESCRIPTION) List<String> items,
            @GraphQLNonNull @GraphQLName("changes") @GraphQLDescription("The changes, each on its own property") List<GqlBulkPropertyChangeInput> changes,
            @GraphQLName("language")
            @GraphQLDescription("The language a translated property is written in when its change names none, and the language the display "
                    + "names of the result are read in") String language) {
        return bulk(() -> {
            List<BulkPropertyChange> propertyChanges = new ArrayList<>();
            for (GqlBulkPropertyChangeInput change : changes) {
                propertyChanges.add(change == null ? null : change.toChange());
            }

            return bulkActionService.setProperties(items, propertyChanges, localeOf(language));
        });
    }

    // A request the service refuses is an error of the caller: its message goes to the caller as it is.
    private static GqlBulkResult bulk(Supplier<BulkResult> action) {
        try {
            return new GqlBulkResult(action.get());
        } catch (BulkInputException e) {
            throw new GqlJcrWrongInputException(e.getMessage());
        }
    }

    private static Locale localeOf(String language) {
        if (language == null) {
            return null;
        }

        if (!BulkRequests.isLanguageCode(language)) {
            throw new BulkInputException("The language is not a language code.");
        }

        return LanguageCodeConverters.languageCodeToLocale(language);
    }
}
