import {print} from 'graphql';
import {
    availableFields,
    canSave,
    canSaveAll,
    changesRun,
    commonFields,
    EDITOR_KINDS,
    enteredValues,
    isBulkEditable,
    isExportable,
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

describe('changesRun', () => {
    const changesOf = (changes, language = 'en') => changesRun({changes, language}).variables.changes;

    it('should send every change to the mutation of the properties, with the current language', () => {
        const {field, mutation, variables} = changesRun({
            changes: [
                {field: text, value: 'Jane'},
                {field: tags, value: 'a\nb'},
                {field: fieldOf('subtitle'), isClearing: true}
            ],
            language: 'fr'
        });
        expect(field).toEqual('bulkSetProperties');
        expect(print(mutation).replace(/\s+/g, ' ')).toContain('bulkSetProperties(items: $items, changes: $changes, language: $language)');
        expect(variables).toEqual({
            language: 'fr',
            changes: [
                {name: 'author', values: ['Jane']},
                {name: 'keywords', values: ['a', 'b'], mode: 'REPLACE'},
                {name: 'subtitle', clear: true}
            ]
        });
    });

    it('should name no language for a translated value by default: the server writes the current one', () => {
        expect(changesOf([{field: translated, value: 'Bonjour'}])).toEqual([{name: 'teaser', values: ['Bonjour']}]);
    });

    it('should name the chosen languages of a translated value, set or cleared', () => {
        expect(changesOf([{field: translated, value: 'x', languages: ['de', 'fr']}])).toEqual([{name: 'teaser', languages: ['de', 'fr'], values: ['x']}]);
        expect(changesOf([{field: translated, isClearing: true, languages: ['en', 'fr']}])).toEqual([{name: 'teaser', languages: ['en', 'fr'], clear: true}]);
    });

    it('should ignore the languages for a field that is not translated', () => {
        expect(changesOf([{field: text, value: 'x', languages: ['de', 'fr']}])).toEqual([{name: 'author', values: ['x']}]);
    });

    it('should send the uuid of a single reference and the uuids of a multiple one', () => {
        const image = fieldOf('image', {requiredType: 'WEAKREFERENCE'});
        const related = fieldOf('related', {requiredType: 'REFERENCE', multiple: true});
        expect(changesOf([{field: image, value: 'uuid-1'}, {field: related, value: ['uuid-2', 'uuid-3']}])).toEqual([
            {name: 'image', values: ['uuid-1']},
            {name: 'related', values: ['uuid-2', 'uuid-3'], mode: 'REPLACE'}
        ]);
    });

    it('should ask the server to add the values, each once, and keep a value with a comma whole', () => {
        expect(changesOf([{field: tags, value: 'red, blue\na\na', mode: VALUE_MODES.APPEND}]))
            .toEqual([{name: 'keywords', values: ['red, blue', 'a'], mode: 'APPEND'}]);
    });

    it('should send a day as the start of that day', () => {
        const dates = fieldOf('dates', {requiredType: 'DATE', multiple: true});
        expect(changesOf([{field: dates, value: '2026-11-16', mode: VALUE_MODES.APPEND}])[0].values)
            .toEqual([new Date('2026-11-16T00:00:00').toISOString()]);
    });
});
