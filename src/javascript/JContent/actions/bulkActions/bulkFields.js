import gql from 'graphql-tag';
import {parse} from 'graphql';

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

/** The languages a change is written in: null stands for a field that is not translated. */
export const changeLanguages = ({field, languages}, language) => {
    if (!field.internationalized) {
        return [null];
    }

    return languages || [language];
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
 * What an append needs to read before it writes: the values each item holds, per changed
 * property and per language.
 *
 * @returns {{key: string, change: object, language: (string|null)}[]}
 */
export const appendTargets = ({changes, language}) => changes.flatMap((change, c) => (isAppending(change) ?
    changeLanguages(change, language).map((code, l) => ({key: `F${c}L${l}`, change, language: code})) :
    []));

/** The query that reads the held values of the append targets, for queryInBatches. */
export const heldValuesQuery = targets => {
    const declarations = ['$paths: [String!]!'];
    const variables = {};
    const selections = targets.map(({key, change, language}) => {
        declarations.push(`$name${key}: String!`);
        variables[`name${key}`] = change.field.name;
        if (language) {
            declarations.push(`$language${key}: String`);
            variables[`language${key}`] = language;
        }

        return `held${key}: property(name: $name${key}${language ? `, language: $language${key}` : ''}) { values }`;
    });

    return {
        query: parse(`query bulkHeldValues(${declarations.join(', ')}) { jcr(workspace: EDIT) { nodesByPath(paths: $paths) { uuid workspace path ${selections.join(' ')} } } }`),
        variables
    };
};

// A date or a number is stored in another form than the one it was entered in.
const comparable = (field, value) => {
    if (field.kind === EDITOR_KINDS.DATE) {
        const time = new Date(value).getTime();
        return Number.isNaN(time) ? value : time;
    }

    if (field.kind === EDITOR_KINDS.NUMBER) {
        const number = Number(value);
        return Number.isNaN(number) ? value : number;
    }

    return value;
};

/**
 * What a run does with each selected item. An item is written when a change sets or clears a
 * value. When the run only adds values, an item that already holds all of them is not written,
 * so that it is not marked as modified for nothing: it is reported as unchanged.
 *
 * @param paths the selected paths
 * @param names the display name of each path, for the report
 * @param nodes the nodes read by heldValuesQuery, when a change adds values
 * @returns {{toWrite: {path: string, name: (string|undefined), appended: object}[], unchanged: string[]}}
 *          `appended` gives, by target key, the whole list of values the item ends up with
 */
export const planChanges = ({paths, names = new Map(), nodes, changes, language}) => {
    const targets = appendTargets({changes, language});
    const isAlwaysWritten = changes.some(change => !isAppending(change));
    const byPath = new Map((nodes || []).map(node => [node.path, node]));
    const toWrite = [];
    const unchanged = [];
    paths.forEach(path => {
        const appended = {};
        let hasNewValue = false;
        targets.forEach(({key, change}) => {
            const held = byPath.get(path)?.[`held${key}`]?.values || [];
            const heldKeys = new Set(held.map(value => comparable(change.field, value)));
            const added = enteredValues(change.field, change.value)
                .map(value => toStoredValue(change.field, value))
                .filter(value => !heldKeys.has(comparable(change.field, value)));
            hasNewValue = hasNewValue || added.length > 0;
            appended[key] = [...held, ...added];
        });

        if (isAlwaysWritten || hasNewValue) {
            toWrite.push({path, ...(names.get(path) ? {name: names.get(path)} : {}), appended});
        } else {
            unchanged.push(path);
        }
    });
    return {toWrite, unchanged};
};

/**
 * The arguments of bulkMutate that write every change of a run: one `mutateNode` per item carries
 * the mutation of each changed property, and one call per language for a translated property.
 * The server reports an error under the alias of the item, so an item is saved or failed as a whole.
 *
 * @param changes `{field, value, isClearing, mode, languages}[]`
 * @param language the current language, written when a change names no language
 * @returns {{sharedDeclarations: string[], sharedVariables: object, buildItem: function}} `buildItem`
 *          takes the items of planChanges
 */
export const changesMutation = ({changes, language}) => {
    const sharedDeclarations = [];
    const sharedVariables = {};
    const share = (name, type, value) => {
        sharedDeclarations.push(`$${name}: ${type}`);
        sharedVariables[name] = value;
    };

    const parts = changes.map((change, c) => {
        const {field, value, isClearing} = change;
        const isAppended = isAppending(change);
        share(`propertyF${c}`, 'String!', field.name);
        if (!isClearing) {
            share(`typeF${c}`, 'JCRPropertyType!', field.requiredType);
        }

        if (!isClearing && !isAppended && field.multiple) {
            share(`valuesF${c}`, '[String]!', enteredValues(field, value).map(entry => toStoredValue(field, entry)));
        } else if (!isClearing && !isAppended) {
            share(`valueF${c}`, 'String!', toStoredValue(field, value));
        }

        const languages = changeLanguages(change, language).map((code, l) => {
            if (code) {
                share(`languageF${c}L${l}`, 'String', code);
            }

            return code ? `language: $languageF${c}L${l}` : '';
        });
        return {c, field, isClearing, isAppended, languages};
    });

    const buildItem = (item, index) => {
        const declarations = [];
        const variables = {};
        const selections = parts.map(({c, field, isClearing, isAppended, languages}) => {
            const calls = languages.map((argument, l) => {
                if (isClearing) {
                    return `l${l}: delete${argument ? `(${argument})` : ''}`;
                }

                const lead = argument ? `${argument}, ` : '';
                if (isAppended) {
                    const name = `valuesN${index}F${c}L${l}`;
                    declarations.push(`$${name}: [String]!`);
                    variables[name] = item.appended?.[`F${c}L${l}`] || [];
                    return `l${l}: setValues(${lead}type: $typeF${c}, values: $${name})`;
                }

                return field.multiple ?
                    `l${l}: setValues(${lead}type: $typeF${c}, values: $valuesF${c})` :
                    `l${l}: setValue(${lead}type: $typeF${c}, value: $valueF${c})`;
            });
            return `p${c}: mutateProperty(name: $propertyF${c}) { ${calls.join(' ')} }`;
        });
        return {declarations, variables, selection: selections.join(' ')};
    };

    return {sharedDeclarations, sharedVariables, buildItem};
};
