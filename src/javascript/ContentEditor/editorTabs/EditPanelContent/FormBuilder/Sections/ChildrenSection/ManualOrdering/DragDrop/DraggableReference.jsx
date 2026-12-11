import React, {useRef} from 'react';
import PropTypes from 'prop-types';
import {useTranslation} from 'react-i18next';
import {ReferenceCard} from '~/ContentEditor/DesignSystem/ReferenceCard';
import {Tooltip, File, Button, ChevronLastList, ChevronFirstList, ChevronUp, ChevronDown, Lock} from '@jahia/moonstone';
import {useReorderDrag, useReorderDrop} from '~/ContentEditor/utils';
import {getWebpUrl} from '~/utils';
import styles from '~/ContentEditor/utils/dragAndDrop.scss';
import clsx from 'clsx';

export const DraggableReference = ({
    id,
    child,
    index,
    onReorder,
    onReorderDropped,
    onReorderAborted,
    onValueMove,
    fieldName,
    fieldLength,
    isReadOnly,
    isLocked,
    isFirstMovable,
    isLastMovable
}) => {
    const {t} = useTranslation('jcontent');
    const isDraggable = fieldLength > 1 && !isReadOnly && !isLocked;

    const ref = useRef(null);
    const [{handlerId}, drop] = useReorderDrop(
        {ref, index, onReorder},
        {
            accept: 'REFERENCE_CARD'
        });

    const [{isDragging}, drag] = useReorderDrag(
        {item: {index, id}, onDrop: onReorderDropped, onAbort: onReorderAborted},
        {
            type: 'REFERENCE_CARD',
            canDrag: () => isDraggable
        });

    drag(drop(ref));

    return (
        <div
            ref={isDraggable ? ref : null}
            className={clsx(
                styles.draggableCard,
                isDragging && styles.draggingCard
            )}
            data-handler-id={handlerId}
        >
            <ReferenceCard
                id={child.name}
                emptyLabel={t('jcontent:label.contentEditor.edit.fields.imagePicker.addImage')}
                emptyIcon={<File/>}
                isReadOnly={child.readOnly}
                cardAction={isLocked ? (
                    <Tooltip label={t('jcontent:label.contentEditor.section.listAndOrdering.lockedChild')}>
                        <span data-sel-role="locked-child" aria-label={t('jcontent:label.contentEditor.section.listAndOrdering.lockedChild')}>
                            <Lock/>
                        </span>
                    </Tooltip>
                ) : fieldLength > 1 && !isReadOnly &&
                    <div className={styles.referenceCardActions}>
                        <div style={{display: 'flex', flexDirection: 'column', justifyContent: 'space-between'}}>
                            <Tooltip label={t('jcontent:label.contentEditor.section.listAndOrdering.btnMoveFirst')}>
                                <Button
                                    isDisabled={isFirstMovable}
                                    variant="ghost"
                                    icon={<ChevronFirstList/>}
                                    data-sel-action={`moveToFirst_${index}`}
                                    aria-label={t('jcontent:label.contentEditor.section.listAndOrdering.btnMoveFirst')}
                                    onClick={() => onValueMove(`${fieldName}[${index}]`, 'first')}
                                />
                            </Tooltip>
                            <Tooltip label={t('jcontent:label.contentEditor.section.listAndOrdering.btnMoveLast')}>
                                <Button
                                    isDisabled={isLastMovable}
                                    variant="ghost"
                                    icon={<ChevronLastList/>}
                                    data-sel-action={`moveToLast_${index}`}
                                    aria-label={t('jcontent:label.contentEditor.section.listAndOrdering.btnMoveLast')}
                                    onClick={() => onValueMove(`${fieldName}[${index}]`, 'last')}
                                />
                            </Tooltip>
                        </div>
                        <div style={{display: 'flex', flexDirection: 'column', justifyContent: 'space-between'}}>
                            <Tooltip label={t('jcontent:label.contentEditor.section.listAndOrdering.btnMoveUp')}>
                                <Button
                                    isDisabled={isFirstMovable}
                                    variant="ghost"
                                    icon={<ChevronUp/>}
                                    data-sel-action={`moveUp_${index}`}
                                    aria-label={t('jcontent:label.contentEditor.section.listAndOrdering.btnMoveUp')}
                                    onClick={() => onValueMove(`${fieldName}[${index}]`, 'up')}
                                />
                            </Tooltip>
                            <Tooltip label={t('jcontent:label.contentEditor.section.listAndOrdering.btnMoveDown')}>
                                <Button
                                    isDisabled={isLastMovable}
                                    variant="ghost"
                                    icon={<ChevronDown/>}
                                    data-sel-action={`moveDown_${index}`}
                                    aria-label={t('jcontent:label.contentEditor.section.listAndOrdering.btnMoveDown')}
                                    onClick={() => onValueMove(`${fieldName}[${index}]`, 'down')}
                                />
                            </Tooltip>
                        </div>
                    </div>}
                fieldData={{
                    displayName: child.displayName,
                    name: child.name,
                    type: child.primaryNodeType.displayName,
                    thumbnail: child.thumbnailUrl || getWebpUrl(child) || undefined,
                    icon: {node: child}
                }}
            />
        </div>
    );
};

DraggableReference.propTypes = {
    id: PropTypes.string.isRequired,
    child: PropTypes.object.isRequired,
    fieldName: PropTypes.string.isRequired,
    index: PropTypes.number.isRequired,
    onReorder: PropTypes.func.isRequired,
    onValueMove: PropTypes.func.isRequired,
    fieldLength: PropTypes.number,
    isReadOnly: PropTypes.bool,
    isLocked: PropTypes.bool,
    isFirstMovable: PropTypes.bool,
    isLastMovable: PropTypes.bool,
    onReorderDropped: PropTypes.func.isRequired,
    onReorderAborted: PropTypes.func.isRequired
};
