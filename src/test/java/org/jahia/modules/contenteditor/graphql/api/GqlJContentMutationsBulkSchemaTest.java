package org.jahia.modules.contenteditor.graphql.api;

import graphql.annotations.processor.GraphQLAnnotations;
import graphql.schema.GraphQLArgument;
import graphql.schema.GraphQLEnumType;
import graphql.schema.GraphQLFieldDefinition;
import graphql.schema.GraphQLInputObjectField;
import graphql.schema.GraphQLInputObjectType;
import graphql.schema.GraphQLObjectType;
import graphql.schema.GraphQLType;
import graphql.schema.GraphQLTypeUtil;
import org.jahia.modules.contenteditor.graphql.api.bulk.GqlBulkErrorCode;
import org.jahia.modules.jcontent.bulk.BulkErrorCode;
import org.junit.BeforeClass;
import org.junit.Test;

import java.util.Arrays;
import java.util.List;
import java.util.stream.Collectors;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;

/**
 * The bulk mutations as the schema shows them: their names, their arguments and a description on each.
 */
public class GqlJContentMutationsBulkSchemaTest {

    private static final List<String> BULK_MUTATIONS = Arrays.asList("bulkTag", "bulkCategorize", "bulkSetProperties");

    private static GraphQLObjectType mutations;

    @BeforeClass
    public static void buildTheType() {
        mutations = new GraphQLAnnotations().object(GqlJContentMutations.class);
    }

    @Test
    public void exposesTheThreeBulkMutationsWithTheirArguments() {
        assertEquals(Arrays.asList("items", "mode", "tags", "language"), argumentNames("bulkTag"));
        assertEquals(Arrays.asList("items", "mode", "categories", "language"), argumentNames("bulkCategorize"));
        assertEquals(Arrays.asList("items", "changes", "language"), argumentNames("bulkSetProperties"));
    }

    @Test
    public void describesEveryFieldAndArgument() {
        for (String name : BULK_MUTATIONS) {
            GraphQLFieldDefinition field = mutations.getFieldDefinition(name);
            assertDescribed(name, field.getDescription());
            for (GraphQLArgument argument : field.getArguments()) {
                assertDescribed(name + "." + argument.getName(), argument.getDescription());
            }
        }
    }

    @Test
    public void returnsAResultWithItsThreeListsAndTheReasonOfEachFailure() {
        GraphQLObjectType result = (GraphQLObjectType) GraphQLTypeUtil.unwrapAll(mutations.getFieldDefinition("bulkTag").getType());
        assertEquals("JContentBulkResult", result.getName());
        assertEquals(Arrays.asList("failed", "saved", "unchanged"), sortedNames(result));
        result.getFieldDefinitions().forEach(field -> assertDescribed(field.getName(), field.getDescription()));

        GraphQLObjectType failure = (GraphQLObjectType) GraphQLTypeUtil.unwrapAll(result.getFieldDefinition("failed").getType());
        assertEquals("JContentBulkFailure", failure.getName());
        assertEquals(Arrays.asList("code", "item", "message", "name", "path"), sortedNames(failure));
        failure.getFieldDefinitions().forEach(field -> assertDescribed(field.getName(), field.getDescription()));

        GraphQLEnumType code = (GraphQLEnumType) GraphQLTypeUtil.unwrapAll(failure.getFieldDefinition("code").getType());
        assertEquals("JContentBulkErrorCode", code.getName());
        code.getValues().forEach(value -> assertDescribed(value.getName(), value.getDescription()));
    }

    @Test
    public void takesTheChangesAsADescribedInput() {
        GraphQLType changes = mutations.getFieldDefinition("bulkSetProperties").getArgument("changes").getType();
        GraphQLInputObjectType change = (GraphQLInputObjectType) GraphQLTypeUtil.unwrapAll(changes);

        assertEquals("InputJContentBulkPropertyChange", change.getName());
        assertDescribed(change.getName(), change.getDescription());
        assertEquals(Arrays.asList("clear", "languages", "mode", "name", "values"),
                change.getFieldDefinitions().stream().map(GraphQLInputObjectField::getName).sorted().collect(Collectors.toList()));
        change.getFieldDefinitions().forEach(field -> assertDescribed(field.getName(), field.getDescription()));

        GraphQLEnumType mode = (GraphQLEnumType) GraphQLTypeUtil.unwrapAll(change.getFieldDefinition("mode").getType());
        assertEquals("JContentBulkMultipleMode", mode.getName());
        mode.getValues().forEach(value -> assertDescribed(value.getName(), value.getDescription()));
    }

    @Test
    public void describesTheModesOfTagAndCategorize() {
        GraphQLEnumType mode = (GraphQLEnumType) GraphQLTypeUtil.unwrapAll(mutations.getFieldDefinition("bulkTag").getArgument("mode").getType());

        assertEquals("JContentBulkValuesMode", mode.getName());
        assertEquals(Arrays.asList("ADD", "REMOVE", "REPLACE"), mode.getValues().stream().map(value -> value.getName()).sorted().collect(Collectors.toList()));
        mode.getValues().forEach(value -> assertDescribed(value.getName(), value.getDescription()));
    }

    @Test
    public void hasACodeOfTheSchemaForEveryCodeOfTheService() {
        for (BulkErrorCode code : BulkErrorCode.values()) {
            assertNotNull(GqlBulkErrorCode.valueOf(code.name()));
        }

        assertEquals(BulkErrorCode.values().length, GqlBulkErrorCode.values().length);
    }

    @Test
    public void addsNoBulkFieldToTheQueryApi() {
        GraphQLObjectType queries = new GraphQLAnnotations().object(GqlJContent.class);

        BULK_MUTATIONS.forEach(name -> assertNull(name, queries.getFieldDefinition(name)));
        queries.getFieldDefinitions().forEach(field -> assertFalse(field.getName(), field.getName().toLowerCase().startsWith("bulk")));
    }

    private static List<String> argumentNames(String field) {
        GraphQLFieldDefinition definition = mutations.getFieldDefinition(field);
        assertNotNull(field, definition);
        return definition.getArguments().stream().map(GraphQLArgument::getName).collect(Collectors.toList());
    }

    private static List<String> sortedNames(GraphQLObjectType type) {
        return type.getFieldDefinitions().stream().map(GraphQLFieldDefinition::getName).sorted().collect(Collectors.toList());
    }

    private static void assertDescribed(String what, String description) {
        assertNotNull(what + " has no description", description);
        assertFalse(what + " has an empty description", description.trim().isEmpty());
    }
}
