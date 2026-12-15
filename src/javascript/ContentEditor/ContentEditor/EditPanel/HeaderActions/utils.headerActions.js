const DEFAULT_BUTTON_LIMIT = 5;

export const getButtonLimitValue = () => {
    const configValue = contextJsParameters.config.jcontent?.['contentEditorQuickActionsButtons.limit'];
    const parsedValue = Number.parseInt(configValue, 10);

    return Number.isNaN(parsedValue) ? DEFAULT_BUTTON_LIMIT : Math.max(0, parsedValue);
};
