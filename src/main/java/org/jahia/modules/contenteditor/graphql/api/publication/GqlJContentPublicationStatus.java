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
import graphql.annotations.annotationTypes.GraphQLName;
import org.jahia.services.content.PublicationInfo;

/**
 * The publication status of a single item, as core reports it.
 *
 * This mirrors the int constants on {@link PublicationInfo} one for one and adds nothing: the
 * mapping below is the only logic in this class, and it exists because the provider's own
 * publication enum lives in a package the provider does not export, so it cannot be reused
 * from here. The GraphQL name is deliberately NOT "PublicationStatus" — that name is already
 * claimed by the provider, and graphql-java-annotations registers type names globally, so a
 * clash fails the whole schema build at module start.
 */
@GraphQLName("JContentPublicationStatus")
@GraphQLDescription("Publication status of a single item, as reported by the publication service")
public enum GqlJContentPublicationStatus {

    @GraphQLDescription("The item exists in live and has not been modified since")
    PUBLISHED,

    @GraphQLDescription("The item exists in live and has been modified since it was published")
    MODIFIED,

    @GraphQLDescription("The item has never been published")
    NOT_PUBLISHED,

    @GraphQLDescription("The item was explicitly unpublished")
    UNPUBLISHED,

    @GraphQLDescription("A mandatory language is missing, so the item cannot be published at all")
    MANDATORY_LANGUAGE_UNPUBLISHABLE,

    @GraphQLDescription("A mandatory language is missing, but at least one requested language is complete")
    MANDATORY_LANGUAGE_VALID,

    @GraphQLDescription("The live version has been modified independently")
    LIVE_MODIFIED,

    @GraphQLDescription("The item exists only in live")
    LIVE_ONLY,

    @GraphQLDescription("Publishing would collide with a different node already holding that name in live")
    CONFLICT,

    @GraphQLDescription("The item has been deleted and the deletion is what would be published")
    DELETED,

    @GraphQLDescription("The item is marked for deletion")
    MARKED_FOR_DELETION,

    @GraphQLDescription("The status value is not one this version knows about")
    UNKNOWN;

    /**
     * @param status one of the {@link PublicationInfo} status constants
     * @return the matching enum value, never null
     */
    public static GqlJContentPublicationStatus fromStatusValue(int status) {
        switch (status) {
            case PublicationInfo.PUBLISHED:
                return PUBLISHED;
            case PublicationInfo.MODIFIED:
                return MODIFIED;
            case PublicationInfo.NOT_PUBLISHED:
                return NOT_PUBLISHED;
            case PublicationInfo.UNPUBLISHED:
                return UNPUBLISHED;
            case PublicationInfo.MANDATORY_LANGUAGE_UNPUBLISHABLE:
                return MANDATORY_LANGUAGE_UNPUBLISHABLE;
            case PublicationInfo.MANDATORY_LANGUAGE_VALID:
                return MANDATORY_LANGUAGE_VALID;
            case PublicationInfo.LIVE_MODIFIED:
                return LIVE_MODIFIED;
            case PublicationInfo.LIVE_ONLY:
                return LIVE_ONLY;
            case PublicationInfo.CONFLICT:
                return CONFLICT;
            case PublicationInfo.DELETED:
                return DELETED;
            case PublicationInfo.MARKED_FOR_DELETION:
                return MARKED_FOR_DELETION;
            default:
                return UNKNOWN;
        }
    }
}
