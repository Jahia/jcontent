package org.jahia.modules.choicelistinitializer;

import org.apache.jackrabbit.value.ValueFactoryImpl;
import org.jahia.services.content.nodetypes.ExtendedPropertyDefinition;
import org.jahia.services.content.nodetypes.initializers.ChoiceListValue;
import org.jahia.services.content.nodetypes.initializers.ModuleChoiceListInitializer;
import org.osgi.service.component.annotations.Component;

import java.util.*;

/**
 * Lists the values of its parameter, {@code value=mixin} pairs separated by commas, and gives each value
 * the mixin as its addMixin: {@code choicelist[addMixinValues='a=cemix:featureA,b=cemix:featureB']}.
 */
@Component(service = {ModuleChoiceListInitializer.class})
public class AddMixinValuesInitializer implements ModuleChoiceListInitializer {
    private String key = "addMixinValues";

    @Override
    public String getKey() {
        return key;
    }

    @Override
    public void setKey(String key) {
        this.key = key;
    }

    @Override
    public List<ChoiceListValue> getChoiceListValues(ExtendedPropertyDefinition extendedPropertyDefinition, String param, List<ChoiceListValue> list, Locale locale, Map<String, Object> map) {
        if (param == null || param.trim().isEmpty()) {
            throw new IllegalArgumentException("addMixinValues needs a parameter of value=mixin pairs, on " + extendedPropertyDefinition.getName());
        }
        List<ChoiceListValue> values = new ArrayList<>();
        for (String pair : param.split(",")) {
            String[] valueAndMixin = pair.trim().split("=", 2);
            if (valueAndMixin.length != 2 || valueAndMixin[0].isEmpty() || valueAndMixin[1].isEmpty()) {
                throw new IllegalArgumentException("addMixinValues takes value=mixin pairs, not '" + pair + "', on " + extendedPropertyDefinition.getName());
            }
            ChoiceListValue choiceListValue = new ChoiceListValue();
            choiceListValue.setValue(ValueFactoryImpl.getInstance().createValue(valueAndMixin[0]));
            choiceListValue.setDisplayName(valueAndMixin[0]);
            Map<String, Object> properties = new HashMap<>();
            properties.put("addMixin", valueAndMixin[1]);
            choiceListValue.setProperties(properties);
            values.add(choiceListValue);
        }
        return values;
    }
}
