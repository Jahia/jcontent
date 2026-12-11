import {getIcon} from '@jahia/icons';
import React from 'react';
import JContentConstants from '../JContent.constants';
import {isMarkedForDeletion} from '../JContent.utils';
import {StatusIcon} from './StatusIcon';
import classNames from 'clsx';
import styles from './ContentTree.scss';
import {DefaultEntry, Link, Section, Tag} from '@jahia/moonstone';

export function displayIcon(node) {
    if (node.primaryNodeType.name === 'jnt:navMenuText') {
        return <Section/>;
    }

    if (node.primaryNodeType.name === 'jnt:category') {
        return <Tag/>;
    }

    if (['jnt:nodeLink', 'jnt:externalLink'].includes(node.primaryNodeType.name)) {
        return <Link/>;
    }

    const Icon = getIcon(node.primaryNodeType.name);
    return (Icon && <Icon/>) || <DefaultEntry/>;
}

function getParentPath(path) {
    return path.substr(0, path.lastIndexOf('/'));
}

function findInTree(tree, id) {
    for (let i = 0; i < tree.length; i++) {
        if (tree[i].id === id) {
            return tree[i];
        }

        let result = findInTree(tree[i].children, id);
        if (result) {
            return result;
        }
    }
}

function convertPathsToTree({treeEntries, selected, isReversed, contentMenu, itemProps, viewMode, virtualizer, loading, openPaths}) {
    const tree = [];
    if (treeEntries.length === 0) {
        return tree;
    }

    treeEntries.forEach(treeEntry => {
        const notPublished = treeEntry.node.publicationStatus && (
            treeEntry.node.publicationStatus.publicationStatus === JContentConstants.availablePublicationStatuses.NOT_PUBLISHED ||
            treeEntry.node.publicationStatus.publicationStatus === JContentConstants.availablePublicationStatuses.UNPUBLISHED);
        const locked = Boolean(treeEntry.node.lockOwner);
        const markedForDeletion = isMarkedForDeletion(treeEntry.node);

        const parentPath = getParentPath(treeEntry.path);

        const element = {
            id: treeEntry.path,
            label: treeEntry.node.displayName,
            hasChildren: treeEntry.hasChildren && treeEntry.openable,
            parent: parentPath,
            isSelectable: treeEntry.selectable,
            isClosable: treeEntry.depth > 0 && treeEntry.hasChildren,
            iconStart: displayIcon(treeEntry.node),
            iconEnd: <StatusIcon path={treeEntry.path} contentMenu={contentMenu} isLocked={locked} isNotPublished={notPublished}/>,
            typographyOptions: {
                hasLineThrough: markedForDeletion,
                isItalic: notPublished
            },
            className: classNames(styles.ContentTree_Item, {
                [styles.notPublished]: !isReversed && notPublished && selected !== treeEntry.path,
                [styles.notPublishedReversed]: isReversed && notPublished && selected !== treeEntry.path
            }),
            children: [],
            virtualRow: treeEntry.virtualRow,
            isLoading: loading && !treeEntry.open && treeEntry.openable && openPaths.includes(treeEntry.path),
            treeItemProps: {
                'data-sel-role': treeEntry.node.name,
                node: treeEntry.node,
                treeEntries,
                virtualRow: treeEntry.virtualRow,
                virtualizer,
                style: {
                    '--treeItem-depth': treeEntry.depth,
                    height: '32px',
                    top: 0,
                    left: 0,
                    position: 'absolute',
                    transform: `translateY(${treeEntry.virtualRow.start}px)`, // This should always be a `style` as it changes on scroll
                    width: '100%'
                },
                ...itemProps
            },
            isReadonly: treeEntry.node.primaryNodeType.name === 'jnt:navMenuText' && viewMode === 'pageBuilder'
        };
        const parent = findInTree(tree, parentPath);
        if (parent !== undefined && !findInTree(parent, element.id)) {
            parent.children.push(element);
        } else if (!findInTree(tree, element.id)) {
            tree.push(element);
        }
    });

    return tree;
}

// Prepends to the rendered indexes the ancestors of the first one. The entries are in tree order, so every
// rendered row then has its whole ancestor chain rendered, and keeps its depth (and its React key) on scroll
function getIndexByPath(entries) {
    return new Map((entries ?? []).map((entry, index) => [entry.path, index]));
}

function withAncestorIndexes(indexes, entries, indexByPath = getIndexByPath(entries)) {
    if (indexes.length === 0 || !entries?.length) {
        return indexes;
    }

    const ancestors = [];
    let ancestorIndex = indexByPath.get(getParentPath(entries[indexes[0]].path));
    while (ancestorIndex !== undefined) {
        ancestors.unshift(ancestorIndex);
        ancestorIndex = indexByPath.get(getParentPath(entries[ancestorIndex].path));
    }

    return [...ancestors, ...indexes];
}

export {convertPathsToTree, getParentPath, findInTree, getIndexByPath, withAncestorIndexes};
