import {print} from 'graphql';
import {buildBulkDocument} from './bulkMutate';
import {
    appendTargets,
    availableFields,
    canSave,
    canSaveAll,
    changesMutation,
    commonFields,
    EDITOR_KINDS,
    enteredValues,
    heldValuesQuery,
    isBulkEditable,
    isExportable,
    planChanges,
    referencePicker,
    toStoredValue,
    VALUE_MODES
} from './bulkFields';

const property = (name, extra = {}) => ({
    name,
    displayName: name.toUpperCase(),
    requiredType: 'STRING',
    multiple: false,
    internationalized: false,
    mandatory: false,
    hidden: false,
    protected: false,
    constraints: [],
    ...extra
});

const node = (type, properties, mixins = {}) => ({
    path: `/sites/test/${type}`,
    primaryNodeType: {name: type, properties},
    mixinTypes: Object.entries(mixins).map(([name, mixinProperties]) => ({name, properties: mixinProperties}))
});

const fieldOf = (name, extra = {}) => commonFields([node('type', [property(name, extra)])])[0];
const text = fieldOf('author');
const tags = fieldOf('keywords', {multiple: true});
const translated = fieldOf('teaser', {internationalized: true});

describe('isBulkEditable', () => {
    it('should keep a plain property', () => {
        expect(isBulkEditable(property('author'))).toBe(true);
    });

    it.each(['REFERENCE', 'WEAKREFERENCE'])('should keep a %s property', requiredType => {
        expect(isBulkEditable(property('image', {requiredType}))).toBe(true);
        expect(isBulkEditable(property('images', {requiredType, multiple: true}))).toBe(true);
    });

    it('should drop a system reference', () => {
        expect(isBulkEditable(property('j:defaultCategory', {requiredType: 'WEAKREFERENCE'}))).toBe(false);
    });

    it.each([
        ['hidden', property('author', {hidden: true})],
        ['protected', property('author', {protected: true})],
        ['system', property('jcr:title')],
        ['jahia', property('j:tagList')],
        ['wildcard', property('*')],
        ['binary', property('data', {requiredType: 'BINARY'})]
    ])('should drop a %s property', (_, definition) => {
        expect(isBulkEditable(definition)).toBe(false);
    });
});

describe('isExportable', () => {
    it('should keep jcr:title and references, and drop protected and jahia properties', () => {
        expect(isExportable(property('jcr:title'))).toBe(true);
        expect(isExportable(property('image', {requiredType: 'WEAKREFERENCE'}))).toBe(true);
        expect(isExportable(property('jcr:created', {requiredType: 'DATE', protected: true}))).toBe(false);
        expect(isExportable(property('j:tagList'))).toBe(false);
        expect(isExportable(property('data', {requiredType: 'BINARY'}))).toBe(false);
    });
});

describe('commonFields', () => {
    it('should list the editable fields of one type, sorted by label, with their editor', () => {
        const fields = commonFields([node('news', [
            property('title'),
            property('date', {requiredType: 'DATE'}),
            property('jcr:created', {requiredType: 'DATE'}),
            property('level', {constraints: ['low', 'high']})
        ])]);
        expect(fields.map(field => [field.key, field.kind])).toEqual([
            ['date', EDITOR_KINDS.DATE],
            ['level', EDITOR_KINDS.CHOICE],
            ['title', EDITOR_KINDS.TEXT]
        ]);
    });

    it('should keep only the fields that every selected type declares the same way', () => {
        const fields = commonFields([
            node('news', [property('title'), property('author'), property('rank', {requiredType: 'LONG'})]),
            node('event', [property('title'), property('rank', {requiredType: 'STRING'})]),
            node('news', [property('title'), property('author'), property('rank', {requiredType: 'LONG'})])
        ]);
        expect(fields.map(field => field.key)).toEqual(['title']);
    });

    it('should list nothing without nodes', () => {
        expect(commonFields(undefined)).toEqual([]);
    });
});

describe('toStoredValue', () => {
    it('should store a day as the start of that day', () => {
        expect(toStoredValue({kind: EDITOR_KINDS.DATE}, '2026-11-16')).toEqual(new Date('2026-11-16T00:00:00').toISOString());
    });

    it('should store other values as text', () => {
        expect(toStoredValue({kind: EDITOR_KINDS.NUMBER}, 12)).toEqual('12');
    });
});

describe('commonFields with mixins', () => {
    const seo = [property('seoKeywords', {multiple: true}), property('seoTitle')];

    it('should offer the properties of a mixin that every selected item carries', () => {
        const fields = commonFields([
            node('news', [property('title')], {'jmix:seo': seo}),
            node('event', [property('title')], {'jmix:seo': seo, 'jmix:other': [property('other')]})
        ]);
        expect(fields.map(({key}) => key)).toEqual(['seoKeywords', 'seoTitle', 'title']);
    });

    it('should not offer the properties of a mixin that one selected item lacks', () => {
        const fields = commonFields([
            node('news', [property('title')], {'jmix:seo': seo}),
            node('news', [property('title')])
        ]);
        expect(fields.map(({key}) => key)).toEqual(['title']);
    });

    it('should match a property a type declares with the same one another item gets from a mixin', () => {
        const fields = commonFields([
            node('news', [property('seoTitle')]),
            node('event', [], {'jmix:seo': seo})
        ]);
        expect(fields.map(({key}) => key)).toEqual(['seoTitle']);
    });

    it('should keep the same type and cardinality rule for a mixin property', () => {
        const fields = commonFields([
            node('news', [], {'jmix:seo': seo}),
            node('event', [], {'jmix:seoSingle': [property('seoKeywords'), property('seoTitle')]})
        ]);
        expect(fields.map(({key}) => key)).toEqual(['seoTitle']);
    });

    it('should offer a property once when the type and a mixin both declare it, and drop the system ones of a mixin', () => {
        const fields = commonFields([node('news', [property('seoTitle')], {'jmix:seo': [...seo, property('j:tagList', {multiple: true})]})]);
        expect(fields.map(({key}) => key)).toEqual(['seoKeywords', 'seoTitle']);
    });

    it('should offer a reference with the reference editor', () => {
        const fields = commonFields([node('news', [property('image', {requiredType: 'WEAKREFERENCE', constraints: ['jmix:image']})])]);
        expect(fields.map(({key, kind}) => [key, kind])).toEqual([['image', EDITOR_KINDS.REFERENCE]]);
    });
});

describe('availableFields', () => {
    it('should offer a field to one row only', () => {
        const fields = [text, tags, translated];
        const rows = [{id: 0, fieldKey: 'author'}, {id: 1, fieldKey: null}, {id: 2, fieldKey: 'teaser'}];
        expect(availableFields(fields, rows, rows[0]).map(({key}) => key)).toEqual(['author', 'keywords']);
        expect(availableFields(fields, rows, rows[1]).map(({key}) => key)).toEqual(['keywords']);
    });
});

describe('referencePicker', () => {
    const configs = [
        {key: 'editorial', selectableTypesTable: ['jnt:page', 'jmix:editorialContent']},
        {key: 'legacy', cmp: () => null, selectableTypesTable: ['jmix:image']},
        {key: 'image', selectableTypesTable: ['jmix:image']}
    ];

    it('should use the editorial picker for a reference without constraint', () => {
        expect(referencePicker({constraints: []}, configs)).toEqual({type: 'editorial'});
    });

    it('should use the picker that selects exactly the accepted types', () => {
        expect(referencePicker({constraints: ['jmix:image']}, configs)).toEqual({type: 'image'});
    });

    it('should narrow the editorial picker to the accepted types that no picker matches', () => {
        expect(referencePicker({constraints: ['jnt:news']}, configs)).toEqual({type: 'editorial', selectableTypesTable: ['jnt:news']});
    });
});

describe('enteredValues', () => {
    it('should read one value per line and never split on a comma', () => {
        expect(enteredValues(tags, 'red, dark\n blue \n\nred, dark\r\ngreen')).toEqual(['red, dark', 'blue', 'green']);
    });

    it('should keep the chosen values of a list, each once', () => {
        expect(enteredValues(tags, ['a', 'b', 'a'])).toEqual(['a', 'b']);
    });
});

describe('canSave', () => {
    it('should refuse to clear a mandatory field', () => {
        expect(canSave({field: {mandatory: true}, isClearing: true})).toBe(false);
        expect(canSave({field: {mandatory: false}, isClearing: true})).toBe(true);
    });

    it('should need a value', () => {
        expect(canSave({field: {}, value: '  '})).toBe(false);
        expect(canSave({field: {}, value: 'x'})).toBe(true);
        expect(canSave({field: {multiple: true}, value: []})).toBe(false);
        expect(canSave({field: {multiple: true}, value: ' \n '})).toBe(false);
        expect(canSave({field: {multiple: true}, value: 'a\nb'})).toBe(true);
    });

    it('should need a language for a translated field, and ignore the choice for another field', () => {
        expect(canSave({field: translated, value: 'x', languages: []})).toBe(false);
        expect(canSave({field: translated, value: 'x', languages: ['fr']})).toBe(true);
        expect(canSave({field: translated, value: 'x'})).toBe(true);
        expect(canSave({field: text, value: 'x', languages: []})).toBe(true);
    });
});

describe('canSaveAll', () => {
    it('should need at least one change, and a value for each', () => {
        expect(canSaveAll([])).toBe(false);
        expect(canSaveAll([{field: text, value: 'x'}, {field: tags, value: ''}])).toBe(false);
        expect(canSaveAll([{field: text, value: 'x'}, {field: tags, value: 'a'}])).toBe(true);
    });

    it('should refuse two changes on one field', () => {
        expect(canSaveAll([{field: text, value: 'x'}, {field: text, value: 'y'}])).toBe(false);
    });
});

describe('changesMutation', () => {
    const build = (changes, items = [{path: '/a'}, {path: '/b'}], language = 'en') => {
        const {sharedDeclarations, sharedVariables, buildItem} = changesMutation({changes, language});
        const {document, variables} = buildBulkDocument({items, buildItem, sharedDeclarations});
        return {printed: print(document).replace(/\s+/g, ' '), variables: {...sharedVariables, ...variables}};
    };

    it('should write several fields with one mutateNode per item', () => {
        const {printed, variables} = build([
            {field: text, value: 'Jane'},
            {field: tags, value: 'a\nb'},
            {field: fieldOf('subtitle'), isClearing: true}
        ]);
        expect(printed.match(/mutateNode/g)).toHaveLength(2);
        expect(printed).toContain('n0: mutateNode(pathOrId: $path0) { ' +
            'p0: mutateProperty(name: $propertyF0) { l0: setValue(type: $typeF0, value: $valueF0) } ' +
            'p1: mutateProperty(name: $propertyF1) { l0: setValues(type: $typeF1, values: $valuesF1) } ' +
            'p2: mutateProperty(name: $propertyF2) { l0: delete } }');
        expect(printed).toContain('n1: mutateNode(pathOrId: $path1) { p0: mutateProperty');
        expect(variables).toEqual({
            path0: '/a',
            path1: '/b',
            propertyF0: 'author',
            typeF0: 'STRING',
            valueF0: 'Jane',
            propertyF1: 'keywords',
            typeF1: 'STRING',
            valuesF1: ['a', 'b'],
            propertyF2: 'subtitle'
        });
    });

    it('should declare every variable it passes, and use every variable it declares', () => {
        const {printed, variables} = build([
            {field: translated, value: 'x', languages: ['en', 'fr']},
            {field: tags, value: 'a', mode: VALUE_MODES.APPEND},
            {field: text, isClearing: true}
        ], [{path: '/a', appended: {F1L0: ['z', 'a']}}]);
        Object.keys(variables).forEach(name => {
            expect(printed.match(new RegExp(`\\$${name}\\b`, 'g'))?.length).toBeGreaterThanOrEqual(2);
        });
        expect(printed.match(/\$\w+:/g)).toHaveLength(Object.keys(variables).length);
    });

    it('should write a translated value in the current language only by default', () => {
        const {printed, variables} = build([{field: translated, value: 'Bonjour'}], [{path: '/a'}], 'fr');
        expect(printed).toContain('p0: mutateProperty(name: $propertyF0) { l0: setValue(language: $languageF0L0, type: $typeF0, value: $valueF0) }');
        expect(variables.languageF0L0).toEqual('fr');
    });

    it('should write one mutation per chosen language, and none for the current language when it is not chosen', () => {
        const {printed, variables} = build([{field: translated, value: 'x', languages: ['de', 'fr']}], [{path: '/a'}], 'en');
        expect(printed).toContain('p0: mutateProperty(name: $propertyF0) { ' +
            'l0: setValue(language: $languageF0L0, type: $typeF0, value: $valueF0) ' +
            'l1: setValue(language: $languageF0L1, type: $typeF0, value: $valueF0) }');
        expect(variables).toMatchObject({languageF0L0: 'de', languageF0L1: 'fr'});
        expect(Object.values(variables)).not.toContain('en');
    });

    it('should clear a translated value in each chosen language', () => {
        const {printed} = build([{field: translated, isClearing: true, languages: ['en', 'fr']}], [{path: '/a'}]);
        expect(printed).toContain('{ l0: delete(language: $languageF0L0) l1: delete(language: $languageF0L1) }');
    });

    it('should ignore the languages for a field that is not translated', () => {
        const {printed, variables} = build([{field: text, value: 'x', languages: ['de', 'fr']}], [{path: '/a'}]);
        expect(printed).toContain('{ l0: setValue(type: $typeF0, value: $valueF0) }');
        expect(printed).not.toContain('language');
        expect(variables).toEqual({path0: '/a', propertyF0: 'author', typeF0: 'STRING', valueF0: 'x'});
    });

    it('should store the uuid of a single reference and the uuids of a multiple one', () => {
        const image = fieldOf('image', {requiredType: 'WEAKREFERENCE'});
        const related = fieldOf('related', {requiredType: 'REFERENCE', multiple: true});
        const {printed, variables} = build([{field: image, value: 'uuid-1'}, {field: related, value: ['uuid-2', 'uuid-3']}], [{path: '/a'}]);
        expect(printed).toContain('l0: setValue(type: $typeF0, value: $valueF0)');
        expect(printed).toContain('l0: setValues(type: $typeF1, values: $valuesF1)');
        expect(variables).toMatchObject({typeF0: 'WEAKREFERENCE', valueF0: 'uuid-1', typeF1: 'REFERENCE', valuesF1: ['uuid-2', 'uuid-3']});
    });

    it('should set the whole list of each item when values are added', () => {
        const {printed, variables} = build([{field: tags, value: 'c', mode: VALUE_MODES.APPEND}], [
            {path: '/a', appended: {F0L0: ['a', 'c']}},
            {path: '/b', appended: {F0L0: ['c']}}
        ]);
        expect(printed).toContain('n0: mutateNode(pathOrId: $path0) { p0: mutateProperty(name: $propertyF0) { l0: setValues(type: $typeF0, values: $valuesN0F0L0) } }');
        expect(printed).toContain('l0: setValues(type: $typeF0, values: $valuesN1F0L0)');
        expect(variables).toMatchObject({valuesN0F0L0: ['a', 'c'], valuesN1F0L0: ['c']});
    });
});

describe('planChanges', () => {
    const paths = ['/a', '/b', '/c'];
    const held = values => ({heldF0L0: {values}});

    it('should write every item when no change adds values', () => {
        const names = new Map([['/a', 'Item A']]);
        expect(planChanges({paths, names, changes: [{field: text, value: 'x'}], language: 'en'})).toEqual({
            toWrite: [{path: '/a', name: 'Item A', appended: {}}, {path: '/b', appended: {}}, {path: '/c', appended: {}}],
            unchanged: []
        });
    });

    it('should add the missing values after the held ones, without duplicate, and leave alone an item that holds them all', () => {
        const nodes = [{path: '/a', ...held(['x', 'b'])}, {path: '/b', ...held(['b', 'a'])}, {path: '/c', heldF0L0: null}];
        const changes = [{field: tags, value: 'a\nb\na', mode: VALUE_MODES.APPEND}];
        expect(planChanges({paths, nodes, changes, language: 'en'})).toEqual({
            toWrite: [{path: '/a', appended: {F0L0: ['x', 'b', 'a']}}, {path: '/c', appended: {F0L0: ['a', 'b']}}],
            unchanged: ['/b']
        });
    });

    it('should keep a value with a comma whole', () => {
        const nodes = [{path: '/a', ...held(['red'])}];
        const changes = [{field: tags, value: 'red, blue', mode: VALUE_MODES.APPEND}];
        expect(planChanges({paths: ['/a'], nodes, changes, language: 'en'}).toWrite[0].appended).toEqual({F0L0: ['red', 'red, blue']});
    });

    it('should write an item that holds every added value when another change sets a value', () => {
        const nodes = [{path: '/a', heldF1L0: {values: ['a']}}];
        const changes = [{field: text, value: 'x'}, {field: tags, value: 'a', mode: VALUE_MODES.APPEND}];
        expect(planChanges({paths: ['/a'], nodes, changes, language: 'en'})).toEqual({
            toWrite: [{path: '/a', appended: {F1L0: ['a']}}],
            unchanged: []
        });
    });

    it('should read and add the values of each language of a translated field', () => {
        const labels = fieldOf('labels', {multiple: true, internationalized: true});
        const changes = [{field: labels, value: 'a', mode: VALUE_MODES.APPEND, languages: ['en', 'fr']}];
        expect(appendTargets({changes, language: 'en'}).map(({key, language}) => [key, language])).toEqual([['F0L0', 'en'], ['F0L1', 'fr']]);

        const nodes = [{path: '/a', heldF0L0: {values: ['a']}, heldF0L1: {values: ['b']}}, {path: '/b', heldF0L0: {values: ['a']}, heldF0L1: {values: ['a']}}];
        expect(planChanges({paths: ['/a', '/b'], nodes, changes, language: 'en'})).toEqual({
            toWrite: [{path: '/a', appended: {F0L0: ['a'], F0L1: ['b', 'a']}}],
            unchanged: ['/b']
        });
    });

    it('should not add a reference or a date that an item already holds', () => {
        const related = fieldOf('related', {requiredType: 'WEAKREFERENCE', multiple: true});
        const dates = fieldOf('dates', {requiredType: 'DATE', multiple: true});
        const day = new Date('2026-11-16T00:00:00');
        const nodes = [{path: '/a', heldF0L0: {values: ['uuid-1']}, heldF1L0: {values: [day.toISOString().replace('Z', '+00:00')]}}];
        const changes = [
            {field: related, value: ['uuid-1'], mode: VALUE_MODES.APPEND},
            {field: dates, value: '2026-11-16', mode: VALUE_MODES.APPEND}
        ];
        expect(planChanges({paths: ['/a'], nodes, changes, language: 'en'})).toEqual({toWrite: [], unchanged: ['/a']});
    });

    it('should not read anything for a replaced or cleared multiple field', () => {
        const changes = [{field: tags, value: 'a'}, {field: tags, value: 'a', mode: VALUE_MODES.APPEND, isClearing: true}];
        expect(appendTargets({changes, language: 'en'})).toEqual([]);
    });
});

describe('heldValuesQuery', () => {
    it('should read the held values of each target, in its language', () => {
        const labels = fieldOf('labels', {multiple: true, internationalized: true});
        const changes = [{field: tags, value: 'a', mode: VALUE_MODES.APPEND}, {field: labels, value: 'a', mode: VALUE_MODES.APPEND, languages: ['fr']}];
        const {query, variables} = heldValuesQuery(appendTargets({changes, language: 'en'}));
        const printed = print(query).replace(/\s+/g, ' ');
        expect(printed).toContain('heldF0L0: property(name: $nameF0L0) { values }');
        expect(printed).toContain('heldF1L0: property(name: $nameF1L0, language: $languageF1L0) { values }');
        expect(variables).toEqual({nameF0L0: 'keywords', nameF1L0: 'labels', languageF1L0: 'fr'});
    });
});
