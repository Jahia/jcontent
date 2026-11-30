package org.jahia.modules.contenteditor.graphql.api.bulk;

import graphql.annotations.annotationTypes.GraphQLDescription;
import graphql.annotations.annotationTypes.GraphQLField;
import graphql.annotations.annotationTypes.GraphQLName;
import graphql.annotations.annotationTypes.GraphQLNonNull;
import org.jahia.modules.jcontent.bulk.BulkResult;

import java.util.List;
import java.util.stream.Collectors;

@GraphQLName("JContentBulkResult")
@GraphQLDescription("What a bulk action did with each item: every item of the call is in exactly one of the three lists")
public class GqlBulkResult {

    private final BulkResult result;

    public GqlBulkResult(BulkResult result) {
        this.result = result;
    }

    @GraphQLField
    @GraphQLName("saved")
    @GraphQLNonNull
    @GraphQLDescription("The items that were changed and saved, as the call named them")
    public List<String> getSaved() {
        return result.getSaved();
    }

    @GraphQLField
    @GraphQLName("unchanged")
    @GraphQLNonNull
    @GraphQLDescription("The items that already were in the wanted state and were not written, as the call named them")
    public List<String> getUnchanged() {
        return result.getUnchanged();
    }

    @GraphQLField
    @GraphQLName("failed")
    @GraphQLNonNull
    @GraphQLDescription("The items that could not be changed, each with the reason")
    public List<GqlBulkFailure> getFailed() {
        return result.getFailed().stream().map(GqlBulkFailure::new).collect(Collectors.toList());
    }
}
