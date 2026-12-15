import {registry} from '@jahia/ui-extender';

export const getButtonLimitValue = () => {
    const configValue = contextJsParameters.config.jcontent?.['contentEditorQuickActionsButtons.limit'];
    const parsedValue = Number.parseInt(configValue, 10);

    return Number.isNaN(parsedValue) ? 5 : parsedValue; // Default is 5 quick buttons
};

export const getActionKeys = (actionTarget = 'content-editor/header/3dots') => {
    return registry
        .find({type: 'action', target: actionTarget})
        .map(action => action.key);
};
