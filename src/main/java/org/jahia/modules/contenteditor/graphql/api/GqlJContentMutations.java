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
import org.jahia.modules.contenteditor.api.forms.EditorFormException;
import org.jahia.modules.contenteditor.api.forms.PublicationService;
import org.jahia.modules.contenteditor.graphql.api.tags.GqlTagManagerMutation;
import org.jahia.modules.graphql.provider.dxm.osgi.annotations.GraphQLOsgiService;
import org.jahia.modules.graphql.provider.dxm.DataFetchingException;
import org.jahia.services.cache.CacheHelper;
import org.jahia.services.content.JCRContentUtils;
import org.jahia.services.content.JCRNodeWrapper;
import org.jahia.services.content.JCRSessionFactory;

import javax.inject.Inject;
import javax.jcr.RepositoryException;
import java.util.Collection;

/**
 * The root class for the jContent mutation API
 */
@GraphQLDescription("jContent API")
public class GqlJContentMutations {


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
    private PublicationService publicationService;

    @Inject
    @GraphQLOsgiService
    public void setPublicationService(PublicationService publicationService) {
        this.publicationService = publicationService;
    }

    @GraphQLField
    @GraphQLName("unpublishSelection")
    @GraphQLDescription("Removes from live the items of an unpublication review that the caller kept selected. The review is recomputed server side and the given ids are intersected against it, so ids outside it are ignored rather than trusted. Publication rights are still checked per node")
    public Boolean unpublishSelection(
        @GraphQLNonNull @GraphQLName("uuids") @GraphQLDescription("UUIDs of the nodes the review was computed for") Collection<String> uuids,
        @GraphQLNonNull @GraphQLName("itemIds") @GraphQLDescription("Ids, as jcontent.publication.unpublicationInfos reports them, of the rows to remove from live") Collection<String> itemIds,
        @GraphQLName("languages") @GraphQLDescription("Languages to unpublish; defaults to the session language") Collection<String> languages,
        @GraphQLName("allSubTree") @GraphQLDescription("Whether the review descended into independently publishing sub-nodes. Defaults to false") Boolean allSubTree
    ) {
        try {
            Collection<String> languagesToUse = (languages == null || languages.isEmpty()) ?
                java.util.Collections.singletonList(JCRSessionFactory.getInstance().getCurrentUserSession().getLocale().toString()) :
                languages;

            return publicationService.unpublishSelection(uuids, languagesToUse, allSubTree != null && allSubTree, itemIds);
        } catch (EditorFormException | RepositoryException e) {
            throw new DataFetchingException(e);
        }
    }

    @GraphQLField
    @GraphQLName("publishSelection")
    @GraphQLDescription("Publishes the items of a publication review that the caller kept selected. The review is recomputed server side and the given ids are intersected against it, so ids outside it are ignored rather than trusted. Publication rights are still checked per node when the job runs")
    public Boolean publishSelection(
        @GraphQLNonNull @GraphQLName("uuids") @GraphQLDescription("UUIDs of the nodes the review was computed for") Collection<String> uuids,
        @GraphQLNonNull @GraphQLName("itemIds") @GraphQLDescription("Ids, as jcontent.publication.infos reports them, of the rows to publish") Collection<String> itemIds,
        @GraphQLName("languages") @GraphQLDescription("Languages to publish; defaults to the session language") Collection<String> languages,
        @GraphQLName("allSubTree") @GraphQLDescription("Whether the review descended into independently publishing sub-nodes. Defaults to false") Boolean allSubTree,
        @GraphQLName("name") @GraphQLDescription("Optional label recorded on the publication job") String name
    ) {
        try {
            Collection<String> languagesToUse = (languages == null || languages.isEmpty()) ?
                java.util.Collections.singletonList(JCRSessionFactory.getInstance().getCurrentUserSession().getLocale().toString()) :
                languages;

            return publicationService.publishSelection(uuids, languagesToUse, allSubTree != null && allSubTree, itemIds, name);
        } catch (EditorFormException | RepositoryException e) {
            throw new DataFetchingException(e);
        }
    }
}
