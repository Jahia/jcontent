import React, {useEffect, useMemo, useRef, useState} from 'react';
import PropTypes from 'prop-types';
import {useTranslation} from 'react-i18next';
import {useApolloClient} from '@apollo/client';
import {shallowEqual, useSelector} from 'react-redux';
import {registry} from '@jahia/ui-extender';
import {useSiteInfo} from '@jahia/data-helper';
import {Add, Button, CheckboxItem, Loader, Typography} from '@jahia/moonstone';
import {PickerDialog} from '~/ContentEditor/SelectorTypes/Picker/PickerDialog';
import {DefaultPickerConfig} from '~/ContentEditor/SelectorTypes/Picker/configs/DefaultPickerConfig';
import {ContentEditorContext} from '~/ContentEditor/contexts/ContentEditor';
import {mergeDeep} from '~/JContent/JContent.utils';
import {BulkDialog} from '../BulkDialog/BulkDialog';
import {isOverBulkActionsLimit} from '../bulkLimit';
import {bulkMutate, queryInBatches} from '../bulkMutate';
import {
    appendTargets,
    availableFields,
    BulkFieldsQuery,
    canSaveAll,
    changesMutation,
    commonFields,
    DEFAULT_PICKER,
    heldValuesQuery,
    initialValue,
    planChanges,
    referencePicker,
    VALUE_MODES
} from '../bulkFields';
import {BulkFieldRow} from './BulkFieldRow';
import styles from '../BulkDialog.scss';

const prefix = 'jcontent:label.contentManager.bulkActions.replaceValue';
const PICKER_CONFIGURATION = 'pickerConfiguration';

const newRow = (id, field) => ({id, fieldKey: field?.key || null, value: initialValue(field), isClearing: false, mode: VALUE_MODES.REPLACE, languages: null, labels: {}});

// The definitions of every selected item, read in batches like the writes.
const useBulkFields = ({client, paths, language, isSkipped}) => {
    const [state, setState] = useState({nodes: [], isLoading: !isSkipped, hasError: false});

    useEffect(() => {
        if (isSkipped) {
            return undefined;
        }

        const controller = new AbortController();
        const settle = newState => !controller.signal.aborted && setState(newState);
        queryInBatches({client, query: BulkFieldsQuery, paths, variables: {language}, signal: controller.signal})
            .then(nodes => settle({nodes, isLoading: false, hasError: false}))
            .catch(() => settle({nodes: [], isLoading: false, hasError: true}));
        return () => controller.abort();
    }, [client, paths, language, isSkipped]);

    return state;
};

// What the picker of a reference field shows: the registered picker, narrowed to the types the field accepts.
const pickerConfigOf = field => {
    const {type, selectableTypesTable} = referencePicker(field, registry.find({type: PICKER_CONFIGURATION}));
    const registered = registry.get(PICKER_CONFIGURATION, type) || registry.get(PICKER_CONFIGURATION, DEFAULT_PICKER);
    return {...mergeDeep({}, DefaultPickerConfig, registered), ...(selectableTypesTable ? {selectableTypesTable} : {})};
};

export const BulkReplaceValueDialog = ({isOpen, paths, onClose}) => {
    const {t} = useTranslation('jcontent');
    const client = useApolloClient();
    const {site, language, uilang} = useSelector(state => ({site: state.site, language: state.language, uilang: state.uilang}), shallowEqual);
    const {nodes, isLoading, hasError} = useBulkFields({client, paths, language: uilang, isSkipped: isOverBulkActionsLimit(paths.length)});
    const fields = useMemo(() => commonFields(nodes), [nodes]);
    const {siteInfo} = useSiteInfo({siteKey: site, displayLanguage: uilang});
    const languages = useMemo(() => (siteInfo?.languages || [])
        .filter(siteLanguage => siteLanguage.activeInEdit)
        .map(siteLanguage => ({value: siteLanguage.language, label: `${siteLanguage.localizedDisplayName || siteLanguage.language} (${siteLanguage.language})`})), [siteInfo]);

    const nextId = useRef(1);
    const [rows, setRows] = useState([newRow(0)]);
    const [pickingId, setPickingId] = useState(null);
    const [isPublishing, setIsPublishing] = useState(false);
    const canPublish = typeof window.authoringApi?.openPublicationWorkflow === 'function';

    const fieldOf = row => fields.find(candidate => candidate.key === row.fieldKey);
    const update = (id, patch) => setRows(current => current.map(row => (row.id === id ? {...row, ...patch} : row)));
    // The rows without a field are left out: they change nothing.
    const changes = rows.filter(row => fieldOf(row)).map(row => {
        const field = fieldOf(row);
        return {
            field,
            value: row.value,
            isClearing: row.isClearing,
            mode: row.mode,
            ...(field.internationalized && languages.length > 1 && row.languages ? {languages: row.languages} : {})
        };
    });

    const pickingRow = rows.find(row => row.id === pickingId);
    const pickingField = pickingRow && fieldOf(pickingRow);
    const pickerConfig = useMemo(() => pickingField && pickerConfigOf(pickingField), [pickingField]);

    const pick = picked => {
        const uuids = picked.map(node => node.uuid);
        update(pickingId, {
            value: pickingField.multiple ? uuids : (uuids[0] || ''),
            labels: {...pickingRow.labels, ...Object.fromEntries(picked.map(node => [node.uuid, node.displayName || node.name || node.path]))}
        });
        setPickingId(null);
    };

    const run = async ({signal, onProgress}) => {
        const targets = appendTargets({changes, language});
        let held = [];
        if (targets.length > 0) {
            held = await queryInBatches({client, ...heldValuesQuery(targets), paths, signal});
            if (signal.aborted) {
                return {saved: [], unchanged: [], failed: [], notProcessed: paths};
            }
        }

        const names = new Map(nodes.map(node => [node.path, node.displayName]));
        const {toWrite, unchanged} = planChanges({paths, names, nodes: held, changes, language});
        const result = await bulkMutate({
            client,
            items: toWrite,
            ...changesMutation({changes, language}),
            onProgress: ({done}) => onProgress({done: unchanged.length + done, total: paths.length}),
            signal
        });
        toWrite.forEach(item => client.cache.flushNodeEntryByPath(item.path));
        return {...result, unchanged};
    };

    // The publication goes through the dialog of jContent, with its workflow and its permissions.
    const publish = result => {
        const saved = new Set(result.saved);
        const uuids = nodes.filter(node => saved.has(node.path)).map(node => node.uuid);
        if (isPublishing && uuids.length > 0) {
            const isInOtherLanguages = changes.some(change => (change.languages || []).some(code => code !== language));
            window.authoringApi.openPublicationWorkflow(uuids, false, isInOtherLanguages, false);
        }
    };

    const renderBody = () => {
        if (isLoading) {
            return <Loader size="big"/>;
        }

        if (hasError || fields.length === 0) {
            return <Typography variant="caption" data-sel-role="bulk-replace-no-fields">{t(`${prefix}.noFields`)}</Typography>;
        }

        return (
            <>
                {rows.map(row => (
                    <BulkFieldRow key={row.id}
                                  row={row}
                                  fields={availableFields(fields, rows, row)}
                                  languages={languages}
                                  language={language}
                                  isRemovable={rows.length > 1}
                                  onChooseField={key => update(row.id, newRow(row.id, fields.find(candidate => candidate.key === key)))}
                                  onChange={patch => update(row.id, patch)}
                                  onRemove={() => setRows(current => current.filter(other => other.id !== row.id))}
                                  onPick={() => setPickingId(row.id)}
                    />
                ))}
                <div className={styles.section}>
                    <div>
                        <Button variant="ghost"
                                icon={<Add/>}
                                label={t(`${prefix}.addField`)}
                                isDisabled={rows.length >= fields.length}
                                data-sel-role="bulk-replace-add-field"
                                onClick={() => {
                                    setRows(current => [...current, newRow(nextId.current)]);
                                    nextId.current += 1;
                                }}
                        />
                    </div>
                    {canPublish && (
                        <CheckboxItem id="bulk-replace-publish"
                                      checked={isPublishing}
                                      value="publish"
                                      data-sel-role="bulk-replace-publish"
                                      label={t(`${prefix}.publish`)}
                                      onChange={(event, checkboxValue, checked) => setIsPublishing(checked)}
                        />
                    )}
                </div>
            </>
        );
    };

    // The picker takes the place of the dialog while it is open: a click in the picker is a click
    // outside of the dialog, which would close it.
    return (
        <>
            <BulkDialog isOpen={isOpen && !pickingField}
                        title={t(`${prefix}.title`)}
                        paths={paths}
                        dialogRole="bulk-replace-dialog"
                        rolePrefix="bulk-replace"
                        isApplicable={canSaveAll(changes)}
                        run={run}
                        onDone={publish}
                        onClose={onClose}
            >
                {renderBody()}
            </BulkDialog>
            {pickingField && (
                <ContentEditorContext.Provider value={{site, lang: language}}>
                    <PickerDialog isOpen
                                  site={site}
                                  lang={language}
                                  pickerConfig={pickerConfig}
                                  isMultiple={pickingField.multiple}
                                  initialSelectedItem={[pickingRow.value].flat().filter(Boolean).map(uuid => ({uuid}))}
                                  onItemSelection={pick}
                                  onClose={() => setPickingId(null)}
                    />
                </ContentEditorContext.Provider>
            )}
        </>
    );
};

BulkReplaceValueDialog.propTypes = {
    isOpen: PropTypes.bool.isRequired,
    paths: PropTypes.arrayOf(PropTypes.string).isRequired,
    onClose: PropTypes.func.isRequired
};
