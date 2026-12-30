package org.jahia.modules.textfieldinitializer;

import org.jahia.services.content.JCRNodeWrapper;
import org.jahia.services.content.decorator.validation.JCRNodeValidator;

import javax.validation.constraints.Pattern;

/**
 * Validator for cemix:sharedCode, the property that two options share (jcontent#3123).
 */
public class SharedCodeValidator implements JCRNodeValidator {

    private JCRNodeWrapper node;

    public SharedCodeValidator(JCRNodeWrapper node) {
        this.node = node;
    }

    @Pattern(regexp = "[0-9]*", message = "code accepts digits only")
    public String getCode() {
        return node.getPropertyAsString("code");
    }

}
