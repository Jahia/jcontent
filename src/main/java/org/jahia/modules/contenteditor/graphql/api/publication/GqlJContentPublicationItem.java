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
import org.jahia.modules.contenteditor.api.forms.PublicationService;
import org.jahia.modules.graphql.provider.dxm.node.GqlJcrNode;
import org.jahia.modules.graphql.provider.dxm.node.SpecializedTypesHandler;
import org.jahia.services.content.ComplexPublicationService;
import org.jahia.services.content.JCRSessionWrapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import javax.jcr.ItemNotFoundException;
import javax.jcr.RepositoryException;
import java.util.ArrayList;
import java.util.Collection;

/**
 * One row of a publication review: a read-only view of a {@link ComplexPublicationService.FullPublicationInfo}.
 *
 * Every field below is a getter on the wrapped info object. Nothing is computed, filtered or
 * re-decided here — the publication rules stay where they are, in the publication service.
 */
@GraphQLName("JContentPublicationItem")
@GraphQLDescription("A single item of a publication review, as the publication service computed it")
public class GqlJContentPublicationItem {

    private static final Logger logger = LoggerFactory.getLogger(GqlJContentPublicationItem.class);

    private final ComplexPublicationService.FullPublicationInfo info;
    private final JCRSessionWrapper session;

    public GqlJContentPublicationItem(ComplexPublicationService.FullPublicationInfo info, JCRSessionWrapper session) {
        this.info = info;
        this.session = session;
    }

    @GraphQLField
    @GraphQLName("id")
    @GraphQLNonNull
    @GraphQLDescription("Stable row key, '<language>/<nodeIdentifier>'. Core keys its own result the same way, and clears the node identifier on items carried by a translation node, so a positional fallback keeps this unique")
    public String getId() {
        // Computed by the service, not here: the mutation intersects the ids the client sends
        // against its own recomputed set, so both sides must build them the same way.
        return PublicationService.itemId(info);
    }

    @GraphQLField
    @GraphQLName("nodeIdentifier")
    @GraphQLDescription("UUID of the item in the source workspace. Null when core cleared it, which it does on items carried by a translation node")
    public String getNodeIdentifier() {
        return info.getNodeIdentifier();
    }

    @GraphQLField
    @GraphQLName("nodePath")
    @GraphQLDescription("Path of the item in the source workspace")
    public String getNodePath() {
        return info.getNodePath();
    }

    @GraphQLField
    @GraphQLName("nodeTitle")
    @GraphQLDescription("Display title of the item")
    public String getNodeTitle() {
        return info.getNodeTitle();
    }

    @GraphQLField
    @GraphQLName("nodeTypeName")
    @GraphQLDescription("Name of the item's primary node type, e.g. jnt:bigText")
    public String getNodeTypeName() {
        return info.getNodeType() == null ? null : info.getNodeType().getName();
    }

    @GraphQLField
    @GraphQLName("node")
    @GraphQLDescription("The JCR node itself, so the usual node fields can be asked of it. Null when the item has no readable node, which is the case for an entry that exists only in live")
    public GqlJcrNode getNode() {
        if (info.getNodeIdentifier() == null) {
            return null;
        }

        try {
            return SpecializedTypesHandler.getNode(session.getNodeByIdentifier(info.getNodeIdentifier()));
        } catch (ItemNotFoundException e) {
            // Expected: a deleted item, or one this user may not read. The row stays, without its node.
            return null;
        } catch (RepositoryException e) {
            logger.warn("Cannot resolve node {} for a publication review row", info.getNodeIdentifier(), e);
            return null;
        }
    }

    @GraphQLField
    @GraphQLName("publicationStatus")
    @GraphQLNonNull
    @GraphQLDescription("Publication status of this item")
    public GqlJContentPublicationStatus getPublicationStatus() {
        return GqlJContentPublicationStatus.fromStatusValue(info.getPublicationStatus());
    }

    @GraphQLField
    @GraphQLName("locked")
    @GraphQLDescription("Whether the item is locked, which a running publication workflow does")
    public boolean isLocked() {
        return info.isLocked();
    }

    @GraphQLField
    @GraphQLName("workInProgress")
    @GraphQLDescription("Whether the item is flagged work in progress")
    public boolean isWorkInProgress() {
        return info.isWorkInProgress();
    }

    @GraphQLField
    @GraphQLName("publishable")
    @GraphQLDescription("Whether the publication service would include this item in a publication. This is core's own verdict, not a re-decision")
    public boolean isPublishable() {
        return info.isPublishable();
    }

    @GraphQLField
    @GraphQLName("nonRootMarkedForDeletion")
    @GraphQLDescription("Whether the item is marked for deletion below the publication root rather than being the root itself")
    public boolean isNonRootMarkedForDeletion() {
        return info.isNonRootMarkedForDeletion();
    }

    @GraphQLField
    @GraphQLName("allowedToPublishWithoutWorkflow")
    @GraphQLDescription("Whether the caller may publish this item directly, instead of having to request publication")
    public boolean isAllowedToPublishWithoutWorkflow() {
        return info.isAllowedToPublishWithoutWorkflow();
    }

    @GraphQLField
    @GraphQLName("language")
    @GraphQLDescription("Language this row is about")
    public String getLanguage() {
        return info.getLanguage();
    }

    @GraphQLField
    @GraphQLName("translationNodeIdentifier")
    @GraphQLDescription("UUID of the j:translation node published alongside this item, when there is one")
    public String getTranslationNodeIdentifier() {
        return info.getTranslationNodeIdentifier();
    }

    @GraphQLField
    @GraphQLName("deletedTranslationNodeIdentifiers")
    @GraphQLDescription("UUIDs of translation nodes whose deletion is published alongside this item")
    public Collection<String> getDeletedTranslationNodeIdentifiers() {
        Collection<String> identifiers = info.getDeletedTranslationNodeIdentifiers();
        return identifiers == null ? new ArrayList<>() : identifiers;
    }

    @GraphQLField
    @GraphQLName("publicationRootNodeIdentifier")
    @GraphQLDescription("UUID of the root this item was pulled in by. Rows sharing it belong to the same group")
    public String getPublicationRootNodeIdentifier() {
        return info.getPublicationRootNodeIdentifier();
    }

    @GraphQLField
    @GraphQLName("publicationRootNodePath")
    @GraphQLDescription("Path of the root this item was pulled in by")
    public String getPublicationRootNodePath() {
        return info.getPublicationRootNodePath();
    }

    @GraphQLField
    @GraphQLName("publicationRootNode")
    @GraphQLDescription("The root node this item was pulled in by, so a group of rows can be named after it. Null when that node is not readable. Note this is not the same thing as workflowTitle, which labels where the workflow rule applies rather than what is being published")
    public GqlJcrNode getPublicationRootNode() {
        if (info.getPublicationRootNodeIdentifier() == null) {
            return null;
        }

        try {
            return SpecializedTypesHandler.getNode(session.getNodeByIdentifier(info.getPublicationRootNodeIdentifier()));
        } catch (ItemNotFoundException e) {
            return null;
        } catch (RepositoryException e) {
            logger.warn("Cannot resolve publication root {}", info.getPublicationRootNodeIdentifier(), e);
            return null;
        }
    }

    @GraphQLField
    @GraphQLName("publicationRootNodePathIndex")
    @GraphQLDescription("Ordinal of that root among the roots that were asked for")
    public int getPublicationRootNodePathIndex() {
        return info.getPublicationRootNodePathIndex();
    }

    @GraphQLField
    @GraphQLName("workflowGroup")
    @GraphQLDescription("Items sharing a workflow group are routed together")
    public String getWorkflowGroup() {
        return info.getWorkflowGroup();
    }

    @GraphQLField
    @GraphQLName("workflowDefinition")
    @GraphQLDescription("Workflow that would handle this group, as 'provider:definitionKey'. Null when no workflow applies to the caller")
    public String getWorkflowDefinition() {
        return info.getWorkflowDefinition();
    }

    @GraphQLField
    @GraphQLName("workflowTitle")
    @GraphQLDescription("Human readable label of the workflow group")
    public String getWorkflowTitle() {
        return info.getWorkflowTitle();
    }
}
