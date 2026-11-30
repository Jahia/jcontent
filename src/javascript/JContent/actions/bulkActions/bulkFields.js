import gql from 'graphql-tag';
import {bulkServerMutation} from './bulkBatches';

// `properties` of a node type lists its own definitions and the ones it inherits from its
// supertypes. The mixins added to a node are not supertypes of its primary type: they are read
// from `mixinTypes`.
export const BulkFieldsQuery = gql`
    query bulkFields($paths: [String!]!, $language: String!) {
        jcr(workspace: EDIT) {
            nodesByPath(paths: $paths) {
                uuid
                workspace
                path
                displayName(language: $language)
                primaryNodeType {
                    name
                    properties {
                        ...BulkFieldDefinition
                    }
                }
                mixinTypes {
                    name
                    properties {
                        ...BulkFieldDefinition
                    }
                }
            }
        }
    }

    fragment BulkFieldDefinition on JCRPropertyDefinition {
        name
        displayName(language: $language)
        requiredType
        multiple
        internationalized
        mandatory
        hidden
        protected
        constraints
    }
`;

export const EDITOR_KINDS = {
    TEXT: 'text',
    NUMBER: 'number',
    DATE: 'date',
    BOOLEAN: 'boolean',
    CHOICE: 'choice',
    REFERENCE: 'reference'
};

export const VALUE_MODES = {
    REPLACE: 'replace',
    APPEND: 'append'
};

const NUMBER_TYPES = ['LONG', 'DOUBLE', 'DECIMAL'];
const VALUE_TYPES = ['STRING', 'BOOLEAN', 'DATE', ...NUMBER_TYPES];
export const REFERENCE_TYPES = ['REFERENCE', 'WEAKREFERENCE'];
const EDITABLE_TYPES = [...VALUE_TYPES, ...REFERENCE_TYPES];
const EXPORTABLE_TYPES = [...EDITABLE_TYPES, 'NAME', 'PATH', 'URI'];
const SYSTEM_PREFIXES = ['jcr:', 'j:', 'mix:', 'nt:', 'rep:'];

/**
 * Whether a property definition can be edited in bulk: a value an editor types, chooses or picks,
 * not a system property, a binary or a wildcard definition.
 */
export const isBulkEditable = (definition, types = EDITABLE_TYPES, prefixes = SYSTEM_PREFIXES) => Boolean(definition) &&
    !definition.hidden &&
    !definition.protected &&
    definition.name !== '*' &&
    types.includes(definition.requiredType) &&
    !prefixes.some(prefix => definition.name.startsWith(prefix));

// An export reads `jcr:title` and the other `jcr:` properties an editor fills; the protected ones are already left out.
const EXPORT_EXCLUDED_PREFIXES = SYSTEM_PREFIXES.filter(prefix => prefix !== 'jcr:');

/** Whether a property definition can be exported: an editable one or a name, path or URI. */
export const isExportable = definition => isBulkEditable(definition, EXPORTABLE_TYPES, EXPORT_EXCLUDED_PREFIXES);

export const editorKind = field => {
    if (REFERENCE_TYPES.includes(field.requiredType)) {
        return EDITOR_KINDS.REFERENCE;
    }

    if (field.requiredType === 'BOOLEAN') {
        return EDITOR_KINDS.BOOLEAN;
    }

    if (field.requiredType === 'DATE') {
        return EDITOR_KINDS.DATE;
    }

    if (NUMBER_TYPES.includes(field.requiredType)) {
        return EDITOR_KINDS.NUMBER;
    }

    return field.constraints?.length > 0 ? EDITOR_KINDS.CHOICE : EDITOR_KINDS.TEXT;
};

const mixinsOf = node => node.mixinTypes || [];

/**
 * The fields that every selected item has: the editable properties of the first item that every
 * other selected item also has, with the same type and cardinality. The properties of an item are
 * the ones of its type and of the mixins it carries.
 *
 * @param nodes the selected nodes, with `primaryNodeType.properties` and `mixinTypes.properties`
 * @param keep the filter of the definitions to keep, isBulkEditable by default
 * @returns {Array} fields sorted by label, each a property definition with `key`, `label` and `kind`
 */
export const commonFields = (nodes, keep = isBulkEditable) => {
    // Many items share one type and one set of mixins: their definitions are compared once.
    const shapes = new Map();
    (nodes || []).forEach(node => {
        if (node?.primaryNodeType) {
            const shape = [node.primaryNodeType.name, ...mixinsOf(node).map(mixin => mixin.name).sort()].join(' ');
            if (!shapes.has(shape)) {
                shapes.set(shape, [...(node.primaryNodeType.properties || []), ...mixinsOf(node).flatMap(mixin => mixin.properties || [])]);
            }
        }
    });

    if (shapes.size === 0) {
        return [];
    }

    const [first, ...others] = [...shapes.values()];
    const sameDefinition = (definition, candidates) => candidates.some(candidate => candidate.name === definition.name &&
        candidate.requiredType === definition.requiredType &&
        candidate.multiple === definition.multiple);

    const byName = new Map();
    first.filter(definition => keep(definition))
        .filter(definition => others.every(properties => sameDefinition(definition, properties)))
        .forEach(definition => {
            if (!byName.has(definition.name)) {
                byName.set(definition.name, definition);
            }
        });

    return [...byName.values()]
        .map(definition => ({
            ...definition,
            key: definition.name,
            label: definition.displayName || definition.name,
            kind: editorKind(definition)
        }))
        .sort((a, b) => a.label.localeCompare(b.label));
};

/** The fields a row of the dialog offers: a field is changed once in a run, so not the ones of the other rows. */
export const availableFields = (fields, rows, row) => {
    const taken = new Set(rows.filter(other => other.id !== row.id && other.fieldKey).map(other => other.fieldKey));
    return fields.filter(field => !taken.has(field.key));
};

/** The value a row starts with: a list for the values chosen one by one, a text for the ones typed. */
export const initialValue = field => {
    if (field?.multiple) {
        return [EDITOR_KINDS.CHOICE, EDITOR_KINDS.REFERENCE].includes(field.kind) ? [] : '';
    }

    return field?.kind === EDITOR_KINDS.BOOLEAN ? 'false' : '';
};

export const DEFAULT_PICKER = 'editorial';

/**
 * The picker that chooses the value of a reference field. The constraints of a reference are the
 * node types it accepts: a registered picker that selects exactly these types is used, and any
 * other constraint narrows what the default picker selects.
 *
 * @param field the reference field
 * @param configs the registered picker configurations, each with `key` and `selectableTypesTable`
 * @returns {{type: string, selectableTypesTable: (string[]|undefined)}}
 */
export const referencePicker = (field, configs = []) => {
    const constraints = (field.constraints || []).filter(Boolean);
    if (constraints.length === 0) {
        return {type: DEFAULT_PICKER};
    }

    const match = configs.find(config => !config.cmp &&
        config.selectableTypesTable?.length === constraints.length &&
        constraints.every(type => config.selectableTypesTable.includes(type)));
    return match ? {type: match.key} : {type: DEFAULT_PICKER, selectableTypesTable: constraints};
};

/**
 * The value to store for what the editor entered: a date input gives a day, which is stored as
 * the start of that day in the editor's time zone.
 */
export const toStoredValue = (field, value) => {
    if (field.kind === EDITOR_KINDS.DATE && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return new Date(`${value}T00:00:00`).toISOString();
    }

    return String(value ?? '');
};

/**
 * The values entered for a multiple field, each once. A text area holds one value per line: a
 * comma is part of a value.
 */
export const enteredValues = (field, value) => {
    const entries = Array.isArray(value) ? value : String(value ?? '').split(/\r?\n/);
    return [...new Set(entries.map(entry => String(entry ?? '').trim()).filter(Boolean))];
};

/** Whether a change adds to the values an item holds, rather than replacing them. */
export const isAppending = ({field, isClearing, mode}) => Boolean(field?.multiple) && !isClearing && mode === VALUE_MODES.APPEND;

/**
 * Whether the dialog has a value it can save for this field.
 *
 * @param change `{field, value, isClearing, mode, languages}`: `languages` is absent to write a
 *        translated field in the current language only
 */
export const canSave = ({field, value, isClearing, languages}) => {
    if (!field) {
        return false;
    }

    if (field.internationalized && languages?.length === 0) {
        return false;
    }

    if (isClearing) {
        return !field.mandatory;
    }

    return field.multiple ? enteredValues(field, value).length > 0 : String(value ?? '').trim() !== '';
};

/** Whether a run can start: at least one change, each on its own field and with a value to save. */
export const canSaveAll = changes => changes.length > 0 &&
    changes.every(change => canSave(change)) &&
    new Set(changes.map(change => change.field.key)).size === changes.length;

/**
 * The arguments of bulkRunOnServer that write every change of a run. The server saves an item
 * with all its changes or none, and leaves alone an item that only receives values it already holds.
 *
 * @param changes `{field, value, isClearing, mode, languages}[]`
 * @param language the current language, written when a change names no language
 */
export const changesRun = ({changes, language}) => ({
    field: 'bulkSetProperties',
    mutation: bulkServerMutation('bulkSetProperties', {changes: '[InputJContentBulkPropertyChange]!', language: 'String'}),
    variables: {
        language,
        changes: changes.map(change => {
            const {field, value, isClearing, languages} = change;
            const target = {name: field.name, ...(field.internationalized && languages ? {languages} : {})};
            if (isClearing) {
                return {...target, clear: true};
            }

            return field.multiple ? {
                ...target,
                values: enteredValues(field, value).map(entry => toStoredValue(field, entry)),
                mode: isAppending(change) ? 'APPEND' : 'REPLACE'
            } : {...target, values: [toStoredValue(field, value)]};
        })
    }
});
