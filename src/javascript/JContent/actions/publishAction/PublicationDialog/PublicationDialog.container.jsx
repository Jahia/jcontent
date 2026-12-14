import React, {useEffect, useMemo, useRef, useState} from 'react';
import PropTypes from 'prop-types';
import {shallowEqual, useSelector} from 'react-redux';
import {PublicationDialog} from './PublicationDialog';
import {usePublicationInfo} from './usePublicationInfo';
import {usePublishMutation} from './usePublishMutation';
import {
    buildPublicationTree,
    collectExpandableIds,
    getDefaultSelection,
    getPublishableSelection,
    summarise
} from './publicationTree';

const PublicationDialogInner = ({uuids, languages, language, displayLanguage, isAllSubTree, isUnpublish, isOpen, onClose, onExited}) => {
    const {items, loading, error, refetch} = usePublicationInfo({uuids, languages, language, displayLanguage, allSubTree: isAllSubTree, isUnpublish});
    const treeOptions = useMemo(() => ({isUnpublish}), [isUnpublish]);
    const {rows, flat} = useMemo(() => buildPublicationTree(items, uuids, treeOptions), [items, uuids, treeOptions]);

    const [selection, setSelection] = useState(() => new Set());
    const [openIds, setOpenIds] = useState([]);
    const [name, setName] = useState('');
    // A ref, not state: the re-seed effect only reads it, and must not depend on it.
    const isNameEditedRef = useRef(false);

    // Re-seed when a fetch lands: everything core considers publishable starts selected, the
    // whole tree starts expanded, and the name defaults to the root's system name — stable
    // across languages, unlike today's "en - Publication started by root on ...".
    //
    // Expanded all the way down, not just the roots: the footer counts rows the publisher has
    // to be able to find, and nesting by caller and by content level puts them several levels
    // deep.
    //
    // Keyed on `items`, the server data, NOT on the derived `flat`/`rows`. These setters all
    // produce new identities, so keying on anything derived re-runs the effect forever.
    useEffect(() => {
        const {rows: freshRows, flat: freshFlat} = buildPublicationTree(items, uuids);
        setSelection(getDefaultSelection(freshFlat));
        setOpenIds(collectExpandableIds(freshRows));

        if (!isNameEditedRef.current && freshRows.length > 0) {
            setName(freshRows[0].name || freshRows[0].nodeTitle || '');
        }
    }, [items, uuids]);

    const publishable = useMemo(() => getPublishableSelection(flat, selection), [flat, selection]);
    const {publish, isPublishing} = usePublishMutation({uuids, languages, allSubTree: isAllSubTree, isUnpublish, onPublished: onClose});

    const handleToggleRow = (ids, shouldSelect) => setSelection(previous => {
        const next = new Set(previous);
        ids.forEach(id => {
            if (shouldSelect) {
                next.add(id);
            } else {
                next.delete(id);
            }
        });

        return next;
    });

    const handleToggleAll = shouldSelectAll => setSelection(
        shouldSelectAll ?
            getDefaultSelection(flat) :
            new Set(flat.filter(item => item.isLockedRow && item.publishable).map(item => item.id))
    );

    const handleToggleOpen = (id, value) => setOpenIds(
        previous => (value === false ? previous.filter(openId => openId !== id) : previous.concat(id))
    );

    const handlePublish = () => publish({
        itemIds: publishable.map(item => item.id),
        paths: publishable.map(item => item.nodePath),
        name
    }).then(() => refetch && refetch());

    return (
        <PublicationDialog
            isOpen={isOpen}
            isLoading={loading}
            isPublishing={isPublishing}
            hasError={Boolean(error)}
            rows={rows}
            flat={flat}
            openIds={openIds}
            selection={selection}
            name={name}
            isUnpublish={isUnpublish}
            summary={summarise(flat, selection, treeOptions)}
            isPublishDisabled={loading || isPublishing || publishable.length === 0}
            onToggleOpen={handleToggleOpen}
            onToggleRow={handleToggleRow}
            onToggleAll={handleToggleAll}
            onNameChange={value => {
                isNameEditedRef.current = true;
                setName(value);
            }}
            onPublish={handlePublish}
            onClose={onClose}
            onExited={onExited}
        />
    );
};

PublicationDialogInner.propTypes = {
    uuids: PropTypes.array.isRequired,
    languages: PropTypes.array.isRequired,
    language: PropTypes.string.isRequired,
    displayLanguage: PropTypes.string.isRequired,
    isAllSubTree: PropTypes.bool,
    isUnpublish: PropTypes.bool,
    isOpen: PropTypes.bool,
    onClose: PropTypes.func.isRequired,
    onExited: PropTypes.func.isRequired
};

export const PublicationDialogContainer = ({uuids, isPublishingSubTree, ...rest}) => {
    const {language, uilang} = useSelector(state => ({
        language: state.language,
        uilang: state.uilang
    }), shallowEqual);

    const variables = {
        uuids,
        languages: [language],
        language,
        displayLanguage: uilang,
        allSubTree: Boolean(isPublishingSubTree)
    };

    return <PublicationDialogInner {...rest} {...variables} isAllSubTree={variables.allSubTree}/>;
};

PublicationDialogContainer.propTypes = {
    uuids: PropTypes.array.isRequired,
    isPublishingSubTree: PropTypes.bool,
    isOpen: PropTypes.bool,
    onClose: PropTypes.func.isRequired,
    onExited: PropTypes.func.isRequired
};
