package org.jahia.modules.contenteditor.graphql.api.bulk;

import graphql.annotations.annotationTypes.GraphQLDescription;
import graphql.annotations.annotationTypes.GraphQLField;
import graphql.annotations.annotationTypes.GraphQLName;
import graphql.annotations.annotationTypes.GraphQLNonNull;
import org.jahia.modules.jcontent.bulk.BulkPropertyChange;

import java.util.List;

// The schema names an input type with the Input prefix: InputJContentBulkPropertyChange.
@GraphQLName("JContentBulkPropertyChange")
@GraphQLDescription("One change of a bulk action: the values a property takes, or its removal")
public class GqlBulkPropertyChangeInput {

    @GraphQLField
    @GraphQLNonNull
    @GraphQLDescription("The name of the property")
    private String name;

    @GraphQLField
    @GraphQLDescription("The values as text: one for a single property, one or more for a multiple property. "
            + "A date is an ISO 8601 date and time with its offset, a reference is the identifier or the path of the item it points to")
    private List<String> values;

    @GraphQLField
    @GraphQLDescription("Removes the property instead of setting it. A mandatory property cannot be cleared")
    private Boolean clear;

    @GraphQLField
    @GraphQLDescription("What to do with the values a multiple property already holds, REPLACE by default")
    private GqlBulkMultipleMode mode;

    @GraphQLField
    @GraphQLDescription("The language codes a translated property is written in, the language of the call by default")
    private List<String> languages;

    public GqlBulkPropertyChangeInput(@GraphQLName("name") String name,
                                      @GraphQLName("values") List<String> values,
                                      @GraphQLName("clear") Boolean clear,
                                      @GraphQLName("mode") GqlBulkMultipleMode mode,
                                      @GraphQLName("languages") List<String> languages) {
        this.name = name;
        this.values = values;
        this.clear = clear;
        this.mode = mode;
        this.languages = languages;
    }

    public String getName() {
        return name;
    }

    public List<String> getValues() {
        return values;
    }

    public Boolean getClear() {
        return clear;
    }

    public GqlBulkMultipleMode getMode() {
        return mode;
    }

    public List<String> getLanguages() {
        return languages;
    }

    public BulkPropertyChange toChange() {
        return new BulkPropertyChange(name, values, Boolean.TRUE.equals(clear), mode == null ? null : mode.getMode(), languages);
    }
}
