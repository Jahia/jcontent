package org.jahia.modules.contenteditor.graphql.api.bulk;

import graphql.annotations.annotationTypes.GraphQLDescription;
import graphql.annotations.annotationTypes.GraphQLName;
import org.jahia.modules.jcontent.bulk.BulkValuesMode;

@GraphQLName("JContentBulkValuesMode")
@GraphQLDescription("What a bulk action does with a list of tags or categories")
public enum GqlBulkValuesMode {

    @GraphQLDescription("Adds the values an item does not hold yet")
    ADD(BulkValuesMode.ADD),

    @GraphQLDescription("Replaces the values of an item; with no value, removes them all")
    REPLACE(BulkValuesMode.REPLACE),

    @GraphQLDescription("Removes the values from an item")
    REMOVE(BulkValuesMode.REMOVE);

    private final BulkValuesMode mode;

    GqlBulkValuesMode(BulkValuesMode mode) {
        this.mode = mode;
    }

    public BulkValuesMode getMode() {
        return mode;
    }
}
