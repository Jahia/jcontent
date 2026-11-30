package org.jahia.modules.contenteditor.graphql.api.bulk;

import graphql.annotations.annotationTypes.GraphQLDescription;
import graphql.annotations.annotationTypes.GraphQLName;
import org.jahia.modules.jcontent.bulk.BulkMultipleMode;

@GraphQLName("JContentBulkMultipleMode")
@GraphQLDescription("What a bulk change does with the values a multiple property already holds")
public enum GqlBulkMultipleMode {

    @GraphQLDescription("Replaces the values of the property")
    REPLACE(BulkMultipleMode.REPLACE),

    @GraphQLDescription("Adds the values the property does not hold yet")
    APPEND(BulkMultipleMode.APPEND);

    private final BulkMultipleMode mode;

    GqlBulkMultipleMode(BulkMultipleMode mode) {
        this.mode = mode;
    }

    public BulkMultipleMode getMode() {
        return mode;
    }
}
