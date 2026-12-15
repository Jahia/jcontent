import React, {useCallback, useLayoutEffect, useState} from 'react';
import PropTypes from 'prop-types';
import {DisplayAction, registry} from '@jahia/ui-extender';
import {getButtonLimitValue} from './utils.headerActions';

// An action hides itself with isVisible={false}, or by not calling its renderer at all
const VisibilityProbe = ({actionKey, isVisible, onVisibilityChange}) => {
    const visible = isVisible !== false;

    // A layout effect places the actions before the first paint
    useLayoutEffect(() => {
        if (!visible) {
            return undefined;
        }

        onVisibilityChange(actionKey, 1);
        return () => onVisibilityChange(actionKey, -1);
    }, [actionKey, visible, onVisibilityChange]);

    return null;
};

VisibilityProbe.propTypes = {
    actionKey: PropTypes.string.isRequired,
    isVisible: PropTypes.bool,
    onVisibilityChange: PropTypes.func.isRequired
};

export const useHeaderActions = (targetActionKey = 'content-editor/header/3dots') => {
    // An action can call its renderer more than once, so each key counts its visible renderers
    const [visibleRenderers, setVisibleRenderers] = useState({});

    const onVisibilityChange = useCallback((actionKey, delta) => {
        setVisibleRenderers(previous => ({...previous, [actionKey]: (previous[actionKey] || 0) + delta}));
    }, []);

    const actionKeys = registry.find({type: 'action', target: targetActionKey}).map(action => action.key);
    const visibleActionKeys = actionKeys.filter(actionKey => visibleRenderers[actionKey] > 0);
    const limit = getButtonLimitValue();

    return {
        buttonActionKeys: visibleActionKeys.slice(0, limit),
        menuActionKeys: visibleActionKeys.slice(limit),
        // Each visible action mounts twice: here to read its visibility, then as its button or menu item
        visibilityProbes: (
            <div hidden>
                {actionKeys.map(actionKey => (
                    <DisplayAction
                        key={actionKey}
                        actionKey={actionKey}
                        render={VisibilityProbe}
                        onVisibilityChange={onVisibilityChange}
                    />
                ))}
            </div>
        )
    };
};
