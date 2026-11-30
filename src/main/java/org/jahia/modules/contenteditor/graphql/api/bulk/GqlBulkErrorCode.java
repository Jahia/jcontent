package org.jahia.modules.contenteditor.graphql.api.bulk;

import graphql.annotations.annotationTypes.GraphQLDescription;
import graphql.annotations.annotationTypes.GraphQLName;

@GraphQLName("JContentBulkErrorCode")
@GraphQLDescription("Why a bulk action could not change an item")
public enum GqlBulkErrorCode {

    @GraphQLDescription("The item does not exist, or the current user cannot read it")
    NOT_FOUND,

    @GraphQLDescription("The current user may not change the item, or may not write the language")
    ACCESS_DENIED,

    @GraphQLDescription("The item is not a content item or a page")
    INVALID_TYPE,

    @GraphQLDescription("The change does not apply to the item: unknown property, wrong value, constraint")
    INVALID_INPUT,

    @GraphQLDescription("The item is locked")
    LOCKED,

    @GraphQLDescription("Any other failure")
    ERROR
}
