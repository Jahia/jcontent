package org.jahia.modules.contenteditor.graphql.api.bulk;

import graphql.annotations.annotationTypes.GraphQLDescription;
import graphql.annotations.annotationTypes.GraphQLField;
import graphql.annotations.annotationTypes.GraphQLName;
import graphql.annotations.annotationTypes.GraphQLNonNull;
import org.jahia.modules.jcontent.bulk.BulkFailure;

@GraphQLName("JContentBulkFailure")
@GraphQLDescription("An item a bulk action could not change")
public class GqlBulkFailure {

    private final BulkFailure failure;

    public GqlBulkFailure(BulkFailure failure) {
        this.failure = failure;
    }

    @GraphQLField
    @GraphQLName("item")
    @GraphQLNonNull
    @GraphQLDescription("The item as the call named it, a path or an identifier")
    public String getItem() {
        return failure.getItem();
    }

    @GraphQLField
    @GraphQLName("path")
    @GraphQLNonNull
    @GraphQLDescription("The path of the item, or what the call named when the item could not be read")
    public String getPath() {
        return failure.getPath();
    }

    @GraphQLField
    @GraphQLName("name")
    @GraphQLDescription("The display name of the item, null when the item could not be read")
    public String getName() {
        return failure.getName();
    }

    @GraphQLField
    @GraphQLName("code")
    @GraphQLNonNull
    @GraphQLDescription("Why the item was not changed, as a code that does not change")
    public GqlBulkErrorCode getCode() {
        return GqlBulkErrorCode.valueOf(failure.getCode().name());
    }

    @GraphQLField
    @GraphQLName("message")
    @GraphQLDescription("Why the item was not changed, as a sentence for the editor")
    public String getMessage() {
        return failure.getMessage();
    }
}
