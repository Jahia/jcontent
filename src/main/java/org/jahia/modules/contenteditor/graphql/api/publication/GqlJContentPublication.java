/*
 * ==========================================================================================
 * =                   JAHIA'S ENTERPRISE DISTRIBUTION                                      =
 * ==========================================================================================
 *
 *                                  http://www.jahia.com
 *
 * JAHIA'S ENTERPRISE DISTRIBUTIONS LICENSING - IMPORTANT INFORMATION
 * ==========================================================================================
 *
 *     Copyright (C) 2002-2023 Jahia Solutions Group. All rights reserved.
 *
 *     This file is part of a Jahia's Enterprise Distribution.
 *
 *     Jahia's Enterprise Distributions must be used in accordance with the terms
 *     contained in the Jahia Solutions Group Terms &amp; Conditions as well as
 *     the Jahia Sustainable Enterprise License (JSEL).
 *
 *     For questions regarding licensing, support, production usage...
 *     please contact our team at sales@jahia.com or go to http://www.jahia.com/license.
 *
 * ==========================================================================================
 */
package org.jahia.modules.contenteditor.graphql.api.publication;

import graphql.annotations.annotationTypes.GraphQLDescription;
import graphql.annotations.annotationTypes.GraphQLField;
import graphql.annotations.annotationTypes.GraphQLName;
import graphql.annotations.annotationTypes.GraphQLNonNull;
import org.jahia.modules.graphql.provider.dxm.DataFetchingException;
import org.jahia.modules.graphql.provider.dxm.osgi.annotations.GraphQLOsgiService;
import org.jahia.services.content.ComplexPublicationService;
import org.jahia.services.content.JCRSessionFactory;
import org.jahia.services.content.JCRSessionWrapper;

import javax.inject.Inject;
import javax.jcr.RepositoryException;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Collections;
import java.util.List;
import java.util.stream.Collectors;

/**
 * Read side of the publication review.
 *
 * This is a presentation of what the publication service already computes, not a second
 * implementation of it. The one call below is the same one the Content Editor's own
 * publication path makes, with the same arguments; everything about what is publishable,
 * which references come along and how items group stays in the service. The one addition is
 * the content the service skips silently - work in progress, locked by a workflow, missing a
 * mandatory language - reported as rows that can never be published (see {@link HeldBackContent}).
 */
@GraphQLName("JContentPublication")
@GraphQLDescription("What a publication would cover, as the publication service computes it")
public class GqlJContentPublication {

    private ComplexPublicationService publicationService;
    private JCRSessionFactory jcrSessionFactory;

    @Inject
    @GraphQLOsgiService
    public void setPublicationService(ComplexPublicationService publicationService) {
        this.publicationService = publicationService;
    }

    @Inject
    @GraphQLOsgiService
    public void setJcrSessionFactory(JCRSessionFactory jcrSessionFactory) {
        this.jcrSessionFactory = jcrSessionFactory;
    }

    @GraphQLField
    @GraphQLName("unpublicationInfos")
    @GraphQLNonNull
    @GraphQLDescription("The items an unpublication of the given roots would remove from live. This is not the publication review reversed: core reads LIVE as both source and destination and collects no references, so taking a page down never offers to take down content other pages still use")
    public List<GqlJContentPublicationItem> getUnpublicationInfos(
        @GraphQLName("uuids") @GraphQLNonNull @GraphQLDescription("UUIDs of the nodes the user acted on") Collection<String> uuids,
        @GraphQLName("languages") @GraphQLDescription("Languages to unpublish; defaults to the session language") Collection<String> languages,
        @GraphQLName("allSubTree") @GraphQLDescription("Whether to descend into sub-nodes that publish independently. Defaults to false") Boolean allSubTree
    ) {
        try {
            JCRSessionWrapper session = jcrSessionFactory.getCurrentUserSession();

            Collection<ComplexPublicationService.FullPublicationInfo> infos = publicationService.getFullUnpublicationInfos(
                uuids,
                languagesOrSessionLanguage(languages, session),
                allSubTree != null && allSubTree,
                session
            );

            if (infos == null) {
                return new ArrayList<>();
            }

            return infos.stream()
                .map(info -> new GqlJContentPublicationItem(info, session))
                .collect(Collectors.toList());
        } catch (RepositoryException e) {
            throw new DataFetchingException(e);
        }
    }

    private static Collection<String> languagesOrSessionLanguage(Collection<String> languages, JCRSessionWrapper session) {
        return (languages == null || languages.isEmpty()) ?
            Collections.singletonList(session.getLocale().toString()) :
            languages;
    }

    @GraphQLField
    @GraphQLName("infos")
    @GraphQLNonNull
    @GraphQLDescription("The items a publication of the given roots would cover, already filtered and ordered by the publication service, followed by the nodes in scope that the service leaves out, never publishable: work in progress (workInProgress true), locked by a workflow (locked true) or missing a mandatory language (MANDATORY_LANGUAGE_VALID). The list is flat: group it with workflowGroup or publicationRootNodeIdentifier")
    public List<GqlJContentPublicationItem> getInfos(
        @GraphQLName("uuids") @GraphQLNonNull @GraphQLDescription("UUIDs of the nodes the user acted on") Collection<String> uuids,
        @GraphQLName("languages") @GraphQLDescription("Languages to publish; defaults to the session language") Collection<String> languages,
        @GraphQLName("allSubTree") @GraphQLDescription("Whether to descend into sub-nodes that publish independently, as 'publish all under' does. Defaults to false") Boolean allSubTree
    ) {
        try {
            JCRSessionWrapper session = jcrSessionFactory.getCurrentUserSession();

            Collection<String> languagesToUse = languagesOrSessionLanguage(languages, session);
            boolean wholeSubTree = allSubTree != null && allSubTree;
            Collection<ComplexPublicationService.FullPublicationInfo> infos = publicationService.getFullPublicationInfos(
                uuids,
                languagesToUse,
                wholeSubTree,
                session
            );

            List<ComplexPublicationService.FullPublicationInfo> rows = infos == null ? new ArrayList<>() : new ArrayList<>(infos);
            // The service drops some content without a trace; these rows say what is held back.
            rows.addAll(HeldBackContent.find(uuids, languagesToUse, wholeSubTree, rows, publicationService, session));

            return rows.stream()
                .map(info -> new GqlJContentPublicationItem(info, session))
                .collect(Collectors.toList());
        } catch (RepositoryException e) {
            throw new DataFetchingException(e);
        }
    }
}
