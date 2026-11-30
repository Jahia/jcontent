import React from 'react';
import PropTypes from 'prop-types';
import {useTranslation} from 'react-i18next';
import {Button, CheckboxItem, Close, Dropdown, Input, RadioGroup, RadioItem, Textarea, Typography} from '@jahia/moonstone';
import {EDITOR_KINDS, VALUE_MODES} from '../bulkFields';
import styles from '../BulkDialog.scss';

const SEARCHABLE_FROM = 12;
const prefix = 'jcontent:label.contentManager.bulkActions.replaceValue';

const toggled = (values, value) => (values.includes(value) ? values.filter(entry => entry !== value) : [...values, value]);

const ReferenceEditor = ({row, field, onChange, onPick}) => {
    const {t} = useTranslation('jcontent');
    const uuids = [row.value].flat().filter(Boolean);
    const remove = uuid => onChange({value: field.multiple ? uuids.filter(entry => entry !== uuid) : ''});

    return (
        <>
            {uuids.length > 0 && (
                <ul className={styles.references}>
                    {uuids.map(uuid => (
                        <li key={uuid} className={styles.reference} data-sel-role="bulk-replace-reference">
                            <Typography>{row.labels?.[uuid] || uuid}</Typography>
                            <Button variant="ghost"
                                    icon={<Close/>}
                                    aria-label={t(`${prefix}.removeReference`)}
                                    data-sel-role="bulk-replace-reference-remove"
                                    onClick={() => remove(uuid)}
                            />
                        </li>
                    ))}
                </ul>
            )}
            <div>
                <Button variant="outlined"
                        label={t(`${prefix}.${field.multiple ? 'chooseContents' : 'chooseContent'}`)}
                        data-sel-role="bulk-replace-pick"
                        onClick={onPick}
                />
            </div>
        </>
    );
};

ReferenceEditor.propTypes = {
    row: PropTypes.object.isRequired,
    field: PropTypes.object.isRequired,
    onChange: PropTypes.func.isRequired,
    onPick: PropTypes.func.isRequired
};

const ValueEditor = ({row, field, onChange, onPick}) => {
    const {t} = useTranslation('jcontent');
    const {value} = row;
    const setValue = newValue => onChange({value: newValue});

    if (field.kind === EDITOR_KINDS.REFERENCE) {
        return <ReferenceEditor row={row} field={field} onChange={onChange} onPick={onPick}/>;
    }

    if (field.kind === EDITOR_KINDS.CHOICE) {
        const data = field.constraints.map(constraint => ({label: constraint, value: constraint}));
        return field.multiple ? (
            <Dropdown className={styles.control}
                      variant="outlined"
                      data={data}
                      values={value}
                      hasSearch={data.length >= SEARCHABLE_FROM}
                      label={value.length > 0 ? value.join(', ') : t(`${prefix}.choose`)}
                      data-sel-role="bulk-replace-choice"
                      onChange={(event, item) => setValue(toggled(value, item.value))}
            />
        ) : (
            <Dropdown className={styles.control}
                      variant="outlined"
                      data={data}
                      value={value}
                      hasSearch={data.length >= SEARCHABLE_FROM}
                      label={value || t(`${prefix}.choose`)}
                      data-sel-role="bulk-replace-choice"
                      onChange={(event, item) => setValue(item.value)}
            />
        );
    }

    if (field.kind === EDITOR_KINDS.BOOLEAN) {
        return (
            <Dropdown className={styles.control}
                      variant="outlined"
                      data={[{label: t(`${prefix}.true`), value: 'true'}, {label: t(`${prefix}.false`), value: 'false'}]}
                      value={value}
                      label={t(`${prefix}.${value === 'true' ? 'true' : 'false'}`)}
                      data-sel-role="bulk-replace-boolean"
                      onChange={(event, item) => setValue(item.value)}
            />
        );
    }

    if (field.multiple) {
        // The text is kept as typed, so that a new line can be started: enteredValues reads the list from it.
        return (
            <>
                <Textarea id={`bulk-replace-values-${row.id}`}
                          rows={4}
                          value={value}
                          data-sel-role="bulk-replace-values"
                          onChange={event => setValue(event.target.value)}
                />
                <Typography variant="caption">{t(`${prefix}.onePerLine`)}</Typography>
            </>
        );
    }

    const types = {[EDITOR_KINDS.NUMBER]: 'number', [EDITOR_KINDS.DATE]: 'date'};
    return (
        <Input id={`bulk-replace-value-${row.id}`}
               className={styles.control}
               type={types[field.kind] || 'text'}
               value={value}
               data-sel-role="bulk-replace-value"
               onChange={event => setValue(event.target.value)}
        />
    );
};

ValueEditor.propTypes = {
    row: PropTypes.object.isRequired,
    field: PropTypes.object.isRequired,
    onChange: PropTypes.func.isRequired,
    onPick: PropTypes.func.isRequired
};

/**
 * One change of the run: the field, then its new value or the choice to remove it, how a multiple
 * field takes its values and the languages a translated field is written in.
 *
 * @param row `{id, fieldKey, value, isClearing, mode, languages, labels}`
 * @param fields the fields this row can choose: the common fields that no other row changes
 * @param languages the languages of the site an editor works in, as `{value, label}`
 * @param language the current language
 */
export const BulkFieldRow = ({row, fields, languages, language, isRemovable, onChooseField, onChange, onRemove, onPick}) => {
    const {t} = useTranslation('jcontent');
    const field = fields.find(candidate => candidate.key === row.fieldKey);
    const writtenLanguages = row.languages || [language];

    return (
        <div className={styles.row} data-sel-role="bulk-replace-row">
            <Typography variant="caption" weight="bold">{t(`${prefix}.field`)}</Typography>
            <div className={styles.rowHeader}>
                <Dropdown className={styles.control}
                          variant="outlined"
                          data={fields.map(candidate => ({label: candidate.label, value: candidate.key, description: candidate.name}))}
                          value={row.fieldKey || undefined}
                          hasSearch={fields.length >= SEARCHABLE_FROM}
                          label={field?.label || t(`${prefix}.chooseField`)}
                          data-sel-role="bulk-replace-field"
                          onChange={(event, item) => onChooseField(item.value)}
                />
                {isRemovable && (
                    <Button variant="ghost"
                            icon={<Close/>}
                            aria-label={t(`${prefix}.removeField`)}
                            data-sel-role="bulk-replace-remove-field"
                            onClick={onRemove}
                    />
                )}
            </div>
            {field && (
                <>
                    <Typography variant="caption" weight="bold">{t(`${prefix}.newValue`)}</Typography>
                    {!row.isClearing && <ValueEditor row={row} field={field} onChange={onChange} onPick={onPick}/>}
                    {field.multiple && !row.isClearing && (
                        <RadioGroup name={`bulk-replace-mode-${row.id}`}
                                    value={row.mode}
                                    data-sel-role="bulk-replace-mode"
                                    onChange={(event, mode) => onChange({mode})}
                        >
                            {Object.values(VALUE_MODES).map(mode => (
                                <RadioItem key={mode}
                                           id={`bulk-replace-mode-${row.id}-${mode}`}
                                           value={mode}
                                           label={t(`${prefix}.mode.${mode}`)}
                                />
                            ))}
                        </RadioGroup>
                    )}
                    {!field.mandatory && (
                        <CheckboxItem id={`bulk-replace-clear-${row.id}`}
                                      checked={row.isClearing}
                                      value="clear"
                                      data-sel-role="bulk-replace-clear"
                                      label={t(`${prefix}.clear`)}
                                      onChange={(event, checkboxValue, checked) => onChange({isClearing: checked})}
                        />
                    )}
                    {field.internationalized && languages.length > 1 && (
                        <>
                            <Typography variant="caption" weight="bold">{t(`${prefix}.languages`)}</Typography>
                            <Dropdown className={styles.control}
                                      variant="outlined"
                                      data={languages}
                                      values={writtenLanguages}
                                      label={writtenLanguages.length > 0 ? writtenLanguages.join(', ') : t(`${prefix}.chooseLanguages`)}
                                      data-sel-role="bulk-replace-languages"
                                      onChange={(event, item) => onChange({languages: toggled(writtenLanguages, item.value)})}
                            />
                        </>
                    )}
                    {field.internationalized && languages.length <= 1 && (
                        <Typography variant="caption" data-sel-role="bulk-replace-language">
                            {t(`${prefix}.languageOnly`, {language})}
                        </Typography>
                    )}
                </>
            )}
        </div>
    );
};

BulkFieldRow.propTypes = {
    row: PropTypes.object.isRequired,
    fields: PropTypes.arrayOf(PropTypes.object).isRequired,
    languages: PropTypes.arrayOf(PropTypes.object).isRequired,
    language: PropTypes.string.isRequired,
    isRemovable: PropTypes.bool.isRequired,
    onChooseField: PropTypes.func.isRequired,
    onChange: PropTypes.func.isRequired,
    onRemove: PropTypes.func.isRequired,
    onPick: PropTypes.func.isRequired
};
