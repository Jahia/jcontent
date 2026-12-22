/*
 * MIT License
 *
 * Copyright (c) 2002 - 2022 Jahia Solutions Group. All rights reserved.
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
package org.jahia.modules.contenteditor.api.forms;

import org.apache.commons.collections4.CollectionUtils;
import org.apache.commons.lang.StringUtils;
import org.jahia.api.Constants;
import org.jahia.api.templates.JahiaTemplateManagerService;
import org.jahia.data.templates.JahiaTemplatesPackage;
import org.jahia.modules.contenteditor.api.forms.model.*;
import org.jahia.modules.contenteditor.graphql.api.types.ContextEntryInput;
import org.jahia.registries.ServicesRegistry;
import org.jahia.services.content.*;
import org.jahia.services.content.decorator.JCRSiteNode;
import org.jahia.services.content.nodetypes.*;
import org.jahia.services.content.nodetypes.initializers.ChoiceListInitializer;
import org.jahia.services.content.nodetypes.initializers.ChoiceListInitializerService;
import org.jahia.services.content.nodetypes.initializers.ChoiceListValue;
import org.jahia.settings.SettingsBean;
import org.jahia.utils.i18n.Messages;
import org.osgi.service.component.annotations.Component;
import org.osgi.service.component.annotations.Reference;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import pl.touk.throwing.ThrowingFunction;

import javax.jcr.RepositoryException;
import java.util.*;
import java.util.function.Predicate;
import java.util.stream.Collectors;

import static org.jahia.modules.contenteditor.utils.ContentEditorUtils.hasComponentPermission;
import static org.jahia.modules.contenteditor.utils.ContentEditorUtils.isLockedAndCannotBeEdited;
import static org.jahia.modules.contenteditor.utils.ContentEditorUtils.resolveNodeFromPathorUUID;

/**
 * Implementation of the Jahia Content Editor Form service. This implementation supports merging with static form
 * definitions declared as JSON files inside DX modules.
 */
@Component(immediate = true)
public class EditorFormServiceImpl implements EditorFormService {
    private static final Logger logger = LoggerFactory.getLogger(EditorFormServiceImpl.class);

    private static final String EDIT = "edit";
    private static final String CREATE = "create";
    private static final String TEMPLATE_MIXIN = "jmix:templateMixin";

    private NodeTypeRegistry nodeTypeRegistry;
    private ChoiceListInitializerService choiceListInitializerService;
    private StaticDefinitionsRegistry staticDefinitionsRegistry;
    private JahiaTemplateManagerService jahiaTemplateManagerService;

    @Reference
    public void setChoiceListInitializerService(ChoiceListInitializerService choiceListInitializerService) {
        this.choiceListInitializerService = choiceListInitializerService;
    }

    @Reference
    public void setNodeTypeRegistry(NodeTypeRegistry nodeTypeRegistry) {
        this.nodeTypeRegistry = nodeTypeRegistry;
    }

    @Reference
    public void setJahiaTemplateManagerService(JahiaTemplateManagerService jahiaTemplateManagerService) {
        this.jahiaTemplateManagerService = jahiaTemplateManagerService;
    }

    @Reference
    public void setStaticDefinitionsRegistry(StaticDefinitionsRegistry staticDefinitionsRegistry) {
        this.staticDefinitionsRegistry = staticDefinitionsRegistry;
    }

    @Override
    public Form getCreateForm(String primaryNodeTypeName, String uuidOrPath, Locale uiLocale, Locale locale) throws EditorFormException {
        try {
            return getEditorForm(nodeTypeRegistry.getNodeType(primaryNodeTypeName), null, resolveNodeFromPathorUUID(uuidOrPath, locale), uiLocale, locale);
        } catch (RepositoryException e) {
            throw new EditorFormException("Error while building create form definition for node: " + uuidOrPath + " and nodeType: " + primaryNodeTypeName, e);
        }
    }

    @Override
    public Form getEditForm(String uuidOrPath, Locale uiLocale, Locale locale) throws EditorFormException {
        try {
            JCRNodeWrapper node = resolveNodeFromPathorUUID(uuidOrPath, locale);
            return getEditorForm(node.getPrimaryNodeType(), node, node.getParent(), uiLocale, locale);
        } catch (RepositoryException e) {
            throw new EditorFormException("Error while building edit form definition for node: " + uuidOrPath, e);
        }
    }



    private Form getEditorForm(ExtendedNodeType primaryNodeType, JCRNodeWrapper existingNode, JCRNodeWrapper parentNode, Locale uiLocale, Locale locale) throws EditorFormException {
        return getEditorForm(primaryNodeType, existingNode, parentNode,
            existingNode != null ? new JcrNodeTypeResolver(existingNode) : null,
            uiLocale, locale);
    }

    @Override
    public Form getEditorForm(ExtendedNodeType primaryNodeType, JCRNodeWrapper existingNode, JCRNodeWrapper parentNode, NodeTypeResolver nodeTypeResolver, Locale uiLocale, Locale locale) throws EditorFormException {
        final String mode = existingNode == null ? CREATE : EDIT;
        final JCRNodeWrapper currentNode = EDIT.equals(mode) ? existingNode : parentNode;

        try {
            final JCRSiteNode site = currentNode.getResolveSite();

            // Get all applied mixins from the node type resolver or supertypes if no resolver is provided.
            Collection<ExtendedNodeType> nodeTypes = (nodeTypeResolver != null) ?
                nodeTypeResolver.getAppliedMixins() : primaryNodeType.getSupertypeSet();

            // Gather all nodetypes and get associated forms
            Set<String> processedNodeTypes = new HashSet<>();
            final SortedSet<DefinitionRegistryItem> mergeSet = new TreeSet<>(DefinitionRegistryItemComparator.INSTANCE);

            // First, primary node type and inherited
            addFormNodeType(primaryNodeType, site, mergeSet, locale, false, processedNodeTypes, nodeTypes);

            // Available extends mixins
            List<ExtendedNodeType> extendMixins = getExtendMixins(primaryNodeType, existingNode, nodeTypeResolver, site);
            for (ExtendedNodeType extendMixin : extendMixins) {
                addFormNodeType(extendMixin, site, mergeSet, locale, true, processedNodeTypes, nodeTypes);
            }

            // Mixins added on node (retrieved from the node type resolver)
            if (nodeTypeResolver != null) {
                for (ExtendedNodeType mixinNodeType : nodeTypeResolver.getAppliedMixins()) {
                    addFormNodeType(mixinNodeType, site, mergeSet, locale, false, processedNodeTypes, nodeTypes);
                }
            }

            // Merge all forms into a new form
            Form form = new Form(mergeSet.stream().filter(f -> isApplicable(f, site)).collect(Collectors.toList()));

            // Post process on sections / fieldSets / fields
            JCRSessionWrapper session = existingNode != null ? existingNode.getSession() : parentNode.getSession();
            boolean canBeEdited = canBeEdited(existingNode);
            boolean fieldSetEditable = existingNode == null || (canBeEdited && existingNode.hasPermission("jcr:nodeTypeManagement"));
            boolean sharedFieldsEditable = existingNode == null || (canBeEdited && existingNode.hasPermission("jcr:modifyProperties"));
            boolean i18nFieldsEditable = existingNode == null || (canBeEdited && existingNode.hasPermission("jcr:modifyProperties_" + session.getWorkspace().getName() + "_" + locale.toString()));

            form.setLabel(form.getLabel() == null && form.getLabelKey() != null ? resolveResourceKey(form.getLabelKey(), uiLocale, site) : form.getLabel());
            form.setDescription(form.getDescription() == null && form.getDescriptionKey() != null ? resolveResourceKey(form.getDescriptionKey(), uiLocale, site) : form.getDescription());
            form.initializeLabel(uiLocale);
            form.getSections().sort(RankedComparator.INSTANCE);

            // Keep track of the list of all fieldSets per nodetype
            Map<String, Collection<FieldSet>> fieldSetsMap = form.getSections().stream()
                .flatMap(s -> s.getFieldSets().stream())
                .collect(Collectors.<FieldSet, String, Collection<FieldSet>>toMap(FieldSet::getName, Collections::singleton, CollectionUtils::union));

            // PASS 1: everything that does not need a field's value constraints -- labels,
            // visibility flags, dynamic/activated/hasEnableSwitch/readOnly, sort order. Constraint
            // resolution can hit JCR (sqlquery/nodes/resourceBundle/subnodes choicelist
            // initializers), so it is deferred to pass 2, after removeFieldsEditedElsewhere has
            // thrown away the sibling copies that would otherwise pay for that resolution and have
            // the result discarded.
            for (Section section : form.getSections()) {
                // Set section label and description if not set
                section.initializeLabel(uiLocale, site);
                section.setVisible((section.isHide() == null || !section.isHide()) &&
                    (section.getRequiredPermission() == null || site.hasPermission(section.getRequiredPermission())) &&
                    (section.getDisplayModes() == null || section.getDisplayModes().contains(mode)));
                section.setExpanded(section.isExpanded() != null && section.isExpanded());
                section.getFieldSets().sort(RankedComparator.INSTANCE);

                for (FieldSet fieldSet : section.getFieldSets()) {
                    // Set fieldSet label and description if not set
                    fieldSet.initializeLabel(uiLocale, site);
                    fieldSet.setVisible((fieldSet.isHide() == null || !fieldSet.isHide()) &&
                        (fieldSet.getRequiredPermission() == null || site.hasPermission(fieldSet.getRequiredPermission())));
                    fieldSet.getFields().sort(RankedComparator.INSTANCE);
                    fieldSet.setActivated(true);
                    fieldSet.setDynamic(false);
                    fieldSet.setHasEnableSwitch(false);
                    fieldSet.setReadOnly(fieldSet.isReadOnly() != null && fieldSet.isReadOnly());

                    // Check if fieldset is dynamic
                    ExtendedNodeType nodeType = fieldSet.getNodeType();
                    if (nodeType != null) {
                        boolean isExtend = isExtend(nodeType, primaryNodeType);
                        if (isExtend) {
                            fieldSet.setDynamic(true);
                            boolean isTemplateMixin = nodeType.isNodeType(TEMPLATE_MIXIN);
                            // A template mixin is one choicelist value among others, so only the one
                            // applied directly is selected. A node carrying one member of a chain of
                            // template mixins is also of the type of every member it extends, and
                            // those members must stay switched off. A node carrying two members
                            // directly, which only an API write can produce, switches both on, and
                            // a shared property is then edited in the first one (see
                            // removeFieldsEditedElsewhere).
                            boolean isActivated = nodeTypeResolver != null && (isTemplateMixin ?
                                nodeTypeResolver.hasMixin(fieldSet.getName()) : nodeTypeResolver.isNodeType(fieldSet.getName()));
                            boolean isAlwaysActivated = fieldSet.isAlwaysActivated() != null && fieldSet.isAlwaysActivated();
                            boolean isActivatedOnCreate = fieldSet.isActivatedOnCreate() != null && fieldSet.isActivatedOnCreate();
                            fieldSet.setActivated(isActivated || isAlwaysActivated || existingNode == null && isActivatedOnCreate);
                            fieldSet.setHasEnableSwitch(!isTemplateMixin);

                            // Update readonly if user does not have permission to add/remove mixin
                            fieldSet.setReadOnly(fieldSet.isReadOnly() || !fieldSetEditable);
                        }
                    }

                    for (Field field : fieldSet.getFields()) {
                        // Set field label and description if not set
                        field.initializeLabel(uiLocale, site, primaryNodeType);
                        field.setVisible((field.isHide() == null || !field.isHide()) &&
                            (field.getRequiredPermission() == null || site.hasPermission(field.getRequiredPermission())));
                        field.setI18n(field.isI18n() != null && field.isI18n());
                        field.setMultiple(field.isMultiple() != null && field.isMultiple());
                        field.setMandatory(field.isMandatory() != null && field.isMandatory());

                        // Update readonly if user does not have permission to edit
                        boolean forceReadOnly = field.getExtendedPropertyDefinition() != null && field.getExtendedPropertyDefinition().isInternationalized() ? !i18nFieldsEditable : !sharedFieldsEditable;
                        field.setReadOnly((field.isReadOnly() != null && field.isReadOnly()) || forceReadOnly);

                        if (field.getSelectorOptionsMap() != null && !field.getSelectorOptionsMap().isEmpty()) {
                            field.setSelectorOptionsMap(replaceBySubstitutor(field.getSelectorOptionsMap()));
                        }
                    }
                }
            }

            // Sibling extend-mixins each keep their own copy of a property inherited from a shared
            // supertype, so that whichever one is switched on shows it (see Form#findAndRemoveField).
            // Two of them switched on at once would put two inputs over a single property, and on
            // save the second silently overwrites the first -- so among the ACTIVE fieldsets the
            // property is edited in one place. The inactive ones keep their copy for when they are
            // switched on. Runs here, between the two passes, because it needs the activated flag
            // pass 1 set, and because it must run before pass 2 resolves constraints: a field
            // dropped here as a duplicate never pays for a choicelist lookup that pass 2 would
            // otherwise throw away. Pass 2 has not yet dropped what the reader cannot see, so this
            // skips a hidden field or fieldset itself rather than relying on that later filter.
            removeFieldsEditedElsewhere(form);

            // PASS 2: value constraints for the fields that survived the de-dup (the JCR-hitting
            // part), then the visibility filters that depend on those fields being final --
            // Field::isVisible, the fieldSet-level and section-level keep-filters below.
            for (Section section : form.getSections()) {
                for (FieldSet fieldSet : section.getFieldSets()) {
                    for (Field field : fieldSet.getFields()) {
                        field.setValueConstraints(getValueConstraints(primaryNodeType, field, existingNode, parentNode, uiLocale, new HashMap<>()));
                    }
                    fieldSet.setFields(fieldSet.getFields().stream()
                        .filter(Field::isVisible)
                        .collect(Collectors.toList()));

                    fieldSet.setVisible(fieldSet.isVisible() && (fieldSet.isHasEnableSwitch() || fieldSet.getFields().stream().anyMatch(Field::isVisible)));
                }

                /*
                 * Keep fieldSets that passes one of the following criteria:
                 *  - Always present
                 *  - Dynamic and unique to this section
                 *    - Dynamic single-occurrence fieldsets are always kept — this includes jmix:templateMixin fieldsets
                 *      with no visible fields that are needed for addMixin tracking even though visible=false
                 *  - Visible and non-empty.
                 */
                section.setFieldSets(section.getFieldSets().stream()
                    .filter(fs -> (fs.isAlwaysPresent() != null && fs.isAlwaysPresent())
                        || (fs.isDynamic() && fieldSetsMap.get(fs.getName()).size() == 1)
                        || (fs.isVisible() && !fs.getFields().isEmpty()))
                    .collect(Collectors.toList()));

                section.setVisible(section.isVisible() && section.getFieldSets().stream().anyMatch(FieldSet::isVisible));
            }

            // Remove empty sections
            form.setSections(form.getSections().stream()
                .filter(Section::isVisible)
                .filter(s -> !s.getFieldSets().isEmpty())
                .collect(Collectors.toList()));

            return form;
        } catch (RepositoryException e) {
            throw new EditorFormException("Error while building edit form definition for node: " + currentNode.getPath() + " and nodeType: " + primaryNodeType.getName(), e);
        }
    }

    private static boolean canBeEdited(JCRNodeWrapper existingNode) throws RepositoryException {
        return existingNode != null && !isLockedAndCannotBeEdited(existingNode) && hasComponentPermission(existingNode);
    }

    private static Map<String, Object> replaceBySubstitutor(Map<String, Object> selectorOptionsMap) {
        Map<String, Object> map = new LinkedHashMap<>();
        for (Map.Entry<String, Object> entry : selectorOptionsMap.entrySet()) {
            Object value = entry.getValue();
            if (value instanceof String) {
                map.put(entry.getKey(), SettingsBean.getInstance().replaceBySubsitutor((String) value));
            } else if (value instanceof Map) {
                map.put(entry.getKey(), replaceBySubstitutor((Map) value));
            } else {
                map.put(entry.getKey(), value);
            }
        }
        return map;
    }

    private void addFormNodeType(ExtendedNodeType nodeType, JCRSiteNode site, SortedSet<DefinitionRegistryItem> formDefinitionsToMerge,
        Locale locale, boolean singleFieldSet, Set<String> processedNodeTypes, Collection<ExtendedNodeType> nodeTypes)
        throws RepositoryException {
        if (!processedNodeTypes.contains(nodeType.getName())) {
            formDefinitionsToMerge.add(FormGenerator.generateForm(nodeType, locale, singleFieldSet));
            formDefinitionsToMerge.addAll(staticDefinitionsRegistry.getFormsForType(nodeType, site, nodeTypes));
            formDefinitionsToMerge.addAll(staticDefinitionsRegistry.getFieldSetsForType(nodeType, site, nodeTypes));

            processedNodeTypes.add(nodeType.getName());
            // A single-fieldset form names its one fieldset after the mixin itself, so a supertype
            // that is a template mixin too is another choicelist value with a fieldset of its own,
            // not a duplicate: marking it would leave that value nothing to show. getExtendMixins
            // takes the type, then each of its supertypes, and lists the extensions of each in the
            // order of the HashSet the registry keeps for it, so which member of a chain got marked
            // first would be decided by hash order. Any other supertype stays marked, so a node
            // carrying both a mixin and its supertype gets no second, empty fieldset for the
            // supertype (#2467).
            processedNodeTypes.addAll(nodeType.getSupertypeSet().stream()
                .filter(supertype -> !singleFieldSet || !supertype.isNodeType(TEMPLATE_MIXIN))
                .map(ExtendedNodeType::getName)
                .collect(Collectors.toList()));
        }
    }

    public static String resolveResourceKey(String key, Locale locale, JCRSiteNode site) {
        // Copied from org.jahia.ajax.gwt.helper.UIConfigHelper.getResources
        // Todo: BACKLOG-10823 - avoid code duplication and use a static shared utility function
        if (key == null || key.isEmpty()) {
            return key;
        }
        logger.debug("Resources key: {}", key);
        String osgiBundleName = null;

        if (key.contains(":")) {
            osgiBundleName = StringUtils.substringBefore(key, ":");
            key = StringUtils.substringAfter(key, ":");
        }

        // First lookup in site templates (with dependencies and internal resources)
        String value = Messages.get(null, site.getTemplatePackage(), key, locale, StringUtils.EMPTY);

        if (StringUtils.isEmpty(value) && osgiBundleName != null) {
            // Then look in module resources (with dependencies and internal resources)
            JahiaTemplatesPackage jahiaTemplatesPackage = ServicesRegistry.getInstance().getJahiaTemplateManagerService().getTemplatePackageRegistry().lookupById(osgiBundleName);
            value = Messages.get(null, jahiaTemplatesPackage, key, locale, StringUtils.EMPTY);
        }
        // Replace placeholders in labels
        value = SettingsBean.getInstance().replaceBySubsitutor(value);

        return value;
    }

    // Takes the UI locale, not the content locale: choicelist display values are editor labels
    // and must follow the UI language, like all other form labels (see initializeLabel calls).
    private List<FieldValueConstraint> getValueConstraints(ExtendedNodeType primaryNodeType, Field editorFormField, JCRNodeWrapper existingNode, JCRNodeWrapper parentNode, Locale uiLocale, Map<String, Object> extendContext) {
        ExtendedPropertyDefinition propertyDefinition = editorFormField.getExtendedPropertyDefinition();
        // selectorOptionsMap is null when a field has no selector options set (consistent with the
        // null checks in getEditorForm and Field.mergeWith); normalize to an empty map to avoid NPEs.
        Map<String, Object> selectorOptions = editorFormField.getSelectorOptionsMap() != null ?
                editorFormField.getSelectorOptionsMap() :
                Collections.emptyMap();
        if (propertyDefinition == null || (propertyDefinition.getSelector() != SelectorType.CHOICELIST && !selectorOptions.containsKey("choicelist"))) {
            return constraintsOrEmpty(editorFormField);
        }

        Map<String, ChoiceListInitializer> initializers = choiceListInitializerService.getInitializers();

        Map<String, Object> context = new HashMap<>();
        context.put("contextType", primaryNodeType);
        context.put("contextNode", existingNode);
        context.put("contextParent", parentNode);
        context.putAll(extendContext);
        List<ChoiceListValue> initialChoiceListValues = new ArrayList<>();
        for (Map.Entry<String, Object> entry : selectorOptions.entrySet()) {
            if (initializers.containsKey(entry.getKey())) {
                initialChoiceListValues = initializers.get(entry.getKey()).getChoiceListValues(propertyDefinition, (String) entry.getValue(), initialChoiceListValues, uiLocale, context);
            }
        }

        // If we cannot get choicelist initializer with selector options return default constraints
        return selectorOptions.isEmpty() ? constraintsOrEmpty(editorFormField) : toValueConstraints(initialChoiceListValues);
    }

    /**
     * A field's own constraints, never null. A field carries none when it has no JCR property
     * definition behind it or no choicelist to resolve -- a plain text property, or the bare copy a
     * fieldset gets when it may not take a field from a sibling. The clients read this list without
     * checking it, so handing them null turns a form that merely has nothing to choose from into a
     * failed render.
     */
    private static List<FieldValueConstraint> constraintsOrEmpty(Field editorFormField) {
        List<FieldValueConstraint> constraints = editorFormField.getValueConstraints();
        return constraints != null ? constraints : new ArrayList<>();
    }

    private static List<FieldValueConstraint> toValueConstraints(List<ChoiceListValue> choiceListValues) {
        List<FieldValueConstraint> valueConstraints = new ArrayList<>();
        for (ChoiceListValue choiceListValue : choiceListValues) {
            FieldValueConstraint cst = new FieldValueConstraint();
            cst.setDisplayValue(choiceListValue.getDisplayName());
            cst.setValue(FieldValue.convert(choiceListValue.getValue()));
            cst.setPropertyList(choiceListValue.getProperties() != null ?
                    choiceListValue.getProperties().entrySet().stream().map(e -> new Property(e.getKey(), e.getValue().toString())).collect(Collectors.toList()) :
                    new ArrayList<>()
            );
            valueConstraints.add(cst);
        }
        return valueConstraints;
    }

    /**
     * Whether the form shows the fieldset of {@code nodeType} as an optional one: a mixin that declares
     * {@code extends} and that the primary type does not inherit. The editor turns such a fieldset off
     * with its switch, or, for a template mixin, by selecting another value of its choicelist.
     */
    private static boolean isExtend(ExtendedNodeType nodeType, ExtendedNodeType primaryNodeType) {
        return !nodeType.getMixinExtends().isEmpty() && !primaryNodeType.isNodeType(nodeType.getName());
    }

    private List<ExtendedNodeType> getExtendMixins(ExtendedNodeType type, JCRNodeWrapper existingNode, NodeTypeResolver nodeTypeResolver, JCRSiteNode site) throws RepositoryException {
        // Only filter by installed modules when we're in a site context (path starts with /sites/)
        // For system-level calls, all modules are considered available
        Set<String> installedModules = site != null && site.getPath().startsWith("/sites/") ? site.getInstalledModulesWithAllDependencies() : null;

        Map<String, Set<ExtendedNodeType>> mixinExtensions = indexByBaseName(NodeTypeRegistry.getInstance().getMixinExtensions());
        Set<String> visited = new HashSet<>();
        visited.add(type.getName());
        List<ExtendedNodeType> res = collectNewExtensions(type, mixinExtensions, extension -> true, installedModules, visited);

        // A mixin applied to the node is a base like the primary type when its fieldset is not optional:
        // the editor cannot remove it, so no extension of it can be left without it. An optional one is
        // either on the form already, through the walk from the type, or applied outside its extends: its
        // inherited choicelist can then sit in a fieldset that stays on once the mixin is off, so it is
        // no base. Only a node that exists carries its mixins: in a create form the save adds no mixin
        // that the resolver lists, so none of them can be a base.
        if (existingNode != null && nodeTypeResolver != null) {
            for (ExtendedNodeType appliedMixin : nodeTypeResolver.getAppliedMixins()) {
                if (!isExtend(appliedMixin, type)) {
                    res.addAll(collectNewExtensions(appliedMixin, mixinExtensions, extension -> true, installedModules, visited));
                }
            }
        }
        List<ExtendedNodeType> nested = collectNestedTemplateMixins(res, mixinExtensions, installedModules, visited);

        // If mixin A extends mixin B and both are in the list, remove B: A already carries B's
        // properties via the supertype chain, so B's fieldset would put a second enable switch on
        // the form over a fieldset the reader has no reason to turn on by itself.
        //
        // That only holds for a fieldset the reader can switch. A jmix:templateMixin has no enable
        // switch, as setHasEnableSwitch above sets, so dropping it hides no switch and instead leaves it
        // no fieldset: where a chain of template mixins are each a value of an addMixin choicelist,
        // every member but the most derived one would show nothing when selected.
        //
        // The nested template mixins join the list after this pass: one that inherits a first-level
        // mixin would otherwise take away that mixin's switch, the only way to turn it on.
        res.removeIf(mixin -> !mixin.isNodeType(TEMPLATE_MIXIN) && res.stream()
            .anyMatch(other -> !other.getName().equals(mixin.getName()) && other.isNodeType(mixin.getName())));
        res.addAll(nested);

        return res;
    }

    /**
     * Collects the template mixins reached from {@code roots}, the mixins of level 1: those that extend
     * one of them or one of its supertypes, then those that extend each of these, and so on.
     * A template mixin that extends a supertype of an extension of the type (e.g. cemix:internalLink
     * extends cemix:commonLink, a supertype of cemix:mixinExtendWithLink, which extends
     * cent:nodetypeVanilla) is found when that extension is processed.
     *
     * <p>Only jmix:templateMixin is followed. A nested extension's fieldset is not tied to the mixin it
     * extends, so any other mixin would get its own enable switch and could be applied to a node that
     * lacks its base. A template mixin has no switch: the addMixin choicelist of its base turns it on,
     * and that choicelist only shows once the base fieldset is on.
     */
    private List<ExtendedNodeType> collectNestedTemplateMixins(List<ExtendedNodeType> roots, Map<String, Set<ExtendedNodeType>> mixinExtensions,
                                                               Set<String> installedModules, Set<String> visited) {
        List<ExtendedNodeType> res = new ArrayList<>();
        Deque<ExtendedNodeType> toProcess = new ArrayDeque<>(roots);
        while (!toProcess.isEmpty()) {
            List<ExtendedNodeType> found = collectNewExtensions(toProcess.poll(), mixinExtensions, extension -> extension.isNodeType(TEMPLATE_MIXIN),
                installedModules, visited);
            res.addAll(found);
            toProcess.addAll(found);
        }
        return res;
    }

    /**
     * The available mixins that {@code accepted} keeps among those registered as extending {@code type}
     * or one of its supertypes, minus those already in {@code visited}, which this adds them to. The
     * visited set keeps a diamond or a cycle from adding a mixin twice.
     */
    private List<ExtendedNodeType> collectNewExtensions(ExtendedNodeType type, Map<String, Set<ExtendedNodeType>> mixinExtensions,
                                                        Predicate<ExtendedNodeType> accepted, Set<String> installedModules, Set<String> visited) {
        List<ExtendedNodeType> res = new ArrayList<>();
        for (ExtendedNodeType extension : getDirectExtensions(type, mixinExtensions)) {
            if (accepted.test(extension) && visited.add(extension.getName()) && isExtensionAvailable(extension, installedModules)) {
                res.add(extension);
            }
        }
        return res;
    }

    /**
     * The mixin extensions of the registry, keyed by the name of the type they extend.
     */
    private static Map<String, Set<ExtendedNodeType>> indexByBaseName(Map<ExtendedNodeType, Set<ExtendedNodeType>> mixinExtensions) {
        Map<String, Set<ExtendedNodeType>> res = new HashMap<>();
        mixinExtensions.forEach((base, extensions) -> res.computeIfAbsent(base.getName(), name -> new LinkedHashSet<>()).addAll(extensions));
        return res;
    }

    /**
     * The mixins registered as extending {@code type} or one of its supertypes. These are the names for
     * which {@code type.isNodeType} answers true, nt:base included.
     */
    private static List<ExtendedNodeType> getDirectExtensions(ExtendedNodeType type, Map<String, Set<ExtendedNodeType>> mixinExtensions) {
        Set<String> names = new LinkedHashSet<>();
        names.add(type.getName());
        type.getSupertypeSet().forEach(supertype -> names.add(supertype.getName()));
        names.add(Constants.NT_BASE);
        List<ExtendedNodeType> res = new ArrayList<>();
        for (String name : names) {
            res.addAll(mixinExtensions.getOrDefault(name, Collections.emptySet()));
        }
        return res;
    }

    /**
     * Determines whether a mixin extension is available in the current context.
     * When {@code installedModules} is {@code null} (system-level call) all extensions are available.
     * Otherwise, an extension that no module declares is available, and so is one from a system module
     * or from a module installed on the site.
     */
    private boolean isExtensionAvailable(ExtendedNodeType extension, Set<String> installedModules) {
        if (installedModules == null || extension.getTemplatePackage() == null) {
            return true;
        }

        return extension.getTemplatePackage().getModuleType().equalsIgnoreCase("system")
            || installedModules.contains(extension.getTemplatePackage().getId());
    }

    /**
     * Leaves one editable copy of each property among the fieldsets that are actually active,
     * keeping the first and dropping the rest. Fieldsets that are not active are left alone: their
     * copy is what makes the property appear when the reader switches them on.
     *
     * <p>Identity is {@link Field#getKey()}, declaring type plus name, so this only ever collapses
     * what is genuinely one property -- two inherited copies of the same supertype definition, not
     * two properties that merely share a name.
     *
     * <p>Runs between the two post-processing passes over the form, so a field's {@code visible}
     * flag is set (pass 1) but its value constraints are not resolved yet (pass 2) -- fields and
     * fieldsets pass 2 will later drop are all still present here. Both are therefore tested
     * explicitly: only a visible field in a visible fieldset can claim a property or be dropped as
     * a duplicate of one. A field or fieldset the reader will never see is not a place the property
     * is edited, and letting one claim a property here would strip it from the copy that IS shown.
     */
    private static void removeFieldsEditedElsewhere(Form form) {
        Set<String> alreadyEditable = new HashSet<>();
        for (Section section : form.getSections()) {
            for (FieldSet fieldSet : section.getFieldSets()) {
                if (Boolean.TRUE.equals(fieldSet.isActivated()) && Boolean.TRUE.equals(fieldSet.isVisible())) {
                    fieldSet.getFields().removeIf(field -> field.isVisible() && !alreadyEditable.add(field.getKey()));
                }
            }
        }
    }

    boolean isApplicable(DefinitionRegistryItem form, JCRSiteNode site) {
        if (form.getOriginBundle() != null) {
            String name = form.getOriginBundle().getSymbolicName();
            JahiaTemplatesPackage tpl = jahiaTemplateManagerService.getTemplatePackageById(name);
            if ("system".equals(tpl.getModuleType())) {
                return true;
            }

            return site.getInstalledModulesWithAllDependencies().contains(name);
        }

        return true;
    }

    @Override
    public List<FieldValueConstraint> getFieldConstraints(String nodeUuidOrPath, String parentNodeUuidOrPath, String primaryNodeType, String fieldNodeType, String fieldName, List<ContextEntryInput> context, Locale uiLocale, Locale locale) throws EditorFormException {
        try {
            JCRNodeWrapper node = nodeUuidOrPath != null ? resolveNodeFromPathorUUID(nodeUuidOrPath, locale) : null;
            JCRNodeWrapper parentNode = resolveNodeFromPathorUUID(parentNodeUuidOrPath, locale);
            ExtendedNodeType nodeType = NodeTypeRegistry.getInstance().getNodeType(primaryNodeType);

            Map<String, Object> extendContext = new HashMap<>();
            for (ContextEntryInput contextEntry : context) {
                if (contextEntry.getValue() != null) {
                    extendContext.put(contextEntry.getKey(), contextEntry.getValue());
                }
            }

            Form f = getEditorForm(nodeType, node, parentNode, uiLocale, locale);
            return f.getSections().stream()
                .flatMap(section -> section.getFieldSets().stream())
                .flatMap(fieldSet -> fieldSet.getFields().stream())
                .filter(field -> (fieldNodeType.equals(field.getDeclaringNodeType()) || primaryNodeType.equals(field.getDeclaringNodeType())) && fieldName.equals(field.getName()))
                .findFirst()
                .map(ThrowingFunction.unchecked(field -> getValueConstraints(nodeType, field, node, parentNode, uiLocale, extendContext)))
                .orElse(Collections.emptyList());
        } catch (RepositoryException e) {
            throw new EditorFormException("Error while building field constraints for" + " node: " + nodeUuidOrPath + ", node type: " + primaryNodeType + ", parent node: " + parentNodeUuidOrPath + ", field node type: " + fieldNodeType + ", field name: " + fieldName, e);
        }
    }

}
