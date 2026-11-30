package org.jahia.modules.jcontent.bulk.impl;

import org.junit.Test;

import javax.jcr.PropertyType;
import java.util.Arrays;

import static org.jahia.modules.jcontent.bulk.impl.BulkEligibility.isBulkEditable;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

public class BulkEligibilityTest {

    @Test
    public void acceptsTheTypesAnEditorTypesChoosesOrPicks() {
        for (int type : Arrays.asList(PropertyType.STRING, PropertyType.BOOLEAN, PropertyType.DATE, PropertyType.LONG,
                PropertyType.DOUBLE, PropertyType.DECIMAL, PropertyType.REFERENCE, PropertyType.WEAKREFERENCE)) {
            assertTrue(PropertyType.nameFromValue(type), isBulkEditable("body", type, false, false));
        }
    }

    @Test
    public void refusesTheOtherTypes() {
        for (int type : Arrays.asList(PropertyType.BINARY, PropertyType.NAME, PropertyType.PATH, PropertyType.URI, PropertyType.UNDEFINED)) {
            assertFalse(PropertyType.nameFromValue(type), isBulkEditable("body", type, false, false));
        }
    }

    @Test
    public void refusesAHiddenOrProtectedDefinition() {
        assertFalse(isBulkEditable("body", PropertyType.STRING, true, false));
        assertFalse(isBulkEditable("body", PropertyType.STRING, false, true));
    }

    @Test
    public void refusesAResidualDefinition() {
        assertFalse(isBulkEditable("*", PropertyType.STRING, false, false));
        assertFalse(isBulkEditable(null, PropertyType.STRING, false, false));
    }

    @Test
    public void refusesTheSystemProperties() {
        for (String name : Arrays.asList("jcr:title", "j:tagList", "mix:title", "nt:data", "rep:policy")) {
            assertFalse(name, isBulkEditable(name, PropertyType.STRING, false, false));
        }
    }

    @Test
    public void acceptsAPropertyOfAModuleNamespace() {
        assertTrue(isBulkEditable("jdmix:keywords", PropertyType.STRING, false, false));
        assertTrue(isBulkEditable("journal", PropertyType.STRING, false, false));
    }

    @Test
    public void tellsTheReferenceTypes() {
        assertTrue(BulkEligibility.isReference(PropertyType.REFERENCE));
        assertTrue(BulkEligibility.isReference(PropertyType.WEAKREFERENCE));
        assertFalse(BulkEligibility.isReference(PropertyType.STRING));
    }
}
