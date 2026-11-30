import React, {useState} from 'react';
import PropTypes from 'prop-types';
import {useTranslation} from 'react-i18next';
import {useApolloClient} from '@apollo/client';
import {shallowEqual, useSelector} from 'react-redux';
import {RadioGroup, RadioItem, Typography} from '@jahia/moonstone';
import {Tag} from '~/ContentEditor/SelectorTypes/Tag';
import {Category} from '~/ContentEditor/SelectorTypes/Category';
import {ContentEditorContext} from '~/ContentEditor/contexts/ContentEditor';
import {BulkDialog} from '../BulkDialog/BulkDialog';
import {bulkMutate, queryInBatches} from '../bulkMutate';
import {BULK_VALUE_FIELDS, BULK_VALUE_MODES, canApplyValues, HeldValuesQuery, planValues, valueFieldItem} from '../bulkTagCategorize';
import styles from '../BulkDialog.scss';

const PICKERS = {tag: Tag, categorize: Category};

// The selector types read their options from `field`, and Category adds its own on every render: a new object each time.
const pickerField = (field, label) => ({
    name: field.property,
    displayName: label,
    multiple: true,
    readOnly: false,
    requiredType: field.isReference ? 'WeakReference' : 'String',
    selectorType: field.isReference ? 'Category' : 'Tag',
    selectorOptions: []
});

export const BulkValuesDialog = ({isOpen, fieldKey, paths, onClose}) => {
    const {t} = useTranslation('jcontent');
    const client = useApolloClient();
    const {site, language, uilang} = useSelector(state => ({site: state.site, language: state.language, uilang: state.uilang}), shallowEqual);
    const field = BULK_VALUE_FIELDS[fieldKey];
    const Picker = PICKERS[fieldKey];
    const prefix = `jcontent:label.contentManager.bulkActions.${fieldKey}`;

    const [mode, setMode] = useState(BULK_VALUE_MODES.ADD);
    const [chosen, setChosen] = useState([]);

    const run = async ({signal, onProgress}) => {
        const nodes = await queryInBatches({client, query: HeldValuesQuery, paths, variables: {property: field.property, language: uilang}, signal});
        if (signal.aborted) {
            return {saved: [], unchanged: [], failed: [], notProcessed: paths};
        }

        const {toWrite, unchanged} = planValues({paths, nodes, mode, chosen});
        const result = await bulkMutate({
            client,
            items: toWrite,
            buildItem: (item, index) => valueFieldItem(item)(index, field),
            sharedDeclarations: ['$property: String!', '$type: JCRPropertyType!'],
            sharedVariables: {property: field.property, type: field.type},
            onProgress: ({done}) => onProgress({done: unchanged.length + done, total: paths.length}),
            signal
        });
        toWrite.forEach(item => client.cache.flushNodeEntryByPath(item.path));
        return {...result, unchanged};
    };

    return (
        <BulkDialog isOpen={isOpen}
                    title={t(`${prefix}.title`)}
                    paths={paths}
                    dialogRole={`bulk-values-dialog-${fieldKey}`}
                    rolePrefix="bulk-values"
                    isApplicable={canApplyValues({mode, chosen})}
                    run={run}
                    onClose={onClose}
        >
            <RadioGroup className={styles.section}
                        name={`bulk-values-mode-${fieldKey}`}
                        value={mode}
                        data-sel-role="bulk-values-mode"
                        onChange={(event, value) => setMode(value)}
            >
                {Object.values(BULK_VALUE_MODES).map(value => (
                    <RadioItem key={value}
                               id={`bulk-values-mode-${fieldKey}-${value}`}
                               value={value}
                               label={t(`${prefix}.mode.${value}`)}
                               description={t(`${prefix}.mode.${value}Hint`)}
                    />
                ))}
            </RadioGroup>
            {/* The list of the picker opens below it, inside the scrolling body of the
                dialog: the section keeps room for it so that it is not cut off. */}
            <div className={`${styles.section} ${styles.pickerSection}`} data-sel-role="bulk-values-picker">
                <Typography variant="caption" weight="bold">{t(`${prefix}.label`)}</Typography>
                <ContentEditorContext.Provider value={{site, lang: language}}>
                    <Picker id={`bulk-${fieldKey}`}
                            field={pickerField(field, t(`${prefix}.label`))}
                            value={chosen}
                            editorContext={{site, lang: language}}
                            onChange={values => setChosen(values || [])}
                            onBlur={() => {}}
                    />
                </ContentEditorContext.Provider>
                <Typography variant="caption">{t(`${prefix}.hint`)}</Typography>
            </div>
            {mode === BULK_VALUE_MODES.REPLACE && chosen.length === 0 && (
                <Typography variant="caption" className={styles.warning} data-sel-role="bulk-values-clears">
                    {t(`${prefix}.clears`)}
                </Typography>
            )}
        </BulkDialog>
    );
};

BulkValuesDialog.propTypes = {
    isOpen: PropTypes.bool.isRequired,
    fieldKey: PropTypes.oneOf(Object.keys(BULK_VALUE_FIELDS)).isRequired,
    paths: PropTypes.arrayOf(PropTypes.string).isRequired,
    onClose: PropTypes.func.isRequired
};
